import { create } from 'zustand'
import { active, sequenceSettings, type Project } from '../../../shared/project'
import type { Link, Request, Reply, Sheet, Fit, Version } from '../../../shared/exchange/model'
import {
  compare,
  insert,
  snapshot,
  update,
  type Placement,
  type Scope
} from '../../../shared/exchange/timeline'
import { openDialog, useProjectStore as store, useSelectionStore, publish } from '../stores/editor'
import { usePreferencesStore } from '../stores/preferences'
import { program, source } from '../preview/transport'
import { activeTransport, engines } from '../preview/view'
import { encodeSnapshot } from '../preview/encode'
import { timecode } from '../features/time'
type Page = 'import' | 'edit' | 'frame' | 'links' | 'compare' | 'relink'
export const useLinks = create(() => ({
  page: 'links' as Page,
  selected: '',
  asset: '',
  monitor: 'program' as 'program' | 'source',
  sheet: undefined as Sheet | undefined,
  relinked: 0,
  pending: false,
  issue: '',
  saved: '',
  changes: {} as Record<string, string>
}))
export const patch = useLinks.setState
const get = useLinks.getState
export async function send(q: Request) {
  const result = await window.studio!.exchange(q)
  if (result.cancelled) throw Error('cancelled')
  if (result.error) throw Error(result.error)
  return result
}
function error(e: unknown) {
  return e instanceof Error ? e.message : 'badSource'
}
export async function run(fn: () => Promise<void>) {
  if (get().pending) return
  const id = store.getState().history.sessionId
  patch({ issue: '', pending: true, saved: '', relinked: 0 })
  try {
    await fn()
  } catch (e) {
    if (id === store.getState().history.sessionId && error(e) !== 'cancelled') patch({ issue: error(e) })
  } finally {
    patch({ pending: false })
  }
}
export function openLinked(page: Page, asset?: string, monitor?: 'program' | 'source') {
  const { project: p } = store.getState(),
    { clipId, mediaId } = useSelectionStore.getState()
  const clip = active(p)
    .tracks.flatMap((t) => t.clips)
    .find((c) => c.id === clipId)
  const current = asset ?? (clip?.type === 'image' ? clip.assetId : mediaId) ?? ''
  const links = p.canvasLinks ?? []
  const link =
    links.find((l) => l.current.assetId === current) ?? links.find((l) => l.id === get().selected) ?? links[0]
  patch({
    page,
    relinked: 0,
    monitor: monitor ?? activeTransport().id,
    asset: current,
    selected: link?.id ?? '',
    sheet: undefined,
    issue: '',
    saved: ''
  })
  openDialog('bxPanel')
  if (page === 'import' || page === 'relink' || (page === 'compare' && link?.handle))
    void choose(page === 'compare' ? link?.handle : undefined, page !== 'import')
}
function show(sheet: Sheet, match: boolean) {
  patch({ sheet, page: match ? 'compare' : 'import', issue: '', saved: '' })
}
export function choose(handle?: string | null, match = false) {
  const history = store.getState().history.sessionId
  return run(async () => {
    const r = await send(handle ? { op: 'inspect', handle } : { op: 'pick' })
    if (history === store.getState().history.sessionId) show(r.sheet!, match)
  })
}
export function commit(before: Project, next: Project) {
  if (store.getState().project !== before) throw Error('stale')
  if (!publish({ ...next, updatedAt: new Date().toISOString() }, { type: 'batch', label: 'bxPanel' }))
    throw Error('conflict')
}
function removeNotice(handle: string) {
  patch((s) => {
    const changes = { ...s.changes }
    for (const l of store.getState().project.canvasLinks ?? []) if (l.handle === handle) delete changes[l.id]
    return { changes }
  })
}
export function importSelected(sheet: Sheet, ids: string[], placement: Placement) {
  return run(async () => {
    const p = store.getState().project
    const ordered = sheet.parts.map((v) => v.layerId).filter((id) => ids.includes(id))
    const { assets } = await send({ op: 'apply', ids: ordered, handle: sheet.handle, hash: sheet.hash })
    const next = insert(p, sheet, assets!, placement)
    commit(p, next)
    patch({ selected: next.canvasLinks!.at(-1)!.id, sheet: undefined, page: 'links' })
  })
}
export function changeLink(link: Link, fields: Partial<Link>) {
  const p = store.getState().project
  commit(p, { ...p, canvasLinks: p.canvasLinks?.map((a) => (a.id === link.id ? { ...a, ...fields } : a)) })
  if (fields.ignored || fields.handle === null) clearChanges([link.id])
}
export function restore(link: Link, version: Version) {
  const state = store.getState()
  if (state.offline.includes(version.assetId)) throw Error('offline')
  const next = update(state.project, link, version, 'project', null)
  commit(state.project, {
    ...next,
    canvasLinks: next.canvasLinks?.map((l) => (l.current.id === version.id ? { ...l, mode: 'manual' } : l))
  })
}
const automated = new Set<string>()
export async function apply(
  sheet: Sheet,
  links: Link[],
  scope: Scope,
  fit: Fit = 'visual',
  custom = 100,
  auto = false
) {
  const p = store.getState().project,
    clip = useSelectionStore.getState().clipId
  if (!links.length || links.some((l) => !p.canvasLinks?.includes(l) || l.mode === 'locked'))
    throw Error('conflict')
  const ids = links.map((l) => l.current.layerId)
  const { assets } = await send({ op: 'apply', ids, handle: sheet.handle, hash: sheet.hash })
  let next: Project = { ...p, mediaAssets: [...p.mediaAssets, ...assets!.map((a) => a.asset)] }
  for (const [i, link] of links.entries()) {
    const item = assets![i]
    if (!item) throw Error('conflict')
    next = update(next, link, snapshot(sheet, item), scope, clip, fit, custom, sheet.handle)
  }
  commit(p, next)
  for (const l of links) automated.add(l.id + '/' + sheet.hash)
  clearChanges(links.map((l) => l.id))
  if (!auto) patch({ selected: next.canvasLinks!.at(-1)!.id, page: 'links', sheet: undefined })
}
export function edit(assetId: string, handle: string | undefined, launch: boolean) {
  void run(async () => {
    const session = store.getState().history.sessionId
    const reply = await window.studio!.exchange({ op: 'edit', assetId, handle, launch })
    if (session !== store.getState().history.sessionId) return
    if (reply.sheet) show(reply.sheet, !!handle)
    if (reply.error) throw Error(reply.error)
  })
}
export function capture(launch: boolean, captions = true) {
  void run(async () => {
    const { project: p, revision } = store.getState(),
      monitor = get().monitor
    const transport = monitor === 'source' ? source : program
    const { frame, rate } = transport.get(),
      engine = engines.get(monitor)
    if (!engine?.prepareCapture(frame)) throw Error('noFrame')
    let image: HTMLCanvasElement
    try {
      image = engine.capture(monitor === 'source' ? 'original' : 'projectSize', sequenceSettings(p), captions)
    } catch {
      throw Error('noFrame')
    }
    const bytes = await encodeSnapshot(image, 'image/png')
    const response = await window.studio!.exchange({
      op: 'frame',
      bytes: new Uint8Array(bytes),
      projectId: p.id,
      sequenceId: p.activeSequenceId,
      revision,
      monitor,
      frame,
      timecode: timecode(frame, rate, usePreferencesStore.getState().drop),
      launch
    })
    if (store.getState().project !== p) return
    if (response.sheet) show(response.sheet, false)
    if (response.error) throw Error(response.error)
  })
}
function clearChanges(ids: string[]) {
  patch((s) => {
    const changes = { ...s.changes }
    for (const id of ids) delete changes[id]
    return { changes }
  })
}
export function locateAll() {
  return run(async () => {
    const p = store.getState().project
    const links = p.canvasLinks ?? []
    const hashes = [...new Set(links.filter((l) => l.handle).map((l) => l.current.hash))]
    if (!hashes.length) throw Error('offline')
    const { matches } = await send({ op: 'locate', hashes })
    const found = new Map(matches?.map((m) => [m.hash, m]))
    const ids: string[] = []
    const canvasLinks = links.map((l) => {
      const m = found.get(l.current.hash)
      if (!l.handle || !m || m.layers[l.current.layerId] !== l.current.partHash) return l
      ids.push(l.id)
      return {
        ...l,
        documentId: m.documentId,
        handle: m.handle,
        current: { ...l.current, origin: m.documentId, modified: m.modified, source: m.source }
      }
    })
    if (!ids.length) throw Error('noMatch')
    commit(p, { ...p, canvasLinks })
    clearChanges(ids)
    patch({ page: 'links', sheet: undefined, relinked: ids.length })
  })
}
export function connectLinks() {
  if (!window.studio?.onExchange) return
  let live = true,
    prior = ''
  const sync = () => {
    const stamps: Record<string, string> = {}
    for (const link of store.getState().project.canvasLinks ?? [])
      if (link.handle) stamps[link.handle] = link.current.modified
    const handles = Object.keys(stamps)
    const key = handles.join(';')
    if (key === prior) return
    prior = key
    void send({ op: 'watch', handles, stamps }).catch(() => {})
  }
  const off = store.subscribe((s, b) => {
    if (s.history.sessionId !== b.history.sessionId) {
      prior = 'reset'
      patch({ changes: {}, sheet: undefined, issue: '', asset: '', selected: '' })
      automated.clear()
    }
    if (s.project.canvasLinks !== b.project.canvasLinks) sync()
  })
  const refresh = async (handle: string) => {
    if (!live) return
    const p = store.getState().project
    const list = p.canvasLinks?.filter((l) => l.handle === handle) ?? []
    if (!list.length) return
    const mark = (status: string, targets = list) => {
      if (live && store.getState().project === p)
        patch((s) => ({
          changes: { ...s.changes, ...Object.fromEntries(targets.map((l) => [l.id, status])) }
        }))
    }
    try {
      const { sheet } = (await send({ op: 'inspect', handle })) as Reply
      if (!live || !sheet || store.getState().project !== p) return
      const changed = list.filter((l) => l.ignored !== sheet.hash && compare(l, sheet) !== 'current')
      if (!changed.length) {
        removeNotice(handle)
        return
      }
      removeNotice(handle)
      const automatic = changed.filter(
        (l) =>
          l.mode === 'auto' && compare(l, sheet) === 'modified' && !automated.has(l.id + '/' + sheet.hash)
      )
      for (const l of changed) mark(compare(l, sheet) === 'modified' ? 'modified' : 'conflict', [l])
      if (automatic.length && !get().pending) await apply(sheet, automatic, 'project', 'visual', 100, true)
    } catch (e) {
      mark(error(e))
    }
  }
  let queue = Promise.resolve()
  const unsubscribe = window.studio.onExchange((handle) => {
    queue = queue.then(() => refresh(handle)).catch(() => {})
  })
  sync()
  return () => {
    live = false
    off()
    unsubscribe()
    void send({ op: 'watch', handles: [] }).catch(() => {})
  }
}
