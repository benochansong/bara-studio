import { freemem } from 'node:os'
import { heavy } from '../engine/workload'
import { priority, contract, type AIRequest } from '../../shared/ai/tasks'
import { parts } from '../../shared/ai/context'
import { validate } from '../../shared/ai/output'
import { asRef, choose } from '../../shared/ai/models'
import type { Event, Result } from '../../shared/ai/ipc'
import { Journal } from './journal'
import { Registry, type Job, type Output } from './registry'
import { guard, key, safeError, hasSecret } from './security'
const rank = (p: AIRequest['priority']) => priority.options.indexOf(p)
function abortable<T>(work: Promise<T>, signal: AbortSignal) {
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort))
    if (signal.aborted) abort()
  })
}
export class AIEngine {
  readonly registry = new Registry()
  private jobs = new Map<string, AbortController>()
  private recent = new Set<string>()
  private pending = new Set<string>()
  constructor(
    readonly journal: Journal,
    private send: (event: Event) => void
  ) {}
  cancel(id: string) {
    this.jobs.get(id)?.abort()
  }
  order(id: string, p: AIRequest['priority']) {
    return this.jobs.has(id) && heavy.reprioritize(id, rank(p))
  }
  get activeIds() {
    return Array.from(this.jobs.keys())
  }
  get busy() {
    return this.jobs.size > 0
  }
  close() {
    for (const c of this.jobs.values()) c.abort()
    this.registry.close()
  }
  async run(r: AIRequest): Promise<Result> {
    guard(r)
    if (this.recent.has(r.id) || this.jobs.has(r.id)) throw Error('duplicate')
    if (this.jobs.size >= 12) throw Error('busy')
    const c = this.journal.data.settings
    const { model, reason } = choose(
      r,
      c,
      this.registry.list().flatMap((p) => p.models),
      freemem()
    )
    if (!model.local && !c.paid) throw Error('paid')
    if (r.attachment && (model.local || !model.capabilities.includes('vision') || !c.uploads))
      throw Error('privacy')
    const adapter = this.registry.get(model.provider)
    const generate = adapter.generate?.bind(adapter)
    if (!generate || contract(r.task).input !== 'text') throw Error('capability')
    r = { ...r, model: asRef(model) }
    const hash = key(r, model.version)
    if (this.pending.has(hash)) throw Error('duplicate')
    const ctrl = new AbortController(),
      id = r.id,
      created = Date.now()
    this.pending.add(hash)
    this.jobs.set(id, ctrl)
    this.recent.add(id)
    if (this.recent.size > 2000) this.recent.delete(this.recent.values().next().value!)
    const result: Result = {
      id,
      model: asRef(model),
      version: model.version,
      projectId: r.projectId,
      created,
      task: r.task,
      elapsed: 0,
      format: r.format,
      template: r.template,
      status: 'failed',
      reason,
      options: r.options,
      cache: false,
      warnings: [],
      usage: { source: 'unknown' },
      estimate: parts(r).estimate
    }
    const use = !r.attachment && c.cache && r.policy !== 'none' && !contract(r.task).live
    let text = '',
      timer: NodeJS.Timeout | undefined,
      buffer = '',
      timeout = false
    const update: Job['update'] = (stage, usage) => this.send({ id, stage, usage })
    const flush = () => {
      clearTimeout(timer)
      timer = undefined
      if (buffer && !ctrl.signal.aborted) this.send({ id, stage: 'streaming', text: buffer })
      buffer = ''
    }
    try {
      update('queued')
      const cached =
        use && r.policy !== 'refresh' ? await this.journal.cached(hash, r.policy === 'session') : undefined
      ctrl.signal.throwIfAborted()
      if (cached !== undefined) {
        result.cache = true
        result.usage = { source: 'cache' }
        text = cached
      } else {
        const output = await heavy.run(
          ctrl.signal,
          async () => {
            update('loading')
            const deadline = setTimeout(() => {
              timeout = true
              ctrl.abort()
            }, r.options.timeout * 1000)
            try {
              const job: Job = {
                request: r,
                model,
                signal: ctrl.signal,
                update,
                emit(delta) {
                  if (ctrl.signal.aborted) return
                  if (text.length + delta.length > 512000) throw Error('size')
                  text += delta
                  buffer += delta
                  if (!timer) timer = setTimeout(flush, 60)
                }
              }
              let retries = 0
              for (;;) {
                try {
                  update('running')
                  return await abortable<Output>(generate(job), ctrl.signal)
                } catch (e) {
                  if (
                    !model.local ||
                    ctrl.signal.aborted ||
                    text ||
                    safeError(e) !== 'network' ||
                    retries++ >= c.retries
                  )
                    throw e
                  update('warning')
                }
              }
            } finally {
              clearTimeout(deadline)
            }
          },
          id,
          rank(r.priority)
        )

        ctrl.signal.throwIfAborted()
        flush()
        guard(output)
        text = output.text
        result.finish = output.finish
        result.metrics = output.metrics
        result.usage = output.usage ?? result.usage
        result.warnings = output.warnings ?? []
        if (output.partial) throw Error('truncated')
      }
      update('validating')
      guard(text)
      try {
        const checked = validate(r, text)
        text = checked.text
        if (checked.repaired) result.warnings.push('fence')
      } catch {
        throw Error('invalid')
      }
      result.status = 'completed'
      result.text = text
      if (use && !result.cache)
        await this.journal.cache(hash, r, text).catch(() => result.warnings.push('storage'))
    } catch (e) {
      result.error = ctrl.signal.aborted ? (timeout ? 'timeout' : 'cancelled') : safeError(e)
      const code = result.error
      result.status =
        code === 'timeout' || code === 'cancelled' || code === 'invalid'
          ? code
          : code === 'refused' || code === 'blocked'
            ? 'blocked'
            : code === 'truncated'
              ? 'partial'
              : 'failed'
      if (text && !hasSecret(text) && code !== 'size') result.text = text.slice(0, 512000)
    } finally {
      clearTimeout(timer)
      result.elapsed = Date.now() - created
      this.pending.delete(hash)
      this.jobs.delete(id)
    }
    await this.journal.record(result, r).catch(() => result.warnings.push('storage'))
    update(
      result.status === 'completed' ? 'completed' : result.status === 'cancelled' ? 'cancelled' : 'failed',
      result.usage
    )
    return result
  }
}
