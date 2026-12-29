import { unavailable } from '../proxy/state'
import { describe } from '../history/labels'
import { create } from 'zustand'
import {
  active,
  contentLength,
  sequenceSettings,
  type Marker,
  type TimelineTrack,
  type Project,
  type TimelineClip
} from '../../../shared/project'
import {
  publish,
  endMerge,
  useTimelineStore as timeline,
  useSelectionStore as selected,
  useProjectStore as project,
  useWorkspaceStore,
  openDialog,
  viewDefaults,
  frameLimit,
  type DialogKind
} from '../stores/editor'
import { useLayoutStore, usePreferencesStore } from '../stores/preferences'
import { useLibrary } from '../features/media'
import { source, program } from '../preview/transport'
import { applyCommand, issue, type Command, type Placement } from './commands'
import { directory, expandSelection, selectIds, workZoom } from './viewport'
import type { Key } from '../i18n'

export const useTimelineDialog = create(() => ({
  error: 'badSequence' as Key,
  track: '',
  kind: 'video' as TimelineTrack['kind'],
  marker: null as Marker | null,
  assets: [] as string[],
  mode: 'bothAV' as Placement['mode'],
  start: null as number | null,
  append: false
}))
export const current = () => active(project.getState().project)
export function focusTimeline() {
  if (typeof document === 'undefined') return
  useLibrary.setState({ source: false })
  document.getElementById('timeline')?.focus({ preventScroll: true })
}
export function select(ids: string[], primary = ids.at(-1) ?? null, anchor = primary) {
  const seq = current(),
    { positions, items } = directory(seq)
  const wanted = new Set(ids.map((id) => items[positions.get(id) ?? -1]?.trackId))
  const trackIds = seq.tracks.filter((t) => wanted.has(t.id)).map((t) => t.id)
  selected.setState({ clipIds: ids, trackIds, clipId: primary, anchor })
}
export function clickClip(clip: TimelineClip, ctrl: boolean, shift: boolean) {
  const s = selected.getState()
  const ids = selectIds(current(), clip.id, s.clipIds, s.anchor, ctrl, shift, timeline.getState().linked)
  select(ids, ids.includes(clip.id) ? clip.id : ids.at(-1), shift && s.anchor ? s.anchor : clip.id)
}
export function switchState(previous: Project, next: Project, closed?: string) {
  const t = timeline.getState(),
    a = active(next),
    id = a.id
  const { clipId, clipIds, trackIds, anchor } = selected.getState()
  const { zoom, x, y, targetVideo, targetAudio, extraTargets, heights, collapsed } = t
  const views = {
    ...t.views,
    [previous.activeSequenceId]: {
      zoom,
      x,
      y,
      targetVideo,
      targetAudio,
      extraTargets,
      heights,
      collapsed,
      frame: program.get().frame,
      selection: { clipId, clipIds, trackIds, anchor }
    }
  }
  const tabs = [...new Set([...t.tabs, previous.activeSequenceId, id])].filter(
    (k) => k !== closed && next.sequences.some((s) => s.id === k)
  )
  for (const k in views) if (!next.sequences.some((s) => s.id === k)) delete views[k]
  const view = Object.hasOwn(views, id) ? views[id] : undefined
  timeline.setState({
    ...viewDefaults,
    targetVideo: a.tracks.filter((t) => t.kind === 'video').at(-1)?.id ?? '',
    targetAudio: a.tracks.find((t) => t.kind === 'audio')?.id ?? '',
    ...view,
    tabs,
    views
  })
  selected.setState(view?.selection ?? { clipId: null, clipIds: [], trackIds: [], anchor: null })
  source.pause()
  program.pause()
  program.set({
    count: frameLimit(next),
    rate: sequenceSettings(next).frameRate,
    frame: Math.min(frameLimit(next) - 1, view?.frame ?? 0),
    inFrame: null,
    outFrame: null,
    loop: 'off',
    work: null,
    started: false
  })
  useLibrary.setState({ source: false })
}
export function switchSequence(id: string, closed?: string) {
  const p = project.getState().project
  if (!p.sequences.some((s) => s.id === id)) return
  if (project.getState().restoring || project.getState().switching) return
  endMerge()
  const next = { ...p, activeSequenceId: id }
  switchState(p, next, closed)
  project.setState({ project: next })
  openDialog(null)
}
export function closeTab(id: string) {
  const p = project.getState().project,
    t = timeline.getState(),
    tabs = t.tabs.filter((v) => v !== id)
  if (id !== p.activeSequenceId) timeline.setState({ tabs })
  else if (tabs.length) switchSequence(tabs.at(-1)!, id)
  else {
    timeline.setState({ tabs: [] })
    program.pause()
    openDialog('manageSequences')
  }
}
export function problem(error: Key) {
  useTimelineDialog.setState({ error })
  openDialog('timelineIssue')
  return false
}
export function run(command: Command) {
  const state = project.getState(),
    p = state.project
  try {
    const { project: next, added, focus } = applyCommand(p, command)
    if (next === p) return true
    const ids = added.length ? added.map((a) => a.id) : focus
    const first = added[0]?.id ?? ids?.at(-1) ?? null
    const selectionAfter = ids
      ? {
          ...selected.getState(),
          clipIds: ids,
          clipId: first,
          anchor: first,
          trackIds: active(next)
            .tracks.filter((t) => t.clips.some((c) => ids.includes(c.id)))
            .map((t) => t.id)
        }
      : undefined
    if (!publish(next, describe(p, command), selectionAfter)) return false
    if (next.activeSequenceId !== p.activeSequenceId) switchState(p, next)
    if (command.type === 'work' || command.type === 'deleteTrack') program.set({ work: null })
    if (command.type === 'edit') {
      program.pause()
      const count = frameLimit(next)
      program.set({ work: null, count, frame: Math.min(count - 1, program.get().frame) })
      if (command.op.kind !== 'sync') select(focus ?? [])
      focusTimeline()
    }
    if (added.length) {
      useLayoutStore.setState({ preview: true, timeline: true })
      if (useWorkspaceStore.getState().space !== 'audio' || added.some((a) => a.type !== 'audio'))
        useWorkspaceStore.setState({ space: 'edit' })
      select(
        added.map((a) => a.id),
        added[0].id
      )
      program.set({ count: frameLimit(next), rate: sequenceSettings(next).frameRate })
      if (command.type !== 'placement') program.seek(added[0].startFrame)
      focusTimeline()
      if (command.type !== 'placement' && typeof document !== 'undefined')
        requestAnimationFrame(() =>
          document
            .querySelector('[data-clip="' + added[0].id + '"]')
            ?.scrollIntoView({ block: 'center', inline: 'nearest' })
        )
    }
    if (command.type === 'deleteTrack') {
      const track = active(p).tracks.find((t) => t.id === command.id)!
      const lost = new Set(track.clips.map((c) => c.id))
      select(selected.getState().clipIds.filter((id) => !lost.has(id)))
      timeline.setState((t) => ({ extraTargets: t.extraTargets.filter((id) => id !== track.id) }))
      if (timeline.getState().targetAudio === track.id) timeline.setState({ targetAudio: '' })
      if (timeline.getState().targetVideo === track.id) timeline.setState({ targetVideo: '' })
    }
    return true
  } catch (e) {
    return problem(issue(e))
  }
}
export function openTimeline(dialog: DialogKind, track = '', kind: TimelineTrack['kind'] = 'video') {
  useTimelineDialog.setState({ track, kind })
  openDialog(dialog)
}
export function patchTrack(
  id: string,
  patch: Partial<
    Pick<
      TimelineTrack,
      'visible' | 'locked' | 'muted' | 'solo' | 'volume' | 'pan' | 'name' | 'color' | 'enabled' | 'syncLock'
    >
  >
) {
  return run({ type: 'track', id, patch })
}
export function markDialog(marker?: Marker) {
  useTimelineDialog.setState({ marker: marker ?? null })
  openDialog('editMarker')
}
export function goMarker(direction: number) {
  const frame = program.get().frame,
    markers = [...current().markers].sort((a, b) => (a.frame - b.frame) * direction)
  const next = markers.find((m) => (m.frame - frame) * direction > 0) ?? markers[0]
  if (next) {
    focusTimeline()
    program.seek(next.frame)
  }
}
export function work(key: 'workStart' | 'workEnd' | 'clearWork' | 'playWork' | 'loopWork' | 'fitWork') {
  const s = current(),
    n = contentLength(s),
    area = s.workArea,
    f = program.get().frame
  if (key === 'clearWork') return run({ type: 'work' })
  if (!n) return problem('invalidRange')
  if (key === 'workStart' || key === 'workEnd')
    return run({
      type: 'work',
      area: {
        enabled: true,
        startFrame: key === 'workStart' ? f : (area?.startFrame ?? 0),
        endFrameExclusive: key === 'workEnd' ? f + 1 : (area?.endFrameExclusive ?? n)
      }
    })
  if (!area) return problem('invalidRange')
  if (key === 'fitWork') {
    timeline.setState({ zoom: workZoom(s) })
    program.seek(area.startFrame)
    return
  }
  focusTimeline()
  program.set({ work: { ...area, repeat: key === 'loopWork' }, loop: 'off', frame: area.startFrame })
  program.play()
}
export function linkSelection(action: 'linkClips' | 'unlinkClips' | 'selectLinked' | 'toggleLink') {
  const ids = selected.getState().clipIds
  if (!ids.length) return problem('missingSource')
  if (action === 'selectLinked') return select(expandSelection(current(), ids, true))
  const linked = current().tracks.some((t) => t.clips.some((c) => ids.includes(c.id) && c.linkedGroupId))
  if (run({ type: 'link', ids, link: action === 'linkClips' || (action === 'toggleLink' && !linked) }))
    focusTimeline()
}
export function addMedia(ids: string[], action: Key = 'addTimeline') {
  const a = project.getState().project.mediaAssets.find((a) => a.id === ids[0])
  const mode =
    action === 'videoOnly' ||
    (ids.length === 1 && a?.type === 'video' && a.metadata.hasAudio === false && action !== 'audioOnly')
      ? 'videoOnly'
      : action === 'audioOnly'
        ? 'audioOnly'
        : 'bothAV'
  useTimelineDialog.setState({ assets: ids, mode, start: null, append: action === 'appendSeq' })
  if (action === 'addTimeline') openDialog('addTimeline')
  else placeMedia()
}
export function placeMedia() {
  const { assets, mode, append } = useTimelineDialog.getState(),
    p = project.getState(),
    t = timeline.getState()
  const input: Placement = {
    payload: { kind: 'bara-media', projectId: p.project.id, assetIds: assets },
    mode,
    start: append
      ? contentLength(active(p.project))
      : (useTimelineDialog.getState().start ?? program.get().frame),
    seconds: usePreferencesStore.getState().stillSeconds,
    video: t.targetVideo,
    audio: t.targetAudio,
    selection: source.selection(),
    offline: unavailable(p.offline)
  }
  if (run({ type: 'place', input })) {
    openDialog(null)
    requestAnimationFrame(focusTimeline)
  }
}
