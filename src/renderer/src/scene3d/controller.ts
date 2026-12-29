import { create } from 'zustand'
import type { Request } from '../../../shared/scene3d/ipc'
import type { Link, Edit, Load } from '../../../shared/scene3d/model'
import { publish, useProjectStore as store } from '../stores/editor'
export const useStudio = create(() => ({
  visible: false,
  pick: false,
  changes: {} as Record<string, boolean>,
  busy: false
}))
export function showStudio(pick = false) {
  useStudio.setState({ visible: true, pick })
}
export async function send(q: Request) {
  const result = await window.studio!.scene(q)
  if (result.error) throw Error(result.error)
  return result
}
export function changed() {
  if (!window.studio?.onScene) return
  let key = ''
  const sync = () => {
    const stamps: Record<string, string> = {}
    for (const l of store.getState().project.sceneLibrary ?? [])
      if (l.current.handle) stamps[l.current.handle] = l.current.stamp
    const next = JSON.stringify(stamps)
    if (next === key) return
    key = next
    void send({ op: 'watch', stamps }).catch(() => {})
  }
  sync()
  const stop = store.subscribe((s, b) => {
    if (s.history.sessionId !== b.history.sessionId)
      useStudio.setState({ changes: {}, visible: false, busy: false })
    if (s.project.sceneLibrary !== b.project.sceneLibrary) sync()
  })
  const off = window.studio.onScene((h) =>
    useStudio.setState((s) => ({ changes: { ...s.changes, [h]: true } }))
  )
  return () => {
    stop()
    off()
    void send({ op: 'watch', stamps: {} }).catch(() => {})
  }
}
export function saveLink(next: Link, mergeKey?: string) {
  const p = store.getState().project,
    links = p.sceneLibrary ?? []
  const sceneLibrary = links.some((v) => v.id === next.id)
    ? links.map((v) => (v.id === next.id ? next : v))
    : [...links, next]
  if (
    !publish(
      { ...p, sceneLibrary, updatedAt: new Date().toISOString() },
      { type: 'batch', label: 'scStudio', mergeKey }
    )
  )
    throw Error('conflict')
}
export function makeLink(load: Load, edit: Edit, embedded: boolean, old?: Link): Link {
  const s = load.bundle.scene
  return {
    id: old?.id ?? crypto.randomUUID(),
    mode: old?.mode ?? 'ask',
    takes: old?.takes ?? [],
    versions: old ? [...old.versions, old.current] : [],
    current: {
      name: s.sceneName,
      sceneId: s.sceneId,
      digest: load.digest,
      handle: embedded ? null : load.handle,
      stamp: load.stamp,
      revision: s.sourceRevision,
      edit
    }
  }
}
export const project = store.getState
