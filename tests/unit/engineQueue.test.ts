import { expect, it } from 'vitest'
import { Queue } from '../../src/main/engine/queue'
import { Fault } from '../../src/main/engine/runner'
import { done, prefs, defaultsFor, type Operation, type Add } from '../../src/shared/engine'
const tick = () => new Promise((r) => setTimeout(r, 0))
const req = (kind: Operation = 'conversion', start = true): Add => ({
  op: 'add',
  kind,
  asset: 'source',
  project: 'film',
  session: 'studio',
  start,
  settings: defaultsFor(kind),
  ko: false
})
function testQueue(total = 4) {
  const release = new Map<string, () => void>()
  const q = new Queue(
    prefs.parse({ total }),
    async (j, s, u) => {
      u({ status: 'running' })
      await new Promise<void>((res, rej) => {
        release.set(j.id, res)
        s.addEventListener('abort', () => rej(new Fault('cancelled')))
      })
      u({ status: 'validating' })
    },
    () => {}
  )
  return { q, release }
}
it.each([
  ['conversion', 1],
  ['audio', 2],
  ['probe', 3],
  ['filmstrip', 2],
  ['proxy', 1]
] as const)('limit %s', async (kind, limit) => {
  const { q } = testQueue()
  for (let i = 0; i < 7; i++) q.enqueue(req(kind), 'A', 'rev')
  expect(q.running.size).toBe(limit)
  await q.shutdown()
  expect(q.jobs.every((j) => j.status === 'cancelled')).toBe(true)
  expect(q.running.size).toBe(0)
})
it('pause, priority, pending, cancellation, retry within a global limit', async () => {
  const { q, release } = testQueue(1)
  const first = q.enqueue(req(), '1', 'rev')
  q.paused = true
  const second = q.enqueue(req('audio', false), '2', 'rev')
  const third = q.enqueue(req('probe'), '3', 'rev')
  release.get(first.id)!()
  await tick()
  expect(first.percent).toBe(100)
  expect(second.status).toBe('pending')
  expect(third.status).toBe('queued')
  q.move(second.id)
  q.resume()
  expect(second.status).toBe('running')
  q.cancel(second)
  expect(second.status).toBe('cancelling')
  await tick()
  expect(third.status).toBe('running')
  q.retry(second.id)
  expect(second.retries).toBe(1)
  release.get(third.id)!()
  await tick()
  expect(second.status).toBe('running')
  await q.shutdown()
  expect(q.jobs.every((j) => done(j.status))).toBe(true)
})
it('failed validation never completes', async () => {
  const q = new Queue(
    prefs.parse({}),
    async (j, _s, u) => {
      u({ percent: 99, status: 'validating' })
      if (!j.retries) throw new Fault('validation')
    },
    () => {}
  )
  const job = q.enqueue(req(), '1', 'rev')
  await tick()
  expect(job.status).toBe('failed')
  expect(job.percent).toBe(99)
  q.retry(job.id)
  await tick()
  expect(job.percent).toBe(100)
  expect(job.status).toBe('completed')
})
