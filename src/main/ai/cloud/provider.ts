import { randomUUID } from 'node:crypto'
import {
  cloudId,
  official,
  names,
  redact,
  estimateCost,
  type CloudId,
  type CloudStatus,
  type Preview,
  type Endpoint
} from '../../../shared/ai/cloud'
import { parts, bytes } from '../../../shared/ai/context'
import { asRef } from '../../../shared/ai/models'
import { base, type Registry, type Job } from '../registry'
import type { Settings } from '../../../shared/ai/config'
import { Vault } from './vault'
import { Ledger, reservation } from './ledger'
import { permitted, catalog, check } from './catalog'
import { send, target, type Transport } from './network'
import { embedding, read } from './response'
import { build } from './requests'
import { safeError } from '../security'
export class Cloud {
  private models: CloudStatus['models'] = {}
  private cooldown = new Map<string, number>()
  private approvals = new Map<string, (v: boolean) => void>()
  private lifetime = new AbortController()
  readonly images = new Map<string, string>()
  constructor(
    readonly vault: Vault,
    readonly ledger: Ledger,
    private registry: Registry,
    private settings: () => Settings,
    private preview: (v: Preview) => void,
    private transport: Transport = send
  ) {
    for (const id of cloudId.options) {
      const info = {
        ...base(id, names[id], names[id], official[id] ? 'cloud' : 'custom'),
        status: 'disabled' as const,
        cancel: true,
        stream: true
      }
      registry.register({ info, check: async () => ({ models: [] }), generate: (job) => this.run(id, job) })
    }
  }
  async load() {
    await Promise.all([this.vault.load(), this.ledger.load()])
    this.reset()
  }
  close() {
    this.lifetime.abort()
    this.vault.close()
    this.images.clear()
    for (const f of this.approvals.values()) f(false)
  }
  reset(only?: CloudId) {
    const c = this.settings()
    for (const id of only ? [only] : cloudId.options) {
      const p = this.registry.get(id).info,
        e = c.cloud.find((v) => v.id === id)
      p.enabled = !!e?.enabled && !c.off.includes(id)
      p.models = []
      p.status = p.enabled ? 'unconfigured' : 'disabled'
      p.error = undefined
      p.checked = undefined
      delete this.models[id]
    }
  }
  status(): CloudStatus {
    return {
      secure: this.vault.secure(),
      keys: this.vault.status(this.settings().cloud),
      charges: this.ledger.rows,
      blocked: this.ledger.blocked,
      models: this.models
    }
  }
  private access(e: Endpoint) {
    if (Date.now() < (this.cooldown.get(e.id) ?? 0)) throw Error('rate')
    return !official[e.id] && e.auth === 'none' ? { key: '', version: 'none' } : this.vault.read(e)
  }
  private async request(e: Endpoint, url: string, key: string, signal: AbortSignal, body?: string) {
    const res = await this.transport(e, url, key, signal, body)
    if (res.status === 429) {
      const v = res.headers.get('retry-after') || '60'
      this.cooldown.set(
        e.id,
        Date.now() + (Number.isFinite(+v) ? +v * 1000 : Math.max(0, Date.parse(v) - Date.now()) || 60000)
      )
    }
    await check(res, signal)
    return res
  }
  async connect(id: CloudId, approve: (url: string) => Promise<boolean>) {
    const c = this.settings(),
      e = permitted(
        c,
        c.cloud.find((x) => x.id === id)
      )
    this.reset(id)
    const p = this.registry.get(id).info
    try {
      const { key, version } = this.access(e)
      if (!(await approve(target(e) + '/models'))) throw Error('cancelled')
      const signal = AbortSignal.any([this.lifetime.signal, AbortSignal.timeout(30000)])
      const res = await this.request(e, '/models', key, signal)
      const { ids, models } = await catalog(e, res, signal, version)
      this.models[id] = ids
      p.models = models
      p.capabilities = [...new Set(models.flatMap((m) => m.capabilities))]
      p.status = 'connected'
    } catch (err) {
      p.status = 'error'
      p.error = safeError(err)
      throw err
    } finally {
      p.checked = Date.now()
    }
  }
  consent(token: string, allow: boolean) {
    this.approvals.get(token)?.(allow)
  }
  private ask(v: Preview, s: AbortSignal) {
    return new Promise<void>((resolve, reject) => {
      s.throwIfAborted()
      const abort = () => answer(false)
      const answer = (yes: boolean) => {
        s.removeEventListener('abort', abort)
        this.approvals.delete(v.token)
        if (yes) resolve()
        else reject(Error('cancelled'))
      }
      s.addEventListener('abort', abort, { once: true })
      this.approvals.set(v.token, answer)
      this.preview(v)
    })
  }
  private async run(id: CloudId, job: Job) {
    const c = this.settings(),
      e = permitted(
        c,
        c.cloud.find((x) => x.id === id)
      ),
      r = job.request
    const signal = AbortSignal.any([this.lifetime.signal, job.signal])
    if (!c.paid) throw Error('paid')
    if ((r.context.length || r.messages?.length) && !c.externalContext) throw Error('privacy')
    const profile = e.profiles.find((x) => x.model === job.model.model)
    if (!profile || !this.models[id]?.includes(profile.model)) throw Error('model')
    const rate = profile.pricing
    if (!rate) throw Error('unknownPrice')
    const image = r.attachment ? this.images.get(r.attachment) : undefined
    if (r.attachment && (!image || !c.uploads || !profile.vision || !rate.extra)) throw Error('privacy')
    const { key } = this.access(e)
    const { route, raw, preview, warnings } = build(id, profile, r, image)
    if (key && raw.includes(key)) throw Error('secret')
    const n = Math.max(parts(r).estimate, bytes(preview) + 128) + (image ? 4096 : 0)
    if (
      n + r.options.maxOutputTokens >
      Math.min(r.options.contextLimit, job.model.context ?? profile.context)
    )
      throw Error('context')
    const item = reservation(r, asRef(job.model), rate, n)
    const totals = this.ledger.check(c, item)
    if (redact(preview) !== preview) warnings.push('sensitive')
    if ((c.monthly - totals.remaining + item.amount) * 100 >= c.warn * c.monthly) warnings.push('budget')
    await this.ask(
      {
        id: r.id,
        provider: e.name,
        model: profile.model,
        task: r.task,
        token: randomUUID(),
        destination: target(e) + route,
        body: preview,
        image: image ? 'data:image/png;base64,' + image : undefined,
        input: n,
        max: r.options.maxOutputTokens,
        estimate: item.amount,
        ...totals,
        warnings
      },
      signal
    )
    signal.throwIfAborted()
    if (JSON.stringify(this.settings()) !== JSON.stringify(c) || this.access(e).key !== key)
      throw Error('stale')
    item.at = Date.now()
    await this.ledger.reserve(c, item)
    try {
      signal.throwIfAborted()
      const res = await this.request(e, route, key, signal, raw)
      const out =
        r.task === 'EMBEDDING'
          ? await embedding(res, signal)
          : await read(id, res, signal, r.options.stream, job.emit)
      await this.ledger.settle(r.id, rate, out.usage)
      if (out.usage?.input != null && out.usage.output != null) {
        out.usage.estimated = estimateCost(rate, out.usage.input, out.usage.output, out.usage.cached)
        out.usage.currency = 'USD'
      }
      return out
    } catch (err) {
      await this.ledger.settle(r.id, rate)
      throw err
    }
  }
}
