import { create } from 'zustand'
import { active, sequenceSettings, type Project } from '../../../shared/project'
import { cancelImport, invalidateMedia, media, resetMedia, useLibrary, useQueue } from '../features/media'
import { useFiles } from '../features/projects'
import { program, source } from '../preview/transport'
import { useLayoutStore, usePreferencesStore } from '../stores/preferences'
import {
  useProjectStore as store,
  useSelectionStore as selected,
  useTimelineStore as timeline,
  useWorkspaceStore,
  openDialog,
  historyError,
  limits,
  frameLimit,
  endGesture,
  publish
} from '../stores/editor'
import { switchState } from '../timeline/actions'
import { clearEdit } from '../timeline/editActions'
import { cancelDrag, isDragging } from '../timeline/drag'
import { applyCommand, type Command } from '../timeline/commands'
import { dirty, blank, barrier, type History, type Selection, type Snapshot, type Limits } from './model'
import { navigate, snapshot, updateSnapshot, restoreSnapshot, prune, clearHistory, transaction } from './core'
import { translate } from '../i18n'

export const useHistoryUI = create(() => ({ shown: false, itemId: '', offline: false }))
store.subscribe((s, b) => {
  if (s.history.sessionId !== b.history.sessionId) useHistoryUI.setState({ itemId: '', offline: false })
})
export function toggleHistory() {
  const shown = !(
    useHistoryUI.getState().shown &&
    useLayoutStore.getState().right &&
    useWorkspaceStore.getState().space === 'edit'
  )
  if (shown) {
    useLayoutStore.setState({ right: true })
    useWorkspaceStore.setState({ space: 'edit' })
  }
  useHistoryUI.setState({ shown })
}
export function blocked() {
  const s = store.getState()
  return s.switching || s.restoring || useFiles.getState().pending
}
export function historyDialog(
  action:
    | 'historyInfo'
    | 'historyRestore'
    | 'historyCreate'
    | 'historyRename'
    | 'historyDelete'
    | 'historyClear'
    | 'historySettings',
  item?: Snapshot
) {
  if (blocked()) return
  if (action === 'historyClear' && !limits().confirm) {
    clear()
    return
  }
  useHistoryUI.setState({ itemId: item?.id ?? '' })
  openDialog(action)
}
function applyHistory(change: (h: History) => History) {
  if (blocked()) return false
  try {
    store.setState({ history: change(store.getState().history) })
    return true
  } catch (e) {
    return historyError(e)
  }
}
export const clear = (also = false) => applyHistory((h) => clearHistory(h, also))
export const remember = (name: string, description = '') =>
  applyHistory((h) => snapshot(h, store.getState().project, name, description, limits(), selected.getState()))
export const changeSnapshot = (item: Snapshot, details?: { name: string; description: string }) =>
  applyHistory((h) => updateSnapshot(h, item, limits(), details))
export function configure(next: Limits) {
  if (blocked()) return false
  const h = store.getState().history,
    t = translate(usePreferencesStore.getState().lang)
  try {
    if (next.maxSnapshots < h.snapshots.length) throw Error('historyMax')
    const after = prune(barrier(h), next),
      count = h.entries.length - after.entries.length
    if (count && !window.confirm(t('historyPrune').replace('{n}', String(count)))) return false
    store.setState({ history: after })
    usePreferencesStore.setState({ history: next })
    return true
  } catch (e) {
    return historyError(e)
  }
}
function reconcileSelection(p: Project, wanted: Selection) {
  const s = active(p),
    ids = new Set(s.tracks.flatMap((t) => t.clips.map((c) => c.id)))
  const clipIds = wanted.clipIds.filter((id) => ids.has(id))
  const clipId = clipIds.includes(wanted.clipId ?? '') ? wanted.clipId : (clipIds.at(-1) ?? null)
  const trackIds = s.tracks
    .filter((t) =>
      clipIds.length ? t.clips.some((c) => clipIds.includes(c.id)) : wanted.trackIds.includes(t.id)
    )
    .map((t) => t.id)
  const mediaIds = new Set(p.mediaAssets.map((a) => a.id))
  const folderId = p.folders.some((f) => f.id === wanted.folderId) ? wanted.folderId : null
  const mediaId = mediaIds.has(wanted.mediaId ?? '') ? wanted.mediaId : null
  selected.setState({
    clipIds,
    clipId,
    anchor: clipIds.includes(wanted.anchor ?? '') ? wanted.anchor : clipId,
    trackIds,
    mediaId,
    folderId
  })
  useLibrary.setState((s) => ({
    selected: mediaId ? [mediaId] : s.selected.filter((k) => mediaIds.has(k)),
    anchor: mediaId,
    ...(!mediaIds.has(s.sourceId ?? '') ? { sourceId: null, source: false } : {})
  }))
  const view = timeline.getState(),
    tracks = new Set(s.tracks.map((t) => t.id))
  timeline.setState({
    targetVideo: tracks.has(view.targetVideo)
      ? view.targetVideo
      : (s.tracks.filter((t) => t.kind === 'video').at(-1)?.id ?? ''),
    targetAudio: tracks.has(view.targetAudio)
      ? view.targetAudio
      : (s.tracks.find((t) => t.kind === 'audio')?.id ?? ''),
    extraTargets: view.extraTargets.filter((id) => tracks.has(id)),
    tabs: [...new Set([...view.tabs, s.id])].filter((id) => p.sequences.some((x) => x.id === id))
  })
}
export async function jump(target: number | Snapshot) {
  if (blocked()) return false
  if (isDragging()) {
    cancelDrag()
    return false
  }
  if (endGesture(true)) return false
  if (useQueue.getState().active) {
    cancelImport()
    return false
  }
  const state = store.getState(),
    p = state.project
  try {
    const named = typeof target !== 'number'
    const result = named
      ? restoreSnapshot(state.history, p, target, limits(), selected.getState())
      : navigate(state.history, p, target)
    if (!result) return false
    let next = result.project
    const options = limits()
    if (!options.switchSequence && next.sequences.some((s) => s.id === p.activeSequenceId))
      next = { ...next, activeSequenceId: p.activeSequenceId }
    source.pause()
    program.pause()
    const previous = new Map(p.mediaAssets.map((a) => [a.id, a]))
    const changed =
      named ||
      p.mediaAssets.length !== next.mediaAssets.length ||
      next.mediaAssets.some((a) => previous.get(a.id)?.absolutePath !== a.absolutePath)
    const wanted = options.selection ? result.selection : selected.getState()
    const frame = program.get().frame
    let offline = state.offline
    if (changed && typeof window !== 'undefined' && window.studio) {
      store.setState({ restoring: true })
      invalidateMedia()
      const response = await media({ op: 'restore', assets: next.mediaAssets })
      if (store.getState().history.sessionId !== state.history.sessionId) return false
      if (!response.offline) throw Error('historyError')
      offline = response.offline
    } else if (p.mediaAssets !== next.mediaAssets) {
      // Keep background analysis that completed since the edit, only for identical sources.
      next = {
        ...next,
        mediaAssets: next.mediaAssets.map((a) => {
          const old = previous.get(a.id)
          if (!old || a === old || a.absolutePath !== old.absolutePath || a.modifiedAt !== old.modifiedAt)
            return a
          return { ...a, metadata: old.metadata, thumbnailKey: old.thumbnailKey, preview: old.preview }
        })
      }
      offline = offline.filter((id) => next.mediaAssets.some((a) => a.id === id))
    }
    const history = { ...result.history, savedId: store.getState().history.savedId }
    const unsaved = dirty(history)
    const current = store.getState()
    if (next.activeSequenceId !== p.activeSequenceId) switchState(p, next)
    clearEdit()
    store.setState({
      project: next,
      history,
      offline,
      restoring: false,
      revision: current.revision + 1,
      dirty: unsaved,
      status: current.status === 'saving' ? 'saving' : unsaved || !current.path ? '' : 'saved'
    })
    if (changed) {
      resetMedia()
      useHistoryUI.setState({ offline: !!offline.length })
    }
    reconcileSelection(next, wanted)
    const count = frameLimit(next)
    program.set({ count, rate: sequenceSettings(next).frameRate, work: null, playing: false })
    program.seek(Math.min(count - 1, frame))
    return true
  } catch (e) {
    if (store.getState().history.sessionId === state.history.sessionId) store.setState({ restoring: false })
    return historyError(e)
  }
}
export function step(direction: -1 | 1) {
  const h = store.getState().history
  const target = h.cursor + direction
  if (useQueue.getState().active || isDragging() || endGesture(true)) {
    cancelDrag()
    cancelImport()
    return
  }
  if (target >= 0 && target <= h.entries.length) void jump(target)
}

export type Batch = { id: string; projectId: string; sequenceId: string; commands: Command[]; ai?: boolean }
export function batchEdit(batch: Batch) {
  if (blocked() || useQueue.getState().active) return false
  const { project: p } = store.getState()
  if (batch.projectId !== p.id || batch.sequenceId !== p.activeSequenceId) return false
  try {
    const { project, operations } = transaction(
      p,
      batch.commands.map((command) => (q: Project) => applyCommand(q, command).project)
    )
    if (
      !publish(
        project,
        {
          transactionId: batch.id,
          type: batch.ai ? 'ai' : 'batch',
          label: batch.ai ? 'historyAI' : 'historyBatch',
          operations
        },
        blank
      )
    )
      return false
    if (p.activeSequenceId !== project.activeSequenceId) switchState(p, project)
    reconcileSelection(project, blank)
    program.pause()
    return true
  } catch (e) {
    return historyError(e)
  }
}
