import { app, dialog, type BrowserWindow } from 'electron'
import { projectCopy } from './copy'
import { join } from 'node:path'
import type { Worker } from 'node:worker_threads'
import { request, type Job, type Internal, type Reply } from '../../shared/recovery/model'
import { atomic, localPath } from '../services/files'
import type { Projects } from '../services/projects'
import { Sessions } from './sessions'
import { failure } from './operations'

export class RecoveryService {
  readonly home = join(app.getPath('userData'), 'Recovery')
  readonly sessions = new Sessions(this.home)
  private worker?: Worker
  private stopping = false
  private ready = this.sessions.start().then(
    () => true,
    () => false
  )
  private tail = Promise.resolve()
  private timer = setInterval(() => {
    if (!this.stopping) void this.sessions.update({ activeJobs: this.jobs() }).catch(() => {})
  }, 10000)
  constructor(
    private win: BrowserWindow,
    private projects: Projects,
    private jobs: () => Job[],
    private safe: boolean
  ) {}
  fault() {
    void this.sessions.update({ fault: true, activeJobs: this.jobs() }).catch(() => {})
  }
  abandon() {
    if (this.stopping) return
    this.stopping = true
    clearInterval(this.timer)
    void this.worker?.terminate()
  }
  async finish() {
    this.stopping = true
    clearInterval(this.timer)
    await this.ready
    await this.tail
    await this.sessions.update({ cleanShutdown: !this.sessions.state.fault, activeJobs: [] }).catch(() => {})
    await this.worker?.terminate()
  }
  private async send(ctx: Internal) {
    const create = (await import('./worker?nodeWorker')).default
    const w = (this.worker ??= create({ workerData: { home: this.home } }))
    return new Promise<Reply>((resolve, reject) => {
      const clear = () => {
        w.off('message', done)
        w.off('error', failed)
        w.off('exit', failed)
      }
      const done = (result: Reply) => {
        clear()
        resolve(result)
      }
      const failed = () => {
        clear()
        this.worker = undefined
        reject(Error('storage'))
      }
      w.once('message', done)
      w.once('error', failed)
      w.once('exit', failed)
      try {
        w.postMessage(ctx)
      } catch {
        clear()
        reject(Error('invalid'))
      }
    })
  }
  run(raw: unknown) {
    if (this.stopping) return Promise.resolve<Reply>({ error: 'busy' })
    const task = this.tail.then(() => this.handle(raw)).catch(failure)
    this.tail = task.then(() => {})
    return task
  }
  private async handle(raw: unknown): Promise<Reply> {
    if (!(await this.ready)) return { error: 'storage' }
    const q = request.parse(raw) as Internal['q']
    if (q.op === 'safe') {
      if (this.jobs().length) return { error: 'busy' }
      if (process.defaultApp && process.env.ELECTRON_RENDERER_URL) return { error: 'busy' }
      const args = process.argv
        .slice(1)
        .filter((s) => !['--bara-safe-mode', '--safe-mode', '--disable-hardware-acceleration'].includes(s))
      if (q.enable) args.push('--bara-safe-mode')
      app.relaunch({ args })
      this.win.close()
      return {}
    }
    const { live, unclean, jobs } = await this.sessions.inspect('settings' in q ? q.settings.sessionDays : 30)
    const ctx: Internal = {
      q,
      live,
      unclean,
      instance: this.sessions.id,
      time: Date.now(),
      original: this.projects.currentPath,
      allowed: q.op === 'verify' || q.op === 'report' ? await this.projects.media.recoveryGrants() : [],
      jobs: this.jobs()
    }
    if (q.op === 'location') {
      const d = await dialog.showOpenDialog(this.win, { properties: ['openDirectory', 'createDirectory'] })
      if (d.canceled || !d.filePaths[0]) return { cancelled: true }
      if (!localPath(d.filePaths[0])) throw Error('storage')
      ctx.destination = d.filePaths[0]
    }
    if (q.op === 'store') await this.sessions.update({ pending: true, activeJobs: ctx.jobs })
    const r = await this.send(ctx)
    if (q.op === 'store') await this.sessions.finish(r.entry)
    if (q.op === 'list') {
      r.safe = this.safe
      r.interrupted = jobs
      r.sessionCount = unclean.length
      if (r.health?.source === 'online' && (await this.projects.changed())) r.health.source = 'changed'
    }
    if (q.op === 'verify' && q.open && r.project) {
      const recent = r.source && this.projects.history.recent.some((x) => x.path === r.source)
      r.project = await projectCopy(
        r.project,
        recent && r.source
          ? { path: r.source, home: this.projects.history.root, grants: ctx.allowed ?? [] }
          : undefined
      )
      r.offline = await this.projects.adopt(r.project, r.offline ?? [], q.ko)
      if (r.report && r.offline.length) {
        r.report.missing = r.offline.length
        r.report.status = 'relink'
      }
    }
    if (q.op === 'report' && r.report) {
      const sel = await dialog.showSaveDialog(this.win, {
        defaultPath: 'BARA-Recovery-' + q.id + '.' + q.format,
        filters: [{ name: 'BARA STUDIO', extensions: [q.format] }]
      })
      if (sel.canceled || !sel.filePath) return { cancelled: true }
      if (!sel.filePath.toLowerCase().endsWith('.' + q.format)) throw Error('invalid')
      const text =
        q.format === 'json'
          ? JSON.stringify(r.report, null, 2)
          : Object.entries(r.report)
              .map(([k, v]) => k + '  ' + v)
              .join('\r\n')
      await atomic(sel.filePath, text, () => {}, false)
      return { report: r.report }
    }
    if (r.source && !this.projects.history.recent.some((x) => x.path === r.source)) delete r.source
    return r
  }
}
