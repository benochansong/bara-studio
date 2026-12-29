import { invalidateMaskReview } from '../../../shared/color/maskPlan'
import { create } from 'zustand'
import type { MediaAsset, Bin } from '../../../shared/project'
import { mediaTypes } from '../../../shared/project'
import type {
  Availability,
  Candidate,
  MediaRequest,
  MediaResponse,
  Processing,
  Scan
} from '../../../shared/media'
import type { Key } from '../i18n'
import {
  modify,
  openDialog,
  showError,
  useProjectStore,
  useSelectionStore,
  useWorkspaceStore
} from '../stores/editor'
import { usePreferencesStore, useLayoutStore } from '../stores/preferences'
import { analyze, thumbnail } from './decode'
import { sampleFrame } from '../components/engine/state'
import { createBin } from './library'

const defaults = {
  revealId: null as string | null,
  matches: [] as string[],
  selected: [] as string[],
  anchor: null as string | null,
  sourceId: null as string | null,
  source: false,
  action: 'properties' as Key,
  bin: null as Bin | null,
  fit: 'contain' as 'contain' | 'cover',
  version: 0
}
export const useLibrary = create(() => defaults)
export const useProcessing = create(() => ({
  tasks: {} as Record<string, Processing>,
  availability: {} as Record<string, Availability>
}))
export type Note = { name: string; issue: Key }
type AfterImport = (ids: string[]) => void
const job = {
  after: undefined as AfterImport | undefined,
  active: false,
  stage: 'waiting' as Key,
  total: 0,
  done: 0,
  imported: 0,
  skipped: 0,
  failed: 0,
  file: '',
  notes: [] as Note[],
  files: [] as Candidate[],
  scanned: 0
}
export const useQueue = create(() => job)
export const defaultScan: Scan = {
  recursive: true,
  structure: true,
  skipDuplicates: true,
  copy: false,
  types: [...mediaTypes],
  collision: 'autoRename'
}
export async function media(r: MediaRequest): Promise<MediaResponse> {
  try {
    return await window.studio!.media(r)
  } catch {
    return { issue: 'ipcError' }
  }
}
function note(name: string, issue: Key) {
  useQueue.setState((q) => ({ notes: [...q.notes, { name, issue }] }))
}
export function selectAssets(selected: string[], anchor = selected.at(-1) ?? null) {
  useLibrary.setState({ selected, anchor })
  useSelectionStore.setState({ mediaId: selected.at(-1) ?? null })
}
export function openSource(id: string) {
  if (!useProjectStore.getState().offline.includes(id)) {
    const signal = analysis.signal
    void media({ op: 'check', id }).then((result) => {
      if (signal.aborted || !currentAssets().some((a) => a.id === id)) return
      if (result.issue) {
        mark(id, 'failed', result.issue === 'access' ? 'inaccessible' : 'offline')
        useProjectStore.setState((s) => ({ offline: [...new Set([...s.offline, id])] }))
      } else if (
        currentAssets().find((a) => a.id === id)?.preview === 'unknown' ||
        result.asset?.modifiedAt !== currentAssets().find((a) => a.id === id)?.modifiedAt
      ) {
        schedule([id])
      }
    })
  }
  useLibrary.setState({ source: true, sourceId: id })
  useLayoutStore.setState({ preview: true })
  requestAnimationFrame(() => document.getElementById('source-monitor')?.focus())
}
export function showMediaDialog(action: Key, bin: Bin | null = null) {
  useLibrary.setState({ action, bin })
  openDialog('properties')
}
export function removeAssets(ids: string[], bins: string[] = []) {
  const selection = useLibrary.getState()
  if (
    !modify(
      (p) => ({
        mediaAssets: p.mediaAssets.filter((a) => !ids.includes(a.id)),
        folders: p.folders.filter((b) => !bins.includes(b.id))
      }),
      { type: 'removeMedia', label: bins.length ? 'deleteBin' : 'removeMedia' }
    )
  )
    return
  if (ids.includes(selection.sourceId ?? '')) useLibrary.setState({ sourceId: null, source: false })
  selectAssets([])
  void media({ op: 'release', ids })
  useProjectStore.setState((s) => ({ offline: s.offline.filter((id) => !ids.includes(id)) }))
}
export const currentAssets = () => useProjectStore.getState().project.mediaAssets
let analysis = new AbortController(),
  session = 0
const checking = new Map<string, boolean>()
let busy = 0
const pending = new Map<string, boolean>()
const visible = new Set<string>()
export function prioritize(id: string, show: boolean) {
  if (show) visible.add(id)
  else visible.delete(id)
}
function mark(id: string, status: Processing, availability: Availability = 'online') {
  useProcessing.setState((s) => ({
    tasks: { ...s.tasks, [id]: status },
    availability: { ...s.availability, [id]: availability }
  }))
}
async function process(id: string, force: boolean, signal: AbortSignal) {
  const asset = currentAssets().find((a) => a.id === id)
  if (!asset) return
  mark(id, 'analyzing')
  const check = await media({ op: force ? 'refresh' : 'check', id })
  if (signal.aborted) return
  if (!check.asset) {
    if (!check.cancelled) {
      mark(
        id,
        'failed',
        check.issue === 'access' ? 'inaccessible' : check.issue === 'invalidMedia' ? 'invalid' : 'offline'
      )
      useProjectStore.setState((s) => ({ offline: [...new Set([...s.offline, id])] }))
    }
    return
  }
  if (
    check.cached ||
    (!force &&
      check.asset.preview === 'supported' &&
      ['audio', 'subtitle'].includes(asset.type) &&
      asset.modifiedAt === check.asset.modifiedAt)
  ) {
    mark(id, 'ready')
    return
  }
  const result = await analyze(check.asset, signal)
  if (signal.aborted) return
  if (!result.image && asset.type === 'video' && result.asset.preview === 'unsupported') {
    const local = new AbortController()
    const abort = () => local.abort()
    signal.addEventListener('abort', abort, { once: true })
    try {
      const el = new Image()
      el.crossOrigin = 'anonymous'
      el.src = await sampleFrame(asset.id, 0, local.signal, 320, 180)
      await el.decode()
      result.image = thumbnail(el, 320, 180)
    } catch {
      /* Keep the original unsupported status. */
    } finally {
      local.abort()
      signal.removeEventListener('abort', abort)
    }
  }
  if (signal.aborted) return
  if (result.image) {
    const r = await media({ op: 'thumbnail', id, image: result.image })
    if (r.issue) note(asset.name, 'cacheError')
  }
  if (signal.aborted) return
  useProjectStore.setState(({ project }) => ({
    project: {
      ...project,
      mediaAssets: project.mediaAssets.map((a) =>
        a.id === id && a.absolutePath === asset.absolutePath
          ? {
              ...a,
              metadata: result.asset.metadata,
              thumbnailKey: result.asset.thumbnailKey,
              modifiedAt: result.asset.modifiedAt,
              bytes: result.asset.bytes,
              preview: result.asset.preview
            }
          : a
      )
    }
  }))
  mark(id, result.asset.preview === 'unsupported' ? 'failed' : 'ready')
  useLibrary.setState((s) => ({ version: s.version + 1 }))
}
function pump() {
  while (busy < 2 && pending.size) {
    const id = Array.from(visible).find((k) => pending.has(k)) ?? pending.keys().next().value!
    const force = pending.get(id)!
    pending.delete(id)
    busy++
    checking.set(id, force)
    const signal = analysis.signal
    void process(id, force, signal)
      .catch(() => {
        if (!signal.aborted) mark(id, 'failed')
      })
      .finally(() => {
        checking.delete(id)
        busy--
        pump()
      })
  }
}
export function schedule(ids: string[], force = false) {
  const tasks = { ...useProcessing.getState().tasks }
  for (const id of ids) {
    pending.set(id, force)
    tasks[id] = 'pending'
  }
  useProcessing.setState({ tasks })
  pump()
}
// Stop renderer decoders before Main revokes the project's media grants.
// Keep pending scans available if the user cancels the file picker.
export async function suspendMedia() {
  const restore = new Map([...checking, ...pending])
  invalidateMedia()
  // Allow aborted media elements to detach their sources before the IPC hand-off.
  await new Promise<void>((resolve) => setTimeout(resolve, 0))
  return () => {
    for (const [id, force] of restore) pending.set(id, force)
    pump()
  }
}
export function invalidateMedia() {
  session++
  analysis.abort()
  analysis = new AbortController()
  pending.clear()
}
export function resetMedia() {
  session++
  analysis.abort()
  analysis = new AbortController()
  pending.clear()
  visible.clear()
  useLibrary.setState(defaults)
  useQueue.setState(job)
  useProcessing.setState({ tasks: {}, availability: {} })
  const { project, offline } = useProjectStore.getState()
  schedule(project.mediaAssets.filter((a) => !offline.includes(a.id)).map((a) => a.id))
}
export async function relink(asset: MediaAsset) {
  if (useProjectStore.getState().restoring || useQueue.getState().active) return
  const original = ++session
  const lang = usePreferencesStore.getState().lang
  const picked = await media({ op: 'replacement', asset, lang })
  if (original !== session || picked.cancelled) return
  if (!picked.asset)
    return showError(picked.issue === 'unsupported' ? 'unsupported' : 'ioError', picked.issue)
  const { width, height, duration } = (await analyze(picked.asset, analysis.signal)).asset.metadata
  if (original !== session) return
  const result = await media({ op: 'confirmReplacement', id: picked.asset.id, width, height, duration, lang })
  if (original !== session) return
  if (result.issue) {
    showError('ioError', result.issue)
    return
  }
  const replacement = result.asset
  if (!replacement) return
  if (
    !modify(
      (p) => ({
        sequences: invalidateMaskReview(p, asset.id),
        mediaAssets: p.mediaAssets.map((a) => (a.id === asset.id ? replacement : a))
      }),
      {
        type: 'relink',
        label: 'relink',
        name: asset.name
      }
    )
  ) {
    await media({ op: 'restore', assets: currentAssets() })
    return
  }
  const offline = useProjectStore.getState().offline.filter((id) => id !== asset.id)
  useProjectStore.setState({ offline })
  if (!offline.length) openDialog(null)
  useLibrary.setState({ matches: result.candidates ?? [] })
  schedule([asset.id], true)
}
let pendingImports: string[] = []
export function cancelImport() {
  if (!useQueue.getState().active) return
  session++
  void media({ op: 'cancel' })
  if (pendingImports.length) void media({ op: 'release', ids: pendingImports })
  pendingImports = []
  void media({ op: 'finish' })
  useQueue.setState({ active: false, imported: 0, stage: 'cancelled' })
}
export async function pickMedia(folder = false, drops?: File[], after?: AfterImport, output?: MediaResponse) {
  if (
    useQueue.getState().active ||
    useProjectStore.getState().restoring ||
    useProjectStore.getState().switching
  )
    return
  const id = ++session
  useQueue.setState({ ...job, after, active: true, stage: 'scan' })
  const response = await (
    output
      ? Promise.resolve(output)
      : drops
        ? window.studio!.dropMedia(drops)
        : media({ op: 'pick', folder, lang: usePreferencesStore.getState().lang })
  ).catch(() => ({ issue: 'ipcError' }) as MediaResponse)
  if (id !== session) return
  useQueue.setState({ active: false, stage: 'waiting', files: response.files ?? [] })
  if (response.issue) return showError('ioError', response.issue)
  if (response.files) openDialog('importOptions')
}
export function included(files: Candidate[], options: Scan) {
  return files.filter(
    (f) => (options.recursive || f.folders.length < 2) && (!f.type || options.types.includes(f.type))
  )
}
export async function startImport(options: Scan) {
  if (useQueue.getState().active || useProjectStore.getState().restoring) return
  const batch: { asset: MediaAsset; path: string[] }[] = []
  pendingImports = []
  const after = useQueue.getState().after,
    registered: string[] = []
  const files = included(useQueue.getState().files, options)
  const id = ++session
  const folder = useSelectionStore.getState().folderId
  openDialog(null)
  if (!['edit', 'media', 'audio'].includes(useWorkspaceStore.getState().space))
    useWorkspaceStore.setState({ space: 'media' })
  useQueue.setState({ ...job, active: true, stage: 'validating', total: files.length })
  const update = useQueue.setState
  let cursor = 0
  async function worker() {
    while (cursor < files.length && id === session) {
      const f = files[cursor++]
      update({ stage: options.copy ? 'copying' : 'validating', file: f.name })
      const result: MediaResponse = f.problem
        ? { issue: f.problem }
        : await media({
            op: 'register',
            token: f.token,
            copy: options.copy,
            collision: options.collision,
            skipDuplicates: options.skipDuplicates
          })
      if (id !== session) return
      if (result.cancelled) {
        cancelImport()
        return
      }
      if (!result.asset) {
        if (result.existingId && result.issue === 'already') registered.push(result.existingId)
        note(f.name, (result.issue === 'tooLarge' ? 'largeMedia' : (result.issue ?? 'ioError')) as Key)
        update((q) => ({
          done: q.done + 1,
          failed: q.failed + Number(!result.skipped),
          skipped: q.skipped + Number(!!result.skipped)
        }))
        continue
      }
      const raw = result.asset
      pendingImports.push(raw.id)
      update({ stage: 'analyzing' })
      const decoded = await analyze(raw, analysis.signal)
      if ((raw.type === 'audio' || raw.type === 'video') && window.studio) {
        const info = await window.studio
          .audio({ op: 'inspect', token: crypto.randomUUID(), id: raw.id })
          .catch(() => undefined)
        const streams = info?.streams
        if (streams?.length) {
          const m = decoded.asset.metadata,
            primary = streams[0]
          m.audioStreams = streams
          m.hasAudio = true
          m.channels = primary.channels
          m.sampleRate = primary.sample
          m.bitDepth = primary.bits ?? undefined
          if (raw.type === 'audio') {
            m.codec = primary.codec
            m.duration = primary.duration || m.duration
          }
        }
      }
      if (id !== session) return
      if (decoded.asset.preview === 'unsupported' && raw.type === 'image' && raw.extension !== '.svg') {
        note(f.name, 'invalidMedia')
        update((q) => ({ done: q.done + 1, failed: q.failed + 1 }))
        await media({ op: 'release', ids: [raw.id] })
        continue
      }
      if (decoded.image) {
        update({ stage: 'generating' })
        const cache = await media({ op: 'thumbnail', id: raw.id, image: decoded.image })
        if (id !== session) return
        if (cache.issue) note(f.name, 'cacheError')
      }
      if (decoded.asset.preview === 'unsupported')
        note(f.name, raw.type === 'image' ? 'previewLimited' : 'codecError')
      batch.push({ asset: decoded.asset, path: f.folders })
      registered.push(raw.id)

      update((q) => ({ done: q.done + 1, imported: q.imported + 1 }))
    }
  }
  // Registration is serialized for path de-duplication and non-overwriting copies.
  try {
    await worker()
  } catch {
    if (id === session) note(useQueue.getState().file, 'ioError')
  }
  if (id !== session) return
  const saved = await media({ op: 'finish' })
  if (id !== session) return
  if (saved.issue) note('', 'storageError')
  if (batch.length) {
    const ok = modify(
      (p) => {
        const folders = [...p.folders],
          mediaAssets = [...p.mediaAssets]
        for (const { asset, path } of batch) {
          let parent = folder && folders.some((b) => b.id === folder) ? folder : null
          if (options.structure)
            for (const name of path) {
              let bin: Bin | undefined = folders.find((b) => b.name === name && b.parentId === parent)
              if (!bin) {
                bin = createBin(name, parent)
                folders.push(bin)
              }
              parent = bin.id
            }
          mediaAssets.push({ ...asset, folderId: parent })
        }
        return { folders, mediaAssets }
      },
      { type: 'import', label: 'historyImport', count: batch.length }
    )
    if (!ok) {
      cancelImport()
      return
    }
    const tasks = { ...useProcessing.getState().tasks },
      availability = { ...useProcessing.getState().availability }
    for (const { asset } of batch) {
      tasks[asset.id] = 'ready'
      availability[asset.id] = 'online'
    }
    useProcessing.setState({ tasks, availability })
  }
  pendingImports = []
  update({ active: false, stage: 'completed', file: '' })
  after?.(registered)
}
