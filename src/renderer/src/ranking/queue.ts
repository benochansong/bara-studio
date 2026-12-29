import type { Work } from './produce.worker'
import { active, type Project } from '../../../shared/project'
import { on, rankingSchema, type RankingProject as R } from '../../../shared/ranking/model'
import { sourceKey, voiceKey, speechRequest, schedule } from '../../../shared/ranking/planning'
import { audit } from '../../../shared/ranking/quality'
import { send, project } from '../tts/jobs'
import { publish, openDialog, useProjectStore, seek } from '../stores/editor'
import { ko, session, useEngine, request } from '../components/engine/state'
import { snapshotForRender } from '../../../shared/render'
import { options } from '../../../shared/engine'
type Result = { error?: string; draft?: R; project?: Project }
export type Control = { paused: boolean; cancel: boolean; skip: boolean; abort?: () => void }
function work(q: Work, ctl: Control) {
  return new Promise<Result>((resolve, reject) => {
    const w = new Worker(new URL('./produce.worker.ts', import.meta.url), { type: 'module' })
    const close = () => {
      w.terminate()
      ctl.abort = undefined
    }
    ctl.abort = () => {
      close()
      reject(Error('cancel'))
    }
    w.onmessage = ({ data }: MessageEvent<Result>) => {
      close()
      if (data.error) reject(Error(data.error))
      else resolve(data)
    }
    w.onerror = () => {
      close()
      reject(Error('worker'))
    }
    w.postMessage(q)
  })
}
export function checkpoint(p: Project, r: R) {
  if (project() !== p || p.id !== r.projectId || p.activeSequenceId !== r.sequenceId) throw Error('stale')
  const seq = active(p),
    draft = rankingSchema.parse(r)
  const next = {
    ...p,
    updatedAt: new Date().toISOString(),
    sequences: p.sequences.map((s) => (s === seq ? { ...s, ranking: draft } : s))
  }
  if (!publish(next, { type: 'ai', label: 'titleBatch', mergeKey: 'rank-' + r.id })) throw Error('save')
  return project()
}
export async function produce(q: Work, ctl: Control, progress: (r: R, n: number, stage: string) => void) {
  let p = q.p
  const r = (await work(q, ctl)).draft!
  if (r.status === 'Draft') return r
  let expected = project()
  if (expected !== p) throw Error('stale')
  r.status = 'Planning'
  const local = r.voice === 'Local' && on(r, 'Voice')
  const voices = local
    ? ((await send({ op: 'localVoices', ko: ko() }).catch(() => ({ voices: [] }))).voices ?? [])
    : []
  const v = voices.find(
    (x) => x.provider !== 'azure' && (r.speaker ? x.voice === r.speaker : x.locale.startsWith(r.language))
  )
  if (v) r.speaker = v.voice
  const cache = new Map(p.mediaAssets.map((a) => [a.id, a]))
  const offline = q.offline
  let added = false
  function save() {
    if (project() !== expected) throw Error('stale')
    if (added) {
      p = { ...p, mediaAssets: [...cache.values()] }
      added = false
    }
    r.sourceRevision = sourceKey(p)
    schedule(r, p.mediaAssets)
    const state = active(p)
    const next = {
      ...p,
      sequences: p.sequences.map((s) => (s === state ? { ...s, ranking: rankingSchema.parse(r) } : s))
    }
    if (!publish(next, { type: 'ai', label: 'titleBatch', mergeKey: 'rank-' + r.id })) throw Error('save')
    expected = p = project()
  }
  try {
    for (const [k, c] of r.chapters.entries()) {
      if (project() !== expected) throw Error('stale')
      const only = ['Script', 'Media', 'Graphics', 'Charts', 'Camera', 'Transition', 'Timing'].includes(
        q.scope
      )
      const focus = q.scope === 'Intro' || q.scope === 'Summary' ? 'section/' + q.scope : q.selected
      const skip =
        only ||
        (q.scope !== 'All' && focus && !(q.scope === 'Summary' ? c.id.startsWith(focus) : focus === c.id))
      r.checkpoint[c.id] = 'Planning'
      for (const s of c.scenes) {
        if (ctl.paused) {
          r.status = 'Paused'
          save()
          progress(structuredClone(r), k, 'Paused')
        }
        while (ctl.paused && !ctl.cancel) await new Promise((ok) => setTimeout(ok, 120))
        if (ctl.cancel) throw Error('cancel')
        r.status = 'Planning'
        if (
          !local ||
          !v ||
          ctl.skip ||
          skip ||
          c.locked ||
          s.locked ||
          !s.script ||
          (s.voice && !s.voiceKey) ||
          (s.voice && s.voiceKey === voiceKey(r, s) && cache.has(s.voice) && !offline.includes(s.voice))
        )
          continue
        progress(structuredClone(r), k, 'Voice')
        const res = await send({
          op: 'generate',
          projectId: p.id,
          input: speechRequest(r, s, v),
          preview: false,
          force: false,
          ko: ko()
        })
        if (!res.take || !res.assets) throw Error('voice')
        for (const a of res.assets) cache.set(a.id, a)
        s.voice = res.take.asset
        s.voiceKey = voiceKey(r, s)
        added = true
      }
      r.checkpoint[c.id] = 'Ready'
      if (added || k % 10 === 9) save()
      if (k % Math.max(1, Math.floor(r.chapters.length / 30)) === 0 || k === r.chapters.length - 1)
        progress(structuredClone(r), k + 1, 'Timing')
      await new Promise((ok) => setTimeout(ok, 0))
    }
    if (ctl.cancel) throw Error('cancel')
    if (added) save()
    r.status = 'Ready'
    r.warnings.push(
      ...audit(r, p, offline).filter((w) => on(r, 'Quality') || w.level === 'Error' || w.level === 'Review')
    )
    save()
    return r
  } catch (e) {
    r.status = ctl.cancel ? 'Cancelled' : 'Failed'
    for (const [id, status] of Object.entries(r.checkpoint))
      if (status === 'Planning') r.checkpoint[id] = r.status
    if (project() === expected) save()
    progress(structuredClone(r), 0, r.status)
    throw e
  }
}
export async function apply(q: Work, ctl: Control) {
  const r = { ...q.r, status: 'Approved' as const }
  if (audit(r, q.p, q.offline).some((i) => i.level === 'Error')) throw Error('approval')
  const out = (await work({ ...q, r, apply: true }, ctl)).project!
  if (project() !== q.p || ctl.cancel) throw Error('stale')
  if (
    !publish(
      out,
      { type: 'batch', label: 'titleBatch', count: r.chapters.length },
      { clipIds: [], trackIds: [], folderId: null, mediaId: null, anchor: null, clipId: null }
    )
  )
    throw Error('save')
  seek(0)
  return active(project()).ranking!
}
export async function exportLocal(r: R) {
  if (!useProjectStore.getState().path) throw Error('save')
  const input = snapshotForRender({
    project: project(),
    output: options.parse({ name: 'Ranking_' + Date.now(), collision: 'stop', fit: 'original' }),
    range: { start: 0, end: r.actual },
    thorough: true
  })
  const result = await request({
    op: 'export',
    input,
    projectFolder: true,
    session: session(),
    ko: ko(),
    start: true
  })
  if (!result.id) throw Error('export')
  useEngine.setState({ selected: result.id })
  openDialog('processingQueue')
}
