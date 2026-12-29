import { ask, capture, useRecovery } from '../recovery/state'
import { changesSinceSave } from '../large/changes'
import { saved, dirty as isDirty } from '../history/model'
import { cancelImport, resetMedia, suspendMedia } from './media'
import { create } from 'zustand'
import {
  type Backup,
  type CreateOptions,
  type FileRequest,
  type FileResult,
  type Recent
} from '../../../shared/files'
import { newProject, type Project } from '../../../shared/project'
import {
  commitProject,
  endMerge,
  endGesture,
  native,
  openDialog,
  showError,
  useProjectStore,
  useWorkspaceStore
} from '../stores/editor'
import { usePreferencesStore } from '../stores/preferences'
import { translate } from '../i18n'

export const useFiles = create(() => ({
  recent: [] as Recent[],
  backups: [] as Backup[],
  drops: [] as File[],
  location: '',
  pending: false
}))
type Next = () => void | Promise<void>
let deferred: Next | undefined
let saving: Promise<boolean> | undefined
export async function api(request: FileRequest | File): Promise<FileResult> {
  try {
    if (!window.studio) throw Error()
    const lang = usePreferencesStore.getState().lang
    const result = await (request instanceof File
      ? window.studio.drop(request, lang)
      : window.studio.project(request, lang))
    if (result.issue) showError(result.issue, result.detail)
    if (result.recent) useFiles.setState({ recent: result.recent })
    if (result.backups) useFiles.setState({ backups: result.backups })
    return result
  } catch {
    showError('ipcError')
    return { issue: 'ipcError' }
  }
}
export function finishSave(
  revision: number,
  result: FileResult,
  ticket?: { sessionId: string; stateId: string }
) {
  const current = useProjectStore.getState()
  if (ticket && ticket.sessionId !== current.history.sessionId) return false
  if (!result.project || !result.path) {
    useProjectStore.setState({ status: result.issue ? 'saveFailed' : '' })
    return false
  }
  if (result.project.id !== current.project.id) return false
  const history = ticket
    ? saved(current.history, ticket)
    : current.revision === revision
      ? { ...current.history, savedId: current.history.currentId }
      : current.history
  const changed = isDirty(history)
  useProjectStore.setState({
    history,
    path: result.path,
    dirty: changed,
    status: changed ? '' : 'saved'
  })
  return !changed
}
function projectPreview() {
  try {
    const source = document.querySelector<HTMLCanvasElement>(
      '#program-monitor [data-testid=canvas] canvas[data-presented-frame]'
    )
    if (!source?.width || !source.height || Number(source.dataset.presentedFrame) < 0) return
    const thumb = document.createElement('canvas')
    thumb.width = 256
    thumb.height = 144
    const ctx = thumb.getContext('2d')
    if (!ctx) return
    const scale = Math.min(256 / source.width, 144 / source.height)
    const w = source.width * scale,
      h = source.height * scale
    ctx.drawImage(source, (256 - w) / 2, (144 - h) / 2, w, h)
    return thumb.toDataURL('image/jpeg', 0.74)
  } catch {
    return undefined
  }
}
export function save(as = false): Promise<boolean> {
  if (saving) return saving
  endGesture()
  endMerge()
  const state = useProjectStore.getState()
  const { project, revision, status, history, restoring, switching } = state
  if (restoring || switching) return Promise.resolve(false)
  const ticket = { sessionId: history.sessionId, stateId: history.currentId }
  useProjectStore.setState({ status: 'saving' })
  saving = api({
    op: as ? 'saveAs' : 'save',
    project,
    preview: projectPreview(),
    lastOffline: state.offline.length,
    changes: changesSinceSave(project, history, revision)
  })
    .then((result) => {
      const now = useProjectStore.getState()
      if (now.history.sessionId !== ticket.sessionId) return false
      if (result.cancelled) {
        useProjectStore.setState({
          status: now.revision === revision ? status : now.dirty || !now.path ? '' : 'saved'
        })
        return false
      }
      const ok = finishSave(revision, result, ticket)
      if (result.project && result.path) void capture('manual', state)
      else if (result.issue) void capture('emergency', state)
      if (ok && useWorkspaceStore.getState().space === 'home') void api({ op: 'recent' })
      return ok
    })
    .finally(() => {
      saving = undefined
    })
  return saving
}
export async function saveCopy() {
  endGesture()
  const result = await api({ op: 'copy', project: useProjectStore.getState().project })
  if (result.path) useRecovery.setState({ status: 'rOriginalCopy' })
}
export async function protect(next: Next) {
  if (useFiles.getState().pending || useProjectStore.getState().restoring) return
  endGesture()
  if (saving) await saving
  cancelImport()
  if (useProjectStore.getState().dirty) {
    deferred = next
    openDialog('discard')
  } else await next()
}
export async function confirm(saveFirst: boolean) {
  const next = deferred
  deferred = undefined
  openDialog(null)
  if (saveFirst) {
    if (await save()) await next?.()
    return
  }
  const session = useProjectStore.getState().history.sessionId
  const rev = useProjectStore.getState().revision
  const stored = await capture('close')
  const now = useProjectStore.getState()
  if (now.history.sessionId !== session) return
  if (now.revision !== rev) {
    if (next) await protect(next)
    return
  }
  const point = useRecovery.getState().point
  if (stored && point?.session === session) await ask({ op: 'ack', id: point.id })
  if (useProjectStore.getState().revision !== rev) {
    if (next) await protect(next)
    return
  }
  await next?.()
}
export function closeWindow() {
  return protect(async () => {
    window.studio?.setProtected(false)
    await native('exit')
  })
}
export function closeProject(demo = false) {
  return protect(async () => {
    useProjectStore.setState({ switching: true })
    const resume = await suspendMedia()
    const result = await api({ op: 'close' })
    useProjectStore.setState({ switching: false })
    if (result.issue) return resume()
    const t = translate(usePreferencesStore.getState().lang)
    commitProject(newProject(t(demo ? 'demo' : 'untitled'), undefined, demo))
    resetMedia()
    if (!demo) useWorkspaceStore.setState({ space: 'home' })
  })
}
export async function load(request: FileRequest | File) {
  if (useProjectStore.getState().restoring || useProjectStore.getState().switching) return
  useProjectStore.setState({ switching: true })
  useFiles.setState({ pending: true })
  try {
    const resume = await suspendMedia()
    const result = await api(request)
    if (!result.project) resume()
    if (result.project) {
      commitProject(result.project, result.path, result.offline, !result.path)
      resetMedia()
      if (!(request instanceof File) && request.op === 'create' && request.options.remember)
        useFiles.setState({ location: request.options.location })
    }
  } finally {
    useFiles.setState({ pending: false })
    useProjectStore.setState({ switching: false })
  }
}
export const beginNew = () => protect(() => openDialog('newProject'))
export const createOnDisk = (project: Project, options: CreateOptions) =>
  load({ op: 'create', project, options, lang: usePreferencesStore.getState().lang })
export const openProject = (request: FileRequest | File = { op: 'open' }) => protect(() => load(request))
export async function viewBackups(path?: string) {
  const result = await api({ op: 'backups', path })
  if (!result.issue) openDialog('backups')
}
