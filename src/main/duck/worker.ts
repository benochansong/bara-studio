import { parentPort, workerData } from 'node:worker_threads'
import { BufferPool, type Channel } from '../audio/mix'
import { analyze } from './analyze'
import type { Request } from '../../shared/audio/ipc'
export type Job = { q: Extract<Request, { op: 'duck' }>; channels: Channel[]; ff: string }
const port = parentPort
if (port) {
  const { q, channels, ff } = workerData as Job
  const control = new AbortController()
  port.on('message', () => control.abort())
  const req = {
    ff,
    hz: q.settings.sampleRate,
    clock: q.settings,
    pool: new BufferPool(),
    signal: control.signal
  }
  let last = -1
  analyze(
    req,
    channels,
    q.board,
    q.seed,
    q.extra,
    (v) => {
      const progress = Math.min(100, Math.floor(v * 100))
      if (progress > last) {
        last = progress
        port.postMessage({ progress })
      }
    },
    q.convert,
    q.range
  )
    .then(
      (result) => port.postMessage({ result }),
      (error) => port.postMessage({ error: error instanceof Error ? error.message : 'analysis' })
    )
    .finally(() => port.close())
}
