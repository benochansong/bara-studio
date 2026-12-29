import { updateParents } from '../large/sequences'
import { equal } from '../history/content'
import { followAudio } from '../../../shared/subtitles/edit'
import { startHistory, dirty as isDirty, barrier, type Description, type Selection } from '../history/model'
import { record } from '../history/core'
import type { Issue } from '../../../shared/files'
import { create } from 'zustand'
import {
  active,
  contentLength,
  newProject,
  projectSchema,
  type Project,
  sequenceSettings
} from '../../../shared/project'
import type { WindowCommand } from '../../../shared/bridge'
import { usePreferencesStore, type Space } from './preferences'
import { program, source } from '../preview/transport'
import { frameCache } from '../preview/render'
import { clamp, fps } from '../features/time'

export const tools = [
  'selection',
  'razor',
  'ripple',
  'roll',
  'slip',
  'slide',
  'hand',
  'textTool',
  'zoomTool'
] as const
export type Tool = (typeof tools)[number]
export type DialogKind =
  | 'bxPanel'
  | 'mediaEngine'
  | 'mediaConverter'
  | 'processingQueue'
  | 'streamInfo'
  | 'historyCreate'
  | 'historyRename'
  | 'historyDelete'
  | 'historyRestore'
  | 'historyClear'
  | 'historyInfo'
  | 'historySettings'
  | 'workArea'
  | 'newSequence'
  | 'sequenceSettings'
  | 'manageSequences'
  | 'trackSettings'
  | 'addTracks'
  | 'timelineSettings'
  | 'addTimeline'
  | 'markers'
  | 'editMarker'
  | 'timeRemap'
  | 'clipDuration'
  | 'hold'
  | 'editReview'
  | 'clipProperties'
  | 'placementReview'
  | 'timelineIssue'
  | 'snapshot'
  | 'monitorSettings'
  | 'properties'
  | 'importOptions'
  | 'report'
  | 'mixed'
  | 'newProject'
  | 'projectPerformance'
  | 'recovery54'
  | 'versions54'
  | 'previous54'
  | 'preferences'
  | 'shortcuts'
  | 'about'
  | 'projectSettings'
  | 'backups'
  | 'missingMedia'
  | 'choose'
  | 'discard'
  | 'error'
  | 'docs'
  | 'quick60'
  | 'trouble60'
  | 'licenses60'
  | 'qaDashboard'
export const useWorkspaceStore = create(() => ({
  space: usePreferencesStore.getState().startup as Space,
  dialog: null as DialogKind | null,
  fullscreenPreview: false,
  error: 'error' as Issue | 'historyError' | 'historyMax' | 'historyLimit' | 'historyBusy',
  detail: ''
}))
export function openDialog(dialog: DialogKind | null) {
  useWorkspaceStore.setState({ dialog })
}
export function showError(error: ReturnType<typeof useWorkspaceStore.getState>['error'], detail = '') {
  useWorkspaceStore.setState({ dialog: 'error', error, detail })
}
export async function native(action: WindowCommand) {
  try {
    if (!window.studio || !(await window.studio.command(action))) throw Error('Window unavailable')
    if (action === 'previewOn' || action === 'previewOff')
      useWorkspaceStore.setState({ fullscreenPreview: action === 'previewOn' })
  } catch {
    showError('ipcError')
  }
}
const initial = newProject()
initial.settings.frameRate.num = usePreferencesStore.getState().frameRate
export const useProjectStore = create(() => ({
  project: initial,
  history: startHistory(initial),
  restoring: false,
  switching: false,
  dirty: false,
  path: '',
  revision: 0,
  status: '' as '' | 'saving' | 'saved' | 'saveFailed',
  offline: [] as string[]
}))
export const useSelectionStore = create(() => ({
  clipId: null as string | null,
  clipIds: [] as string[],
  trackIds: [] as string[],
  anchor: null as string | null,
  mediaId: null as string | null,
  folderId: null as string | null
}))
export const viewDefaults = {
  zoom: 100,
  x: 0,
  y: 0,
  targetVideo: 'V1',
  targetAudio: 'A1',
  extraTargets: [] as string[],
  heights: {} as Record<string, number>,
  collapsed: [] as string[]
}
export type SequenceView = typeof viewDefaults & {
  frame: number
  selection: { clipIds: string[]; trackIds: string[]; clipId: string | null; anchor: string | null }
}
const timelineDefaults = {
  ...viewDefaults,
  tabs: [initial.activeSequenceId] as string[],
  views: {} as Record<string, SequenceView>,
  header: 216,
  linked: true,
  mode: 'normalMode' as import('../timeline/placement').Mode,
  stacked: false,
  syncInsert: false,
  order: 'viewOrder' as 'viewOrder' | 'selectionOrder' | 'nameOrder' | 'importOrder',
  zoom: 100,
  tool: 'selection' as Tool,
  snap: true
}
export const useTimelineStore = create(() => ({ ...timelineDefaults }))
export const zoomBy = (step: number) =>
  useTimelineStore.setState((s) => ({
    zoom: clamp(
      s.zoom + (s.zoom >= 200 && step > 0 ? s.zoom * 0.5 : s.zoom > 200 && step < 0 ? -s.zoom / 3 : step),
      10,
      2000000
    )
  }))
export { usePlaybackStore } from '../preview/transport'
export function frameLimit(p: Project) {
  return contentLength(active(p)) || Math.round(60 * fps(sequenceSettings(p).frameRate))
}
export function stop() {
  program.stop()
  source.pause()
}
export function seek(frame: number) {
  const project = useProjectStore.getState().project
  if (!program.get().count)
    program.set({ count: frameLimit(project), rate: sequenceSettings(project).frameRate })
  program.seek(frame)
}
export function commitProject(raw: unknown, path = '', offline: string[] = [], dirty = false) {
  const checked = projectSchema.safeParse(raw)
  if (!checked.success) return showError('invalid')
  endGesture(true)
  source.reset()
  program.reset()
  frameCache.clear()
  const seq = active(checked.data)
  useTimelineStore.setState({
    ...timelineDefaults,
    tabs: [seq.id],
    targetVideo: seq.tracks.filter((t) => t.kind === 'video').at(-1)?.id ?? '',
    targetAudio: seq.tracks.find((t) => t.kind === 'audio')?.id ?? ''
  })
  useSelectionStore.setState({
    clipId: null,
    clipIds: [],
    trackIds: [],
    anchor: null,
    mediaId: null,
    folderId: null
  })
  useProjectStore.setState({
    project: checked.data,
    history: startHistory(checked.data, dirty),
    restoring: false,
    switching: false,
    path,
    offline,
    dirty,
    revision: 0,
    status: ''
  })
  useWorkspaceStore.setState({ space: 'edit', dialog: offline.length ? 'missingMedia' : null })
}
export function historyError(e: unknown) {
  const reason = e instanceof Error ? e.message : ''
  showError(
    reason === 'historyLimit' || reason === 'historyMax' || reason === 'historyBusy' ? reason : 'historyError'
  )
  return false
}
export const limits = () => usePreferencesStore.getState().history
export function endMerge() {
  const { history } = useProjectStore.getState()
  if (history.mergeKey) useProjectStore.setState({ history: barrier(history) })
}
useSelectionStore.subscribe((s, b) => {
  if (
    s.clipId !== b.clipId ||
    s.mediaId !== b.mediaId ||
    s.clipIds !== b.clipIds ||
    s.trackIds !== b.trackIds
  )
    endMerge()
})
type Gesture = {
  project: Project
  op?: Description
  controller: AbortController
  input: HTMLElement | SVGElement
  pointer: number
}
let gesture: Gesture | undefined
export const adjusting = () => !!gesture
export function beginGesture(input: HTMLElement | SVGElement, pointer: number) {
  endGesture()
  endMerge()
  const controller = new AbortController()
  gesture = { project: useProjectStore.getState().project, controller, input, pointer }
  const opts = { signal: controller.signal, capture: true }
  window.addEventListener('pointerup', () => endGesture(), opts)
  window.addEventListener('pointercancel', () => endGesture(true), opts)
  // Capture would also cancel edits when focus leaves the previous input.
  window.addEventListener('blur', () => endGesture(true), { signal: controller.signal })
}
export function endGesture(cancel = false) {
  const g = gesture
  if (!g) return false
  gesture = undefined
  g.controller.abort()
  if (g.input.hasPointerCapture(g.pointer)) g.input.releasePointerCapture(g.pointer)
  const p = useProjectStore.getState().project
  if (g.op) {
    if (cancel) useProjectStore.setState({ project: g.project })
    else if (!publish(p, { ...g.op, mergeKey: undefined }, undefined, g.project))
      useProjectStore.setState({ project: g.project })
  }
  if (cancel) g.input.blur()
  return true
}
export function publish(next: Project, op: Description, selectionAfter?: Selection, base?: Project) {
  const state = useProjectStore.getState()
  if (state.restoring || state.switching) return historyError(Error('historyBusy'))
  if (gesture && op.mergeKey) {
    gesture.op = op
    useProjectStore.setState({ project: next })
    return true
  }
  if (gesture) return false
  try {
    const before = active(base ?? state.project)
    const after = next.sequences.find((s) => s.id === before.id)
    if (after && before !== after) {
      for (const track of before.tracks) {
        if (track.kind !== 'audio') continue
        const target = after.tracks.find((t) => t.id === track.id)
        if (target === track) continue
        for (const clip of track.clips) {
          if (clip.type !== 'audio' || !clip.audio.edit?.locked) continue
          const updated = target?.clips.find((c) => c.id === clip.id)
          if (op.label === 'audio' && updated?.type === 'audio' && updated.audio.edit?.locked === false)
            continue
          if (!equal(clip, updated)) return showError('historyError', '🔒 ' + clip.name)
        }
      }
    }
    next = updateParents(base ?? state.project, followAudio(base ?? state.project, next))
    const selection = useSelectionStore.getState()
    const history = record(
      state.history,
      base ?? state.project,
      next,
      op,
      limits(),
      selection,
      selectionAfter ?? selection
    )
    if (history === state.history) return true
    const dirty = isDirty(history)
    useProjectStore.setState({
      history,
      project: next,
      dirty,
      revision: state.revision + 1,
      status: state.status === 'saving' ? 'saving' : dirty || !state.path ? '' : 'saved'
    })
    return true
  } catch (e) {
    return historyError(e)
  }
}
export function modify(
  update: (project: Project) => Partial<Project>,
  op: Description = { type: 'project', label: 'projectSettings' }
) {
  const { project } = useProjectStore.getState()
  return publish({ ...project, ...update(project), updatedAt: new Date().toISOString() }, op)
}
