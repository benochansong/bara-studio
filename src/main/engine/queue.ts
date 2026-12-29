import { randomUUID } from 'node:crypto'
import { type Add, type Prefs, type Job, type Status, done, family } from '../../shared/engine'
import { Fault } from './runner'
export type Worker = (job: Job, signal: AbortSignal, update: (s: Partial<Job>) => void) => Promise<void>
export class Queue {
  jobs: Job[] = []
  paused = false
  holdProxies = false
  running = new Map<string, AbortController>()
  private waiters = new Set<() => void>()
  constructor(
    public prefs: Prefs,
    private work: Worker,
    private notify: () => void
  ) {}
  enqueue(r: Add, name: string, revision: string, render = false) {
    const kind = render ? 'render' : r.kind
    const job: Job = {
      id: randomUUID(),
      session: r.session,
      project: r.project,
      settings: r.settings,
      asset: r.asset,
      kind,
      name,
      revision,
      status: r.start ? 'queued' : 'pending',
      created: Date.now(),
      warnings: [],
      retries: 0,
      priority: kind === 'filmstrip' || kind === 'probe' ? 2 : kind === 'proxy' ? 0 : 1,
      token: r.token
    }
    if (this.jobs.filter((j) => !done(j.status)).length >= 150) throw new Fault('busy')
    this.jobs.push(job)
    this.pump()
    return job
  }
  move(id: string) {
    const job = this.find(id)
    if (!['queued', 'pending'].includes(job.status)) return
    job.priority = 3
    this.jobs = [job, ...this.jobs.filter((j) => j !== job)]
    this.pump()
  }
  find(id: string) {
    const job = this.jobs.find((j) => j.id === id)
    if (!job) throw new Fault('expired')
    return job
  }
  retry(id: string) {
    const j = this.find(id)
    if (!['cancelled', 'failed'].includes(j.status)) return
    Object.assign(j, {
      status: 'queued',
      warnings: [],
      phase: undefined,
      report: undefined,
      frame: undefined,
      segment: undefined,
      error: undefined,
      detail: undefined,
      finished: undefined,
      percent: undefined,
      eta: undefined,
      retries: j.retries + 1
    })
    this.pump()
  }
  cancel(j: Job) {
    if (done(j.status)) return
    const a = this.running.get(j.id)
    if (a) {
      j.status = 'cancelling'
      a.abort()
    } else {
      j.status = 'cancelled'
      j.finished = Date.now()
    }
    this.notify()
  }
  stop() {
    this.paused = true
    for (const j of this.jobs) this.cancel(j)
    this.notify()
  }
  resume() {
    this.paused = false
    for (const j of this.jobs) if (j.status === 'pending') j.status = 'queued'
    this.pump()
  }
  async shutdown() {
    this.stop()
    if (this.running.size) await new Promise<void>((ok) => this.waiters.add(ok))
  }
  pump() {
    this.notify()
    if (this.paused) return
    for (const j of this.jobs.filter((j) => j.status === 'queued').sort((a, b) => b.priority - a.priority)) {
      if (this.running.size >= this.prefs.total) return
      if (this.holdProxies && j.proxyProfile) continue
      const f = family(j.kind)
      if (
        this.jobs.filter((x) => this.running.has(x.id) && family(x.kind) === f).length >=
        (f === 'video' ? 1 : this.prefs[f])
      )
        continue
      const controller = new AbortController()
      this.running.set(j.id, controller)
      j.status = 'preparing'
      j.started = Date.now()
      const update = (data: Partial<Job>) => {
        if (!controller.signal.aborted) {
          Object.assign(j, data)
          this.notify()
        }
      }
      const finish = (s: Status) => {
        j.status = s
        j.finished = Date.now()
        this.running.delete(j.id)
        if (!this.running.size) {
          for (const w of this.waiters) w()
          this.waiters.clear()
        }
        this.notify()
        this.pump()
      }
      void this.work(j, controller.signal, update).then(
        () => {
          j.percent = 100
          j.eta = 0
          finish('completed')
        },
        (e) => {
          const cancel = controller.signal.aborted || (e instanceof Fault && e.message === 'cancelled')
          if (!cancel) {
            j.error = e instanceof Fault ? e.message : 'processing'
            j.detail = (e instanceof Fault ? e.detail : String(e)).slice(-4096)
          }
          finish(cancel ? 'cancelled' : 'failed')
        }
      )
    }
  }
}
