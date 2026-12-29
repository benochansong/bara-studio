import { dialog, shell, type BrowserWindow } from 'electron'
import { join, dirname, extname } from 'node:path'
import type { MediaSession } from '../media/session'
import type { Cloud } from '../ai/cloud/provider'
import type { Settings } from '../../shared/ai/config'
import type { Job, Command, Answer, Progress, Result } from '../../shared/imageGen/model'
import { provider } from './providers'
import { cloud, readGraph, validate } from '../../shared/imageGen/workflow'
import { bounded } from '../services/files'
import { Comfy } from './comfy'
import { amount, endpoint } from './cloud'
import { Journal, store, space, readImage, writeUnique, inside, parts } from './storage'
import { analyze, decode, finish, hash, prepare } from './pixels'
const fingerprint = (j: Job) => hash(JSON.stringify({ ...j, phase: '', reason: '', remote: '', updated: 0 }))
type Ticket = {
  path: string
  generation: number
  expires: number
  items: Map<string, string>
  paid: boolean
  spent: number
  unit: number
}
function message(e: unknown) {
  const code = e instanceof Error ? e.message : ''
  return /^(?:model|node) [a-zA-Z0-9_. ()-]{1,120}$|^[a-zA-Z]{2,24}$/.test(code)
    ? code
    : (e as NodeJS.ErrnoException)?.code === 'ENOSPC'
      ? 'disk'
      : 'invalid'
}
export class Images {
  private running = new Map<string, AbortController>()
  private tickets = new Map<string, Ticket>()
  constructor(
    private win: BrowserWindow,
    private root: string,
    private media: MediaSession,
    private path: () => string,
    private ff: () => string | undefined,
    private config: () => Settings,
    private api: Cloud
  ) {}
  get busy() {
    return !!this.running.size
  }
  close() {
    for (const c of this.running.values()) c.abort()
    this.tickets.clear()
  }
  private async plan(q: Extract<Command, { jobs: Job[] }>, path: string, journal: Journal): Promise<Answer> {
    const list = q.jobs,
      j = list[0],
      p = j.settings,
      paid = cloud(p),
      generation = this.media.generation,
      s = this.config()
    if (
      new Set(list.map((x) => x.id)).size !== list.length ||
      list.some(
        (x) =>
          x.project !== j.project ||
          x.settings.provider !== p.provider ||
          x.settings.server.host !== p.server.host ||
          x.settings.server.port !== p.server.port
      )
    )
      throw Error('invalid')
    const adapter = provider(j, { settings: this.config, api: this.api, ff: this.ff })
    const status = await adapter.initialize()
    let need = 0
    for (const item of list) {
      adapter.validateRequest(item)
      if (item.ref) {
        const src = await this.media.source(item.ref)
        if (src.asset.type !== 'image') throw Error('reference')
      }
      const prior = await journal.read(item.id)
      if (
        (prior?.job.remote ?? '') !== item.remote ||
        this.running.has(item.id) ||
        [...this.tickets.values()].some((t) => t.items.has(item.id) && t.expires > Date.now())
      )
        throw Error('duplicate')
      if (
        prior &&
        ((prior.job.phase !== 'Queued' && (paid || !prior.job.remote || prior.card)) ||
          fingerprint(prior.job) !== fingerprint(item))
      )
        throw Error('duplicate')
      need += item.settings.width * item.settings.height * 4
    }
    await space(dirname(path), need)
    const fee = paid ? amount(list) : undefined
    if (fee) this.api.vault.read(endpoint(j, s))
    const totals = fee ? this.api.ledger.check(s, fee) : {}
    if (q.action === 'estimate') return { ...totals, status }
    if (paid || (list.some((x) => x.ref) && p.provider === 'ComfyUI')) {
      const l = (a: string, b: string) => (q.ko ? b : a)
      const r = await dialog.showMessageBox(this.win, {
        type: 'warning',
        buttons: [l('Cancel', '취소'), l('Approve', '승인')],
        defaultId: 0,
        cancelId: 0,
        message: paid
          ? l('Send prompts to the paid image provider?', '유료 이미지 서비스로 프롬프트를 보내시겠습니까?')
          : l('Transfer selected images to local ComfyUI?', '선택 이미지를 로컬 ComfyUI에 전달할까요?'),
        detail: [
          p.provider,
          paid ? p.model : p.server.host + ' / ' + p.server.port,
          list.length + ' ' + l('images', '장'),
          fee ? 'USD ' + fee.amount : l('Local service only', '로컬 전용'),
          j.prompt.slice(0, 350)
        ].join('\n')
      })
      if (r.response !== 1) throw Error('cancelled')
    }
    if (generation !== this.media.generation || this.path() !== path || s !== this.config())
      throw Error('stale')
    const ticket = fee?.id ?? crypto.randomUUID()
    if (
      list.some(
        (item) => this.running.has(item.id) || [...this.tickets.values()].some((t) => t.items.has(item.id))
      )
    )
      throw Error('duplicate')
    for (const [id, t] of this.tickets) if (t.expires < Date.now()) this.tickets.delete(id)
    this.tickets.set(ticket, {
      path,
      generation,
      expires: Date.now() + 86400000,
      paid,
      unit: p.unit,
      spent: 0,
      items: new Map(list.map((x) => [x.id, fingerprint(x)]))
    })
    try {
      for (const x of list) {
        const old = await journal.read(x.id)
        if (old) {
          if (
            old.card ||
            old.job.remote !== x.remote ||
            (!x.remote && old.job.phase !== 'Queued') ||
            fingerprint(old.job) !== fingerprint(x)
          )
            throw Error('duplicate')
        } else if (!x.remote) await journal.save({ ...x, phase: 'Queued' })
        else throw Error('unknown')
      }
      if (fee) await this.api.ledger.reserve(s, fee)
    } catch (e) {
      this.tickets.delete(ticket)
      throw e
    }
    return { ...totals, ticket, status }
  }
  private async execute(
    j: Job,
    ticket: string,
    path: string,
    journal: Journal,
    c: AbortController
  ): Promise<Answer> {
    const start = Date.now(),
      generation = this.media.generation,
      p = j.settings,
      signal = c.signal
    const guard = () => {
      if (this.path() !== path || generation !== this.media.generation) throw Error('stale')
      signal.throwIfAborted()
    }
    const link = async (file: string, card: Result, thumbnail: string) => {
      guard()
      const tags = [
        'BARA',
        p.tool === 'Generate'
          ? 'AI Generated'
          : p.tool === 'Character'
            ? 'Character Reference'
            : p.tool === 'Upscale'
              ? 'Upscaled Image'
              : 'Edited Image',
        'Scene ' + (j.sceneNo + 1),
        p.model.slice(0, 100)
      ].filter(Boolean)
      const asset = await this.media.grantImage(file, card.media, thumbnail, tags, generation)
      return { output: { result: card, asset }, remote: j.remote }
    }
    const prior = await journal.read(j.id)
    if (prior && fingerprint(prior.job) !== fingerprint(j)) throw Error('stale')
    if (prior?.card && prior.file) {
      const target = join(
        await inside(dirname(path), parts(j)),
        'v' + j.revision + '_' + j.id + '.' + p.format
      )
      if (target !== prior.file) throw Error('access')
      const raw = await readImage(target)
      if (hash(raw) !== prior.card.hash) throw Error('corrupt')
      return link(target, prior.card, (await analyze(await decode(raw), p)).thumbnail)
    }
    const t = this.tickets.get(ticket)
    if (
      !t ||
      t.path !== path ||
      t.generation !== generation ||
      t.expires < Date.now() ||
      t.items.get(j.id) !== fingerprint(j)
    )
      throw Error('approval')
    t.items.delete(j.id)
    if (!prior || prior.job.remote !== j.remote || (prior.job.phase !== 'Queued' && !prior.job.remote))
      throw Error('duplicate')
    j = { ...j, remote: prior.job.remote }
    let peak: number | null = null,
      total = 0,
      version = '',
      cardSaved = false,
      submitted = false
    const notify = (image: Progress) => {
      if (image.available !== undefined) peak = Math.max(peak ?? 0, total - image.available)
      if (!this.win.isDestroyed())
        this.win.webContents.send('studio:ai-update', { id: j.id, stage: 'running', image })
    }
    const progress = (phase: Job['phase']) => notify({ id: j.id, phase })
    try {
      guard()
      validate(j, this.config().privacy === 'localOnly' || this.config().mode === 'localOnly')
      progress('Preparing')
      await journal.save({ ...j, phase: 'Preparing' })
      const src = j.ref ? await this.media.source(j.ref) : undefined
      if (src && src.asset.type !== 'image') throw Error('reference')
      const input = src ? await prepare(await readImage(src.path), j) : undefined
      guard()
      const adapter = provider(j, { settings: this.config, api: this.api, ff: this.ff }, c)
      const s = await adapter.initialize()
      if (s) {
        version = s.version
        total = s.total
        peak = total - s.available
      }
      guard()
      const raw = await adapter.generate(j, {
        upload: input?.upload,
        notify,
        track: async (remote) => {
          j = { ...j, remote, phase: 'Generating', updated: Date.now() }
          await journal.save(j)
        },
        beforeCharge: async () => {
          if (!t.paid) throw Error('privacy')
          await journal.save({ ...j, phase: 'Unknown' })
          guard()
          t.spent++
          submitted = true
        }
      })
      progress('Processing')
      const image = await finish(raw, j, input)
      guard()
      progress('Saving')
      const { file, card } = await store(dirname(path), j, image, Date.now() - start, version, peak)
      await journal.save({ ...j, phase: 'Review', updated: Date.now() }, file, card)
      cardSaved = true
      return await link(file, card, image.thumbnail)
    } catch (e) {
      const error = signal.aborted ? 'cancelled' : message(e)
      if (!cardSaved)
        await journal
          .save({
            ...j,
            phase: submitted || error === 'unknown' ? 'Unknown' : signal.aborted ? 'Cancelled' : 'Failed',
            updated: Date.now(),
            reason: error
          })
          .catch(() => {})
      return { error: submitted ? 'unknown' : error, remote: j.remote }
    } finally {
      if (!t.items.size) {
        this.tickets.delete(ticket)
        if (t.paid) await this.api.ledger.imageSettlement(ticket, t.spent * t.unit)
      }
    }
  }
  async handle(q: Command): Promise<Answer> {
    try {
      if (q.action === 'inspect')
        return { status: await new Comfy(q.server).inspect(AbortSignal.timeout(30000)) }
      if (q.action === 'cancel') {
        this.running.get(q.id)?.abort()
        return {}
      }
      if (q.action === 'release') {
        const t = this.tickets.get(q.ticket)
        if (t?.paid) await this.api.ledger.imageSettlement(q.ticket, t.spent * t.unit)
        this.tickets.delete(q.ticket)
        return {}
      }
      if (q.action === 'workflow') {
        const r = await dialog.showOpenDialog(this.win, {
          properties: ['openFile'],
          filters: [{ name: 'API Workflow', extensions: ['json'] }]
        })
        if (r.canceled) return {}
        const workflow = await bounded(r.filePaths[0], 150000)
        readGraph(workflow)
        return { workflow }
      }
      if ('asset' in q) {
        const src = await this.media.source(q.asset)
        if (src.asset.type !== 'image') throw Error('access')
        if (q.action === 'reveal') {
          shell.showItemInFolder(src.path)
          return {}
        }
        const ext = extname(src.path)
        const res = await dialog.showSaveDialog(this.win, {
          defaultPath: 'Bara-' + crypto.randomUUID() + ext
        })
        if (res.canceled || !res.filePath) return {}
        if (extname(res.filePath).toLowerCase() !== ext.toLowerCase()) throw Error('invalid')
        await writeUnique(res.filePath, await readImage(src.path))
        if (q.metadata && q.job) await writeUnique(res.filePath + '.json', Buffer.from(JSON.stringify(q.job)))
        return {}
      }
      const path = this.path()
      if (!path) throw Error('saveFirst')
      const project = 'jobs' in q ? q.jobs[0].project : 'project' in q ? q.project : q.job.project
      const journal = new Journal(join(this.root, 'ImageHistory'), path, project)
      if ('jobs' in q) return await this.plan(q, path, journal)
      if (q.action === 'restore') return { found: await journal.list() }
      const id = q.job.id
      if (this.running.has(id) || this.running.size >= 4) throw Error('busy')
      const c = new AbortController()
      this.running.set(id, c)
      try {
        return await this.execute(q.job, q.ticket, path, journal, c)
      } finally {
        this.running.delete(id)
      }
    } catch (e) {
      return { error: message(e) }
    }
  }
}
