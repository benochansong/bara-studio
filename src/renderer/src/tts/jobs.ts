import { begin } from '../audio/work'
import { create } from 'zustand'
import { active, type MediaAsset, type Project } from '../../../shared/project'
import { type Query, type Reply } from '../../../shared/tts/ipc'
import { type Draft, type Segment, current } from '../../../shared/tts/model'
import { request } from '../../../shared/tts/script'
import { publish, useProjectStore } from '../stores/editor'
import { program } from '../preview/transport'
export const project = () => useProjectStore.getState().project
export const send = async (q: Query): Promise<Reply> => {
  const r = await window.studio?.tts(q)
  if (!r || r.error) throw Error(r?.error ?? 'engine')
  return r
}
export function write(p: Project, draft: Draft, assets: MediaAsset[] = [], mergeKey?: string) {
  const now = project(),
    s = active(now)
  if (now.id !== p.id || s.id !== active(p).id || s.narration !== active(p).narration) throw Error('stale')
  const next = {
    ...now,
    updatedAt: new Date().toISOString(),
    sequences: now.sequences.map((x) => (x === s ? { ...s, narration: draft } : x)),
    mediaAssets: assets.length ? [...now.mediaAssets, ...assets] : now.mediaAssets
  }
  if (!publish(next, { type: 'edit', label: 'audio', mergeKey })) throw Error('save')
  return project()
}
type State = {
  id: string
  busy: boolean
  paused: boolean
  cancel: boolean
  failed: number
  done: number
  total: number
  index: number
  elapsed: number
  cached: number
  error: string
}
const initial: State = {
  id: '',
  busy: false,
  paused: false,
  cancel: false,
  failed: 0,
  done: 0,
  total: 0,
  index: 0,
  elapsed: 0,
  cached: 0,
  error: ''
}
export const useJob = create(() => initial)
export const clear = () => useJob.setState(initial)
export const cancel = () => {
  useJob.setState({ cancel: true, paused: false })
  void send({ op: 'cancel' }).catch(() => {})
}
export async function generateNarrationAssets(
  p: Project,
  d: Draft,
  rows: Segment[],
  force: boolean,
  ko: boolean
) {
  if (useJob.getState().busy) return
  program.pause()
  const start = performance.now(),
    id = crypto.randomUUID(),
    state = useJob.getState
  let base = p,
    cur = d
  const task = begin('tts', cancel, (paused) => useJob.setState({ paused }))
  const off = useJob.subscribe((s) =>
    task.update(
      (100 * s.done) / Math.max(1, s.total),
      s.done + '/' + s.total + (s.index ? ' · #' + s.index : ''),
      s.paused ? 'paused' : 'running'
    )
  )
  useJob.setState({ ...initial, id, busy: true, total: rows.length })
  try {
    for (const row of rows) {
      while (state().paused && !state().cancel) await new Promise((ok) => setTimeout(ok, 150))
      if (state().cancel) break
      const i = cur.segments.findIndex((s) => s.id === row.id),
        s = cur.segments[i]
      if (!s || s.locked || current(s)?.locked) continue
      useJob.setState({ index: i + 1 })
      const q = request(cur, s)
      let assets: MediaAsset[] = [],
        next: Segment
      try {
        const r = await send({ op: 'generate', projectId: project().id, preview: false, force, input: q, ko })
        if (state().cancel) break
        if (!r.take) throw Error('missing')
        next = {
          ...s,
          takes: [...s.takes, { ...r.take, reading: s.reading }],
          active: r.take.id,
          reviewed: false,
          failed: false
        }
        assets = r.assets!
        if (r.take.cache) useJob.setState({ cached: state().cached + 1 })
      } catch (e) {
        if (state().cancel) break
        next = { ...s, failed: true }
        useJob.setState({ failed: state().failed + 1, error: e instanceof Error ? e.message : 'generate' })
      }
      cur = { ...cur, segments: cur.segments.with(i, next) }
      base = write(base, cur, assets, 'speech-' + id)
      useJob.setState({ done: state().done + 1, elapsed: performance.now() - start })
      if (next.failed && q.settings.provider === 'azure') break
    }
    task.finish(state().cancel ? 'cancelled' : state().failed ? 'failed' : 'completed', state().error)
  } catch (error) {
    task.finish('failed', error instanceof Error ? error.message : 'generate')
    throw error
  } finally {
    off()
    useJob.setState({ busy: false, paused: false })
  }
}
