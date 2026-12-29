import { join } from 'node:path'
import { readdir, unlink, stat } from 'node:fs/promises'
import { z } from 'zod'
import type { SafeStorage } from 'electron'
import { Vault } from '../ai/cloud/vault'
import { initial } from '../../shared/ai/cloud'
import { readIndex, writeIndex } from '../services/files'
import { hash } from '../imageGen/pixels'
import { bytes } from '../imageGen/comfy'
import { get, retryAt, content, type Transport } from './network'
import { domain, urlFor, routes, normalize, type Entry } from './adapters'
import { external, terms, type Candidate, type Remote, type Find, type Reply } from '../../shared/stock/model'
import { capabilities } from '../../shared/stock/policy'
const endpoint = (p: Remote) => ({ ...initial('custom'), base: 'https://' + domain[p] })
export const age = 86400000
export const valid = (x: Entry) => !!x.expires && x.expires > Date.now()
const cache = z.strictObject({ at: z.number(), data: z.unknown() })
export interface StockMediaProvider {
  initialize(): Promise<void>
  getProviderInfo(): Remote
  getCapabilities(): ReturnType<typeof capabilities>
  checkAvailability(): boolean
  validateConfiguration(): void
  search(q: Find): Promise<Reply>
  getAssetDetails(token: string): Entry
  getPreview(token: string, kind: string, range: string, signal: AbortSignal): Promise<Response>
  getUsageRequirements(): string
  cancel(id: string): void
  dispose(): void
}
export class Catalog implements StockMediaProvider {
  private vault: Vault
  private entries = new Map<string, Entry>()
  private jobs = new Map<string, AbortController>()
  private wait = 0
  private pending = false
  private tracked = new Set<string>()
  private folder: string
  private events: string
  constructor(
    private p: Remote,
    root: string,
    store: ConstructorParameters<typeof Vault>[1] & Pick<SafeStorage, 'isEncryptionAvailable'>,
    private blocked: () => boolean,
    private transport: Transport = get
  ) {
    const dir = join(root, 'Stock', p)
    this.vault = new Vault(dir, store)
    this.folder = join(dir, 'Search')
    this.events = join(dir, 'events.json')
  }
  async initialize() {
    await this.vault.load()
    this.tracked = new Set(await readIndex(this.events, z.array(z.string()), []))
    await this.clear(true)
  }
  getProviderInfo() {
    return this.p
  }
  getCapabilities() {
    return capabilities(this.p)
  }
  getUsageRequirements() {
    return terms[this.p]
  }
  checkAvailability() {
    return !!this.status()
  }
  validateConfiguration() {
    if (this.blocked()) throw Error('privacy')
    if (Date.now() < this.wait) throw Error('rate')
    return this.vault.read(endpoint(this.p))
  }
  status() {
    return this.vault.status([endpoint(this.p)]).custom
  }
  secure() {
    return this.vault.secure()
  }
  async credentials(secret: string, persist: boolean) {
    if (this.pending) throw Error('busy')
    if (!secret) await this.vault.clear()
    else await this.vault.save(endpoint(this.p), secret, persist)
    this.entries.clear()
  }
  async clear(expired = false) {
    if (!expired) this.entries.clear()
    let size = 0
    for (const f of await readdir(this.folder).catch(() => [] as string[])) {
      if (!/^[0-9a-f]{64}\.json$/.test(f)) continue
      const file = join(this.folder, f),
        info = await stat(file).catch(() => undefined)
      if (!info) continue
      if (!expired || info.mtimeMs < Date.now() - age) await unlink(file).catch(() => {})
      else size += info.size
    }
    return size
  }
  private async send(url: URL, headers: Record<string, string>, signal: AbortSignal) {
    if (this.blocked() || url.hostname !== domain[this.p] || url.protocol !== 'https:' || url.port)
      throw Error('privacy')
    const r = await this.transport(url, AbortSignal.any([signal, AbortSignal.timeout(22000)]), headers)
    const remaining = r.headers.has('x-ratelimit-remaining')
      ? Number(r.headers.get('x-ratelimit-remaining'))
      : undefined
    if (r.status === 429 || remaining === 0) this.wait = retryAt(r.headers, this.p)
    const raw = (await bytes(r, 3000000)).toString()
    return { data: JSON.parse(raw) as unknown, remaining }
  }
  async search(q: Find): Promise<Reply> {
    if (q.provider !== this.p || this.pending) throw Error('busy')
    const credential = this.validateConfiguration(),
      key = credential.key,
      requests = routes(q, key)
    if (!requests.length) throw Error('unsupported')
    this.pending = true
    const c = new AbortController(),
      results: Candidate[] = []
    this.jobs.set(q.id, c)
    let calls = 0,
      total = 0,
      remaining: number | undefined
    try {
      for (const route of requests) {
        const file = join(
          this.folder,
          hash(route.url.href.replace(encodeURIComponent(key), '*') + credential.version) + '.json'
        )
        const old = this.p === 'Pixabay' ? await readIndex(file, cache, { at: 0, data: null }) : undefined
        let data: unknown,
          at = Date.now()
        if (old && old.at > at - age && old.at <= at) {
          data = old.data
          at = old.at
        } else {
          this.validateConfiguration()
          const reply = await this.send(route.url, route.headers, c.signal)
          const raw = JSON.stringify(reply.data)
          if (key.length > 7 && raw.includes(key)) throw Error('response')
          data = reply.data
          remaining = reply.remaining
          calls++
          if (this.p === 'Pixabay') await writeIndex(file, { at, data })
        }
        if (this.blocked()) throw Error('privacy')
        c.signal.throwIfAborted()
        const normalized = normalize(this.p, data, route.video, q.query, at)
        total += normalized.total
        for (const x of normalized.entries) {
          const token = crypto.randomUUID()
          this.entries.set(token, x)
          const card = { ...x }
          delete card.track
          const proxy = (k: string, value?: string) =>
            !value ? undefined : this.p === 'Unsplash' ? value : 'bara-media://stock/' + token + '/' + k
          results.push({
            ...card,
            token,
            files: card.files.map((f) => ({ ...f, url: undefined })),
            thumbnail: proxy('thumb', x.thumbnail),
            preview: proxy('image', x.preview),
            video: proxy('video', x.video)
          })
          if (this.entries.size > 1200) this.entries.delete(this.entries.keys().next().value!)
        }
      }
      return { results, total, calls, remaining, cached: calls === 0, wait: this.wait }
    } finally {
      this.pending = false
      this.jobs.delete(q.id)
    }
  }
  has(token: string) {
    return this.entries.has(token)
  }
  allowPhoto(url: string) {
    return (
      !this.blocked() &&
      this.p === 'Unsplash' &&
      [...this.entries.values()].some((x) => valid(x) && (x.thumbnail === url || x.preview === url))
    )
  }
  getAssetDetails(token: string) {
    if (this.blocked()) throw Error('privacy')
    const x = this.entries.get(token)
    if (!x || !valid(x)) throw Error('expired')
    return x
  }
  async getPreview(token: string, kind: string, range: string, signal: AbortSignal) {
    const x = this.getAssetDetails(token),
      url = kind === 'thumb' ? x.thumbnail : kind === 'image' ? x.preview : kind === 'video' ? x.video : null
    if (!url || this.p === 'Unsplash') throw Error('access')
    const r = await content(
      this.p,
      url,
      AbortSignal.any([signal, AbortSignal.timeout(120000)]),
      range,
      '',
      this.transport
    )
    const type = r.headers.get('content-type')?.split(';')[0] ?? ''
    if (this.blocked() || !type.startsWith(kind === 'video' ? 'video/' : 'image/')) {
      await r.body?.cancel()
      throw Error('privacy')
    }
    const h = new Headers({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Type': type
    })
    for (const k of ['content-length', 'content-range', 'accept-ranges'])
      if (r.headers.has(k)) h.set(k, r.headers.get(k)!)
    return new Response(r.body, { status: r.status, headers: h })
  }
  async track(token: string, id: string) {
    const x = this.getAssetDetails(token)
    if (!x.track || this.p !== 'Unsplash') throw Error('unsupported')
    if (this.tracked.has(id)) throw Error('duplicate')
    const identity = this.validateConfiguration()
    this.tracked.add(id)
    await writeIndex(this.events, [...this.tracked])
    const c = new AbortController()
    this.jobs.set(id, c)
    try {
      await this.send(
        urlFor(this.p, x.track, 'track'),
        { Authorization: 'Client-ID ' + identity.key },
        c.signal
      )
    } finally {
      this.jobs.delete(id)
    }
  }
  cancel(id: string) {
    this.jobs.get(id)?.abort()
  }
  dispose() {
    for (const c of this.jobs.values()) c.abort()
    this.entries.clear()
    this.vault.close()
  }
}
export const registry = (
  ...args: ConstructorParameters<typeof Catalog> extends [Remote, ...infer R] ? R : never
) => new Map(external.map((p) => [p, new Catalog(p, ...args)]))
