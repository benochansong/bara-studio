import { unavailable } from '../proxy/state'
import { create } from 'zustand'
import { active, contentLength, type Project, type TimelineClip as Clip } from '../../../shared/project'
import {
  useTimelineStore as timeline,
  useSelectionStore as selected,
  useProjectStore as project,
  openDialog,
  useWorkspaceStore
} from '../stores/editor'
import { useLayoutStore, usePreferencesStore } from '../stores/preferences'
import { selectAssets, media, useLibrary } from '../features/media'
import { program } from '../preview/transport'
import { fps } from '../features/time'
import { current, problem, run, focusTimeline, select } from './actions'
import { issue } from './commands'
import { planEdit, type Edit, type EditPlan } from './editing'
import { indexFor, createPlacementPlan } from './placement'
import { edgeFrame, type Point, type TrimKind } from './trim'
import { gaps, type Span } from './ripple'
import { endOf } from './ranges'
import { expandSelection } from './viewport'
import type { Key } from '../i18n'

export const useEdit = create(() => ({
  points: [] as Point[],
  pointTool: 'trim' as TrimKind,
  gap: null as { track?: string; range: Span } | null,
  wide: false,
  menu: null as {
    x: number
    y: number
    clip?: Clip
    edge?: Point['edge']
    track: string
    frame: number
  } | null,
  review: null as { p: Project; op: Edit; draft: EditPlan } | null,
  razor: null as { clip: Clip; frame: number } | null
}))
export const clearEdit = () => useEdit.setState({ points: [], gap: null, menu: null, razor: null })
project.subscribe((a, b) => {
  if (active(a.project) !== active(b.project)) clearEdit()
})
useWorkspaceStore.subscribe((s) => {
  if (s.dialog !== 'editReview' && useEdit.getState().review) useEdit.setState({ review: null })
})
timeline.subscribe((a, b) => {
  if (a.tool !== b.tool) clearEdit()
})
export function edit(op: Edit, confirmed = false) {
  const { project: p, offline: missing } = project.getState()
  const offline = unavailable(missing)
  program.pause()
  try {
    const draft = planEdit(p, op, offline)
    if (!draft.changed) {
      openDialog(null)
      return false
    }
    if (!confirmed && draft.warnings.length) {
      useEdit.setState({ review: { p, op, draft } })
      openDialog('editReview')
      return false
    }
    openDialog(null)
    return run({ type: 'edit', sequenceId: active(p).id, op, offline, confirmed })
  } catch (e) {
    return problem(issue(e))
  }
}
export function acceptEdit() {
  const review = useEdit.getState().review
  if (!review || review.p !== project.getState().project) return problem('invalidDrop')
  return edit(review.op, true)
}
export function pickPoint(point: Point, add: boolean, pointTool: TrimKind) {
  const prev = useEdit.getState().points,
    already = prev.some((x) => x.id === point.id && x.edge === point.edge)
  const points = add
    ? already
      ? prev.filter((x) => x.id !== point.id || x.edge !== point.edge)
      : [...prev, point]
    : [point]
  select([])
  useEdit.setState({ points, pointTool, gap: null })
  focusTimeline()
}
export function pickGap(track: string, frame: number) {
  const { wide } = useEdit.getState(),
    id = wide ? undefined : track
  const range = gaps(current(), id).find(([a, b]) => a <= frame && frame < b)
  select([])
  selected.setState({ trackIds: [track] })
  useEdit.setState({ gap: range ? { track: id, range } : null, points: [] })
  focusTimeline()
}
function targets() {
  const s = timeline.getState()
  return [...new Set([s.targetVideo, s.targetAudio, ...s.extraTargets].filter(Boolean))]
}
export function chosen() {
  const { clipId } = selected.getState()
  return clipId ? indexFor(current()).clips.get(clipId) : undefined
}
function atHead() {
  const frame = program.get().frame
  const a = chosen()
  if (a) return a
  for (const id of targets()) {
    const c = indexFor(current())
      .lanes.get(id)
      ?.between(frame, frame + 1)[0]
    if (c) return c
  }
}
export function nudge(delta: number) {
  const { points, pointTool } = useEdit.getState()
  if (!points.length) return false
  if (edit({ kind: pointTool, points, delta, linked: timeline.getState().linked })) {
    select([])
    useEdit.setState({ points, pointTool })
  }
  return true
}
function reviewPlay(key: Key) {
  if (program.get().error) return problem('missingSource')
  const s = program.get(),
    point = useEdit.getState().points[0],
    c = chosen()
  const at = point
    ? edgeFrame(indexFor(current()).clips.get(point.id)!, point.edge)
    : c
      ? Math.abs(s.frame - c.startFrame) < Math.abs(s.frame - endOf(c))
        ? c.startFrame
        : endOf(c)
      : s.frame
  const prefs = usePreferencesStore.getState()
  const a = Math.max(0, at - (key === 'previewAfter' ? 0 : Math.round(fps(s.rate) * prefs.preRoll)))
  const b = Math.min(s.count, at + (key === 'previewBefore' ? 0 : Math.round(fps(s.rate) * prefs.postRoll)))
  if (a >= b) return problem('invalidRange')
  focusTimeline()
  program.pause()
  const id = current().id
  program.set({
    loop: 'off',
    work: { startFrame: a, endFrameExclusive: b, repeat: key === 'aroundLoop' },
    frame: a
  })
  const off = program.use.subscribe((next, old) => {
    if (next.playing || !old.playing) return
    off()
    if (current().id === id && !next.error) {
      program.seek(s.frame)
      program.set({ work: s.work, loop: s.loop, speed: s.speed })
    }
  })
  program.play(false, 1)
}
export const editKeys = [
  'splitHead',
  'splitAll',
  'removeClips',
  'rippleDelete',
  'rippleStart',
  'rippleEnd',
  'trimStart',
  'trimEnd',
  'extendNext',
  'extendPrevious',
  'extendPoint',
  'prevEdit',
  'nextEdit',
  'toggleEnabled',
  'clipDuration',
  'clipProperties',
  'hold',
  'removeHold',
  'lift',
  'extract',
  'around',
  'aroundLoop',
  'previewBefore',
  'previewAfter',
  'closeGap',
  'closeAllGaps',
  'nextGap',
  'prevGap',
  'syncAll',
  'syncNone',
  'syncSelected',
  'duplicate',
  'revealLibrary',
  'reveal'
] as const
export function execute(key: Key) {
  const seq = current(),
    { clipIds: ids, trackIds } = selected.getState(),
    { frame, inFrame, outFrame } = program.get()
  const { linked, targetVideo } = timeline.getState(),
    { gap, wide, points } = useEdit.getState()
  const index = indexFor(seq)
  if (['around', 'aroundLoop', 'previewBefore', 'previewAfter'].includes(key)) return reviewPlay(key)
  if (key === 'syncAll' || key === 'syncNone' || key === 'syncSelected') {
    const scope = key === 'syncSelected' ? trackIds : seq.tracks.map((t) => t.id)
    return edit({
      kind: 'sync',
      tracks: scope,
      enabled:
        key === 'syncAll' ||
        (key === 'syncSelected' && seq.tracks.some((t) => scope.includes(t.id) && t.syncLock === false))
    })
  }
  if (key === 'lift' || key === 'extract') {
    if (inFrame === null || outFrame === null) return problem('invalidRange')
    return edit({ kind: key, tracks: targets(), range: [inFrame, outFrame] })
  }
  if (key === 'splitAll' || key === 'splitHead') {
    const chosen =
      key === 'splitHead' && ids.length
        ? ids
        : seq.tracks
            .filter((t) => targets().includes(t.id) && (key !== 'splitAll' || !t.locked))
            .flatMap((t) =>
              index.lanes
                .get(t.id)!
                .between(frame, frame + 1)
                .map((c) => c.id)
            )
    return edit({ kind: 'split', ids: chosen, frame, linked })
  }
  if (key === 'prevEdit' || key === 'nextEdit') {
    const list = Array.from(index.clips.values())
      .flatMap((c) => [c.startFrame, endOf(c)])
      .sort((a, b) => a - b)
    const x = key === 'nextEdit' ? list.find((v) => v > frame) : list.reverse().find((v) => v < frame)
    if (x !== undefined) {
      focusTimeline()
      program.seek(x)
    }
    return
  }
  if (key === 'nextGap' || key === 'prevGap' || key === 'closeGap' || key === 'closeAllGaps') {
    const track = wide ? undefined : (gap?.track ?? trackIds[0] ?? targetVideo)
    if (key === 'closeGap' || key === 'closeAllGaps')
      return edit({
        kind: 'closeGap',
        track,
        frame: key === 'closeGap' ? (gap?.range[0] ?? frame) : undefined
      })
    const found = gaps(seq, track),
      pos = gap?.range[0] ?? frame
    const range =
      key === 'nextGap'
        ? (found.find(([a]) => a > pos) ?? found[0])
        : (found.reverse().find(([a]) => a < pos) ?? found[0])
    if (!range) return problem('noGap')
    useEdit.setState({ gap: { track, range }, points: [] })
    program.seek(range[0])
    focusTimeline()
    return
  }
  if (key === 'extendPoint') {
    const q = points[0]
    if (!q) return problem('missingSource')
    return nudge(frame - edgeFrame(index.clips.get(q.id)!, q.edge))
  }
  if (['rippleStart', 'rippleEnd', 'trimStart', 'trimEnd', 'extendPrevious', 'extendNext'].includes(key)) {
    const start = ['rippleStart', 'trimStart', 'extendNext'].includes(key),
      edge = start ? 'start' : 'end'
    const list = targets().flatMap((id) => index.lanes.get(id)?.items ?? [])
    const c =
      key === 'extendPrevious'
        ? list.filter((v) => endOf(v) <= frame).sort((a, b) => endOf(b) - endOf(a))[0]
        : key === 'extendNext'
          ? list.filter((v) => v.startFrame >= frame).sort((a, b) => a.startFrame - b.startFrame)[0]
          : atHead()
    if (!c || (key.startsWith('ripple') && (frame < c.startFrame || frame >= endOf(c))))
      return problem('invalidRange')
    return edit({
      kind: key.startsWith('ripple') ? 'ripple' : 'trim',
      points: [{ id: c.id, edge }],
      delta: frame - edgeFrame(c, edge),
      linked
    })
  }
  const c = chosen() ?? (key === 'hold' ? atHead() : undefined)
  if (!c) return problem('missingSource')
  if (key === 'removeClips' || key === 'rippleDelete')
    return edit({ kind: 'remove', ids, ripple: key === 'rippleDelete', linked })
  if (key === 'hold' || key === 'clipDuration' || key === 'clipProperties') {
    program.pause()
    select(ids.includes(c.id) ? ids : [c.id], c.id)
    openDialog(key === 'clipDuration' && c.remap ? 'timeRemap' : key)
    return
  }
  if (key === 'removeHold') return edit({ kind: 'removeHold', id: c.id })
  if (key === 'toggleEnabled')
    return run({ type: 'enabled', ids: expandSelection(seq, ids, linked), enabled: !c.enabled })
  if (key === 'duplicate') {
    const copy = expandSelection(seq, ids, linked),
      first = Math.min(...copy.map((id) => index.clips.get(id)!.startFrame))
    const p = project.getState()
    const plan = createPlacementPlan(p.project, {
      mode: 'normalMode',
      offline: unavailable(p.offline),
      move: {
        ids: copy,
        anchor: c.id,
        target: c.trackId,
        start: contentLength(seq) + c.startFrame - first,
        copy: true,
        linked
      }
    })
    return run({ type: 'placement', plan })
  }
  if (c.assetId && key === 'reveal') return void media({ op: 'reveal', id: c.assetId })
  if (c.assetId && key === 'revealLibrary') {
    useLayoutStore.setState({ left: true })
    selected.setState({ folderId: null })
    selectAssets([c.assetId])
    useLibrary.setState({ revealId: c.assetId })
  }
}
