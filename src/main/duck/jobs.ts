/// <reference types="electron-vite/node" />
import { createHash } from 'node:crypto'
import type { Job } from './worker'
import { plan, type AudioAutomationPlan } from '../../shared/duck/model'
export class AnalysisQueue {
  private cache = new Map<string, { bytes: number; data: AudioAutomationPlan }>()
  private active = 0
  clear() {
    this.cache.clear()
  }
  async run(job: Job, signal: AbortSignal, progress: (v: number) => void) {
    const { q, channels } = job
    const seed = { ...q.seed, planId: undefined }
    const key = createHash('sha256')
      .update(
        JSON.stringify([
          seed,
          q.board,
          q.extra,
          q.range,
          q.convert,
          q.settings,
          channels.map((a) => [a.clip, a.source])
        ])
      )
      .digest('hex')
    const prev = this.cache.get(key)
    if (prev) {
      progress(100)
      return { ...prev.data, planId: q.seed.planId }
    }
    if (this.active >= 2) throw Error('busy')
    this.active++
    try {
      const create = (await import('./worker?nodeWorker')).default
      signal.throwIfAborted()
      const data = await new Promise<AudioAutomationPlan>((resolve, reject) => {
        const worker = create({ workerData: job })
        const cancel = () => {
          worker.postMessage('cancel')
        }
        signal.addEventListener('abort', cancel, { once: true })
        worker.on('message', (m: { progress?: number; result?: unknown; error?: string }) => {
          if (m.progress !== undefined) progress(m.progress)
          else if (m.error) reject(Error(m.error))
          else {
            const valid = plan.safeParse(m.result)
            if (valid.success) resolve(valid.data)
            else reject(Error('invalid'))
          }
        })
        worker.once('error', reject)
        worker.once('exit', () => {
          signal.removeEventListener('abort', cancel)
          reject(Error('analysis'))
        })
      })
      signal.throwIfAborted()
      const bytes = Buffer.byteLength(JSON.stringify(data)),
        max = 24 * 1024 * 1024
      if (bytes <= max) {
        while (
          this.cache.size >= 4 ||
          [...this.cache.values()].reduce((sum, v) => sum + v.bytes, bytes) > max
        )
          this.cache.delete(this.cache.keys().next().value!)
        this.cache.set(key, { data, bytes })
      }
      return data
    } finally {
      this.active--
    }
  }
}
