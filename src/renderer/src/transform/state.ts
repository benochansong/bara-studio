import { sameDragSource } from './dragSource'
import { evaluateTransform } from '../../../shared/animation/evaluate'
import { record } from '../../../shared/animation/commands'
import { create } from 'zustand'
import { active, sequenceSettings, type Project, type TimelineClip } from '../../../shared/project'
import {
  allowed,
  groupChange,
  shown,
  map,
  applyValue,
  type Item,
  type Values,
  type Field
} from '../../../shared/transformTools'
import { useSelectionStore, useProjectStore, useWorkspaceStore, publish } from '../stores/editor'
import { engines } from '../preview/view'
import { program } from '../preview/transport'
import type { Key } from '../i18n'

export type Visual = Item & {
  clip: TimelineClip
  locked: boolean
  hidden: boolean
  offline: boolean
  image: boolean
}
export function visuals(project: Project, ids: string[] | number, offline: string[]) {
  const frame = sequenceSettings(project),
    seq = active(project),
    items: Visual[] = []
  const wanted = new Set(typeof ids === 'number' ? [] : ids),
    assets = new Map(project.mediaAssets.map((a) => [a.id, a]))
  for (const track of seq.tracks) {
    if (track.kind !== 'video') continue
    for (const c of track.clips) {
      if (c.type !== 'image' && c.type !== 'video') continue
      const hidden = !c.enabled || !track.visible || track.enabled === false
      if (
        typeof ids === 'number'
          ? hidden || ids < c.startFrame || ids >= c.startFrame + c.durationFrames
          : !wanted.has(c.id)
      )
        continue
      const m = assets.get(c.assetId)?.metadata
      items.push({
        id: c.id,
        clip: c,
        t: evaluateTransform(
          c.transform,
          Math.min(
            c.durationFrames - 1,
            Math.max(0, (typeof ids === 'number' ? ids : program.get().frame) - c.startFrame)
          ),
          c.animation,
          { width: m?.width || frame.width, height: m?.height || frame.height }
        ),
        locked: track.locked,
        hidden,
        offline: offline.includes(c.assetId) || !m,
        image: c.type === 'image',
        frame,
        src: { width: m?.width || frame.width, height: m?.height || frame.height }
      })
    }
  }
  return items
}
export function selected() {
  const { project, offline } = useProjectStore.getState()
  return visuals(project, useSelectionStore.getState().clipIds, offline)
}
function spatialPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem('bara.canvas.snap') ?? '{}')
    return {
      snap: p.snap !== false,
      radius: Number.isInteger(p.radius) && p.radius >= 2 && p.radius <= 20 ? Number(p.radius) : 8
    }
  } catch {
    return { snap: true, radius: 8 }
  }
}
export const useTools = create(() => ({
  mode: 'select' as 'select' | 'crop' | 'anchor' | 'pan',
  ...spatialPrefs(),
  customX: '',
  customY: '',
  keep: true,
  relative: true,
  draft: undefined as Values | undefined,
  clip: undefined as Item | undefined,
  issue: '' as '' | Key,
  dialog: null as null | 'paste' | 'remove',
  show: true
}))
useTools.subscribe(({ snap, radius }, b) => {
  if (snap !== b.snap || radius !== b.radius)
    try {
      localStorage.setItem('bara.canvas.snap', JSON.stringify({ snap, radius }))
    } catch {
      return
    }
})
export function warn(issue: Key) {
  useTools.setState({ issue })
  return false
}
export function editable(list: Visual[]) {
  if (!list.length) return false
  if (list.some((a) => a.locked)) return warn('lockedTransform')
  if (list.some((a) => a.offline)) return warn('offlineTransform')
  return true
}
export function apply(values: Values, label: Key = 'transform', merge?: string) {
  const { project, offline, restoring, switching } = useProjectStore.getState()
  if (restoring || switching || !values.size) return false
  const list = visuals(project, [...values.keys()], offline)
  if (list.length !== values.size || !editable(list)) return false
  if (list.some((a) => !allowed(values.get(a.id)!, a.src))) return warn('invalidTransform')
  const changed = new Set(
    list
      .filter(({ t, id }) =>
        Object.keys(t).some((k) => t[k as keyof typeof t] !== values.get(id)![k as keyof typeof t])
      )
      .map((a) => a.id)
  )
  useTools.setState({ issue: '' })
  if (!changed.size) return false
  const changes = new Map<string, TimelineClip>()
  const n = program.get().frame
  try {
    for (const a of list)
      if (changed.has(a.id)) changes.set(a.id, record(a.clip, n - a.clip.startFrame, a.t, values.get(a.id)!))
  } catch {
    return warn('animRange')
  }
  const seq = active(project)
  const tracks = seq.tracks.map((t) =>
    !t.clips.some((c) => changed.has(c.id)) ? t : { ...t, clips: t.clips.map((c) => changes.get(c.id) ?? c) }
  )
  const next = {
    ...project,
    sequences: project.sequences.map((s) => (s === seq ? { ...seq, tracks } : s)),
    updatedAt: new Date().toISOString()
  }
  return publish(next, {
    type: 'transform',
    label,
    count: changed.size,
    mergeKey: merge
      ? 'visual:' +
        seq.id +
        ':' +
        (list.some((a) => a.clip.animation) ? n + ':' : '') +
        merge +
        ':' +
        list.map((a) => a.id).join(',')
      : undefined
  })
}
export const primary = <A extends Item>(list: A[]) =>
  list.find((a) => a.id === useSelectionStore.getState().clipId) ?? list[0]
export function fieldValues(list: Item[], key: Field, n: number, pixels: boolean) {
  const { relative, keep } = useTools.getState()
  if (relative && list.length > 1) {
    const a = primary(list),
      old = shown(a, key, pixels),
      d = n - old
    if (key === 'x' || key === 'y')
      return groupChange(list, { x: key === 'x' ? d : 0, y: key === 'y' ? d : 0 })
    if (key === 'scaleX' || key === 'scaleY') return groupChange(list, { x: 0, y: 0 }, n / old)
    if (key === 'rotation') return groupChange(list, { x: 0, y: 0 }, 1, d)
  }
  return map(list, (a) => applyValue(a, key, n, pixels, keep))
}
export function preview(values?: Values) {
  if (values) program.pause()
  useTools.setState({ draft: values })
  engines.get('program')?.previewEdits(values)
}
let stop: (() => void) | undefined
let dragSources: string[] = []
export function cancelDrag() {
  if (!stop) return false
  stop()
  return true
}
export function beginDrag(
  el: Element,
  id: number,
  move: (e: PointerEvent) => Values | undefined,
  end: () => void,
  label: Key = 'transform',
  initial?: Values
) {
  cancelDrag()
  program.pause()
  const ac = new AbortController()
  const opts = { signal: ac.signal, capture: true }
  const { project } = useProjectStore.getState()
  const entries = selected()
  dragSources = entries.flatMap(({ clip }) => (clip.assetId ? [clip.assetId] : []))
  let raf = 0,
    event: PointerEvent | undefined,
    values: Values | undefined = initial
  if (initial) preview(initial)
  function draw() {
    raf = 0
    if (event) {
      const next = move(event)
      if (next && entries.every((a) => next.has(a.id) && allowed(next.get(a.id)!, a.src))) {
        values = next
        preview(values)
      }
      event = undefined
    }
  }
  const finish = (cancel = true) => {
    ac.abort()
    stop = undefined
    cancelAnimationFrame(raf)
    if (!cancel) draw()
    if (el.hasPointerCapture(id)) el.releasePointerCapture(id)
    useTools.setState({ draft: undefined })
    const sources = dragSources
    dragSources = []
    if (!cancel && values && sameDragSource(project, useProjectStore.getState().project, sources))
      apply(values, label)
    engines.get('program')?.previewEdits()
    end()
  }
  stop = () => finish()
  el.setPointerCapture(id)
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerId === id) {
        event = e
        if (!raf) raf = requestAnimationFrame(draw)
      }
    },
    opts
  )
  window.addEventListener(
    'pointerup',
    (e) => {
      if (e.pointerId === id) finish(false)
    },
    opts
  )
  window.addEventListener('pointercancel', cancelDrag, opts)
  window.addEventListener('blur', cancelDrag, opts)
  el.addEventListener('lostpointercapture', cancelDrag, opts)
}
export function copyTransform() {
  const a = primary(selected())
  if (a)
    useTools.setState({
      clip: {
        id: a.id,
        t: a.t,
        src: { width: a.src.width, height: a.src.height },
        frame: { width: a.frame.width, height: a.frame.height }
      }
    })
}
export function transformKeys(e: KeyboardEvent) {
  if (stop) {
    if (e.key === 'Control' || e.key === 'Shift' || e.key === 'Alt') return true
    if (e.key === 'Escape' || e.ctrlKey) cancelDrag()
    if (!e.ctrlKey) {
      e.preventDefault()
      return true
    }
  }
  const tools = useTools.getState()
  if (tools.dialog) {
    if (e.key === 'Escape') useTools.setState({ dialog: null })
    return true
  }
  if (
    !(e.target instanceof Element) ||
    e.target.closest('input,textarea,select,[contenteditable=true],[role=menu]') ||
    useWorkspaceStore.getState().dialog ||
    useWorkspaceStore.getState().space !== 'edit'
  )
    return false
  const monitor = e.target.closest('#program-monitor'),
    panel = e.target.closest('.transformUI')
  if (e.ctrlKey && e.altKey && (e.code === 'KeyC' || e.code === 'KeyV')) {
    if (e.code === 'KeyC') copyTransform()
    else if (tools.clip && selected().length) useTools.setState({ dialog: 'paste' })
    e.preventDefault()
    return true
  }
  if ((!monitor && !panel) || e.ctrlKey) return false
  const list = selected()
  if (monitor && list.length && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
    const step =
      (e.shiftKey ? 10 : e.altKey ? 0.1 : 1) * (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1)
    const dx = e.key === 'ArrowLeft' || e.key === 'ArrowRight'
    apply(groupChange(list, { x: dx ? step : 0, y: dx ? 0 : step }), 'transform', 'nudge')
    e.preventDefault()
    return true
  }
  const property = (
    { KeyP: 'x', KeyS: 'scaleX', KeyR: 'rotation', KeyA: 'anchorX', KeyT: 'opacity' } as Record<
      string,
      string
    >
  )[e.code]
  if (e.code === 'KeyV') {
    useTools.setState({ mode: 'select', show: true })
    e.preventDefault()
    return true
  }
  if (!property || !list.length || e.altKey) return false
  const target = document.querySelector<HTMLElement>('[data-transform-field="' + property + '"]')
  if (!target) return false
  if (!e.shiftKey)
    document.querySelectorAll<HTMLDetailsElement>('.transformUI details').forEach((d) => (d.open = false))
  const box = target.closest('details')
  if (box) box.open = true
  target.scrollIntoView({ block: 'nearest' })
  target.focus({ preventScroll: true })
  e.preventDefault()
  return true
}
useProjectStore.subscribe((s, b) => {
  if (
    stop &&
    (s.revision !== b.revision ||
      !sameDragSource(b.project, s.project, dragSources) ||
      (s.offline !== b.offline && dragSources.some((id) => s.offline.includes(id))))
  )
    cancelDrag()
  if (s.project.id !== b.project.id || s.project.activeSequenceId !== b.project.activeSequenceId)
    useTools.setState({ draft: undefined, dialog: null, issue: '', mode: 'select' })
})
useWorkspaceStore.subscribe((s, b) => {
  if (s.space !== b.space || s.dialog !== b.dialog) cancelDrag()
})
useSelectionStore.subscribe((s, b) => {
  if (s.clipIds !== b.clipIds) {
    cancelDrag()
    useTools.setState({ issue: '', dialog: null })
  }
})
