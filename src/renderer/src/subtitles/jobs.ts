import { begin } from '../audio/work'
import type { Job, Result } from './work'
import { set, fail } from './state'
import { useProjectStore } from '../stores/editor'
let abort: (() => void) | undefined
export const stop = () => abort?.()
export function job(j: Job, done: (r: Result) => void) {
  stop()
  const worker = new Worker(new URL('./subtitles.worker.ts', import.meta.url), { type: 'module' })
  const revision = useProjectStore.getState().revision
  const task = begin('subtitle', () => stop())
  const finish = () => {
    clearTimeout(timer)
    worker.terminate()
    abort = undefined
    set({ progress: 0 })
  }
  const timer = setTimeout(
    () => {
      task.finish('failed', 'timeout')
      finish()
      fail(j.kind === 'search' ? 'query' : 'large')
    },
    j.kind === 'search' ? 4000 : 90000
  )
  abort = () => {
    task.finish('cancelled')
    finish()
  }
  set({ progress: 2, message: '' })
  worker.onmessage = (e: MessageEvent<Result>) => {
    const r = e.data
    if (r.progress) {
      task.update(r.progress)
      set({ progress: r.progress })
      return
    }
    finish()
    if (r.error) {
      task.finish('failed', r.error)
      fail(j.kind === 'search' ? 'query' : r.error)
      return
    }
    if (useProjectStore.getState().revision !== revision) {
      task.finish('failed', 'stale')
      return fail('stale')
    }
    try {
      done(r)
      task.finish('completed')
    } catch (e) {
      task.finish('failed', 'invalid')
      throw e
    }
  }
  worker.onerror = (e) => {
    e.preventDefault()
    task.finish('failed', 'worker')
    finish()
    fail('invalid')
  }
  worker.postMessage(j)
}
