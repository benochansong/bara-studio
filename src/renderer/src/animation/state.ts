import { create } from 'zustand'
import { active, type TimelineClip } from '../../../shared/project'
import { empty, get, type Animation, type Mode, type Field } from '../../../shared/animation/model'
import {
  check,
  interpolation,
  navigate,
  remove,
  paste,
  retime,
  selectedMarks,
  type Clipboard
} from '../../../shared/animation/commands'
import { evaluateTransform } from '../../../shared/animation/evaluate'
import { useProjectStore, useSelectionStore, useWorkspaceStore, publish } from '../stores/editor'
import type { Key } from '../i18n'
import { program } from '../preview/transport'
import { primary, selected, editable, preview, warn, type Visual, useTools } from '../transform/state'
export const useMotion = create(() => ({
  view: 'closed' as 'closed' | 'lanes' | 'graph',
  speed: false,
  split: false,
  snap: true,
  path: true,
  symmetric: false,
  only: false,
  all: false,
  field: 'x' as Field,
  ids: [] as string[],
  hidden: [] as Field[],
  clip: [] as Clipboard,
  draft: undefined as Animation | undefined,
  issue: '' as Key | '',
  busy: false
}))
export const set = useMotion.setState
export const ui = useMotion.getState
export function current(): Visual | undefined {
  return primary(selected())
}
export const local = (a: Visual) => program.get().frame - a.clip.startFrame
export function error(e: unknown) {
  const issue =
    e instanceof Error && e.message === 'animRange'
      ? 'animRange'
      : e instanceof Error && e.message === 'animUnit'
        ? 'animUnit'
        : 'animConflict'
  set({ issue })
  warn(issue)
  return false
}
export function commit(list: Visual[], edit: () => Map<string, TimelineClip>, label: Key = 'motionEdit') {
  program.pause()
  const { project } = useProjectStore.getState()
  if (!editable(list)) return false
  try {
    const clips = edit()
    for (const v of list) {
      const c = clips.get(v.id)
      if (
        !c ||
        !c.animation ||
        v.clip !==
          active(project)
            .tracks.flatMap((t) => t.clips)
            .find((x) => x.id === v.id)
      )
        return false
      check(c.animation, c.durationFrames)
    }
    const seq = active(project)
    const tracks = seq.tracks.map((t) =>
      t.clips.some((c) => clips.has(c.id)) ? { ...t, clips: t.clips.map((c) => clips.get(c.id) ?? c) } : t
    )
    const next = {
      ...project,
      sequences: project.sequences.map((s) => (s === seq ? { ...seq, tracks } : s)),
      updatedAt: new Date().toISOString()
    }
    set({ issue: '' })
    useTools.setState({ issue: '' })
    return publish(next, { type: 'transform', label, count: list.length })
  } catch (e) {
    return error(e)
  }
}
export function change(v: Visual, fn: (a: Animation) => Animation, label?: Key) {
  return commit(
    [v],
    () => new Map([[v.id, { ...v.clip, animation: fn(v.clip.animation ?? empty()) }]]),
    label
  )
}
export function jump(v: Visual, dir: Parameters<typeof navigate>[2], paths?: Field[]) {
  const n = navigate(
    v.clip.animation?.channels.filter((c) => !paths || paths.includes(c.field)) ?? [],
    local(v),
    dir
  )
  if (n !== undefined) program.seek(v.clip.startFrame + n)
}
export function convert(mode: Mode, center = false) {
  const v = current()
  if (v && ui().ids.length) change(v, (a) => interpolation(a, ui().ids, mode, center), 'motionCurve')
}
export function operate(
  action:
    'copy' | 'cut' | 'paste' | 'duplicate' | 'delete' | 'reverse' | 'fit' | 'first' | 'last' | 'compatible',
  amount = 1
) {
  const v = current()
  if (!v) return
  const { ids, field, clip } = ui()
  const rows = selectedMarks(v.clip.animation ?? empty(), ids)
  if (action === 'copy' || action === 'cut') {
    if (rows.length) set({ clip: structuredClone(rows) })
    if (action === 'copy') return
  }
  if (action === 'paste' || action === 'duplicate' || action === 'compatible') {
    let added: string[] = []
    if (
      change(v, (a) => {
        const r = paste(
          a,
          action === 'duplicate' ? rows : clip,
          action === 'duplicate' ? 1 + Math.max(...rows.map((r) => r.k.frame)) : local(v),
          v.clip.durationFrames,
          action === 'compatible' ? field : undefined
        )
        added = r.ids
        return r.a
      })
    )
      set({ ids: added })
  } else if (rows.length) {
    if (action === 'delete' || action === 'cut') {
      if (change(v, (a) => remove(a, ids))) set({ ids: [] })
    } else change(v, (a) => retime(a, ids, v.clip.durationFrames, action, amount))
  }
}
let abort: (() => void) | undefined
export function gesture(
  e: React.PointerEvent,
  v: Visual,
  compute: (e: PointerEvent) => Animation | undefined,
  finish: (e?: PointerEvent, a?: Animation) => void
) {
  if (e.button !== 0) return
  e.preventDefault()
  e.stopPropagation()
  abort?.()
  program.pause()
  const capture = e.currentTarget,
    ctrl = new AbortController(),
    opts = { signal: ctrl.signal, capture: true },
    pointer = e.pointerId
  capture.setPointerCapture(pointer)
  const original = useProjectStore.getState().project
  let raf = 0,
    event: PointerEvent | undefined,
    draft: Animation | undefined
  set({ issue: '', busy: true })
  function draw() {
    raf = 0
    if (!event) return
    try {
      draft = compute(event)
      set({ draft, issue: '' })
      if (draft) preview(new Map([[v.id, evaluateTransform(v.clip.transform, local(v), draft, v.src)]]))
    } catch (err) {
      draft = undefined
      error(err)
    }
    event = undefined
  }
  function end(ev?: PointerEvent) {
    ctrl.abort()
    abort = undefined
    cancelAnimationFrame(raf)
    if (ev) draw()
    if (capture.hasPointerCapture(pointer)) capture.releasePointerCapture(pointer)
    set({ draft: undefined, busy: false })
    finish(original === useProjectStore.getState().project ? ev : undefined, draft)
    preview()
  }
  abort = () => end()
  window.addEventListener(
    'pointermove',
    (x) => {
      if (pointer === x.pointerId) {
        event = x
        if (!raf) raf = requestAnimationFrame(draw)
      }
    },
    opts
  )
  window.addEventListener(
    'pointerup',
    (x) => {
      if (pointer === x.pointerId) end(x)
    },
    opts
  )
  window.addEventListener('blur', abort, opts)
  window.addEventListener('pointercancel', abort, opts)
  capture.addEventListener('lostpointercapture', abort, opts)
}
export function toggleView(view: 'graph' | 'lanes') {
  if (current()) set({ view: ui().view === view ? 'closed' : view, speed: false })
}
export function motionKeys(e: KeyboardEvent) {
  const s = ui()
  if (abort && e.key === 'Escape') {
    abort()
    e.preventDefault()
    return true
  }
  if (
    !(e.target instanceof Element) ||
    useWorkspaceStore.getState().dialog ||
    useTools.getState().dialog ||
    e.target.closest('input,textarea,select,[contenteditable=true],[role=menu],dialog')
  )
    return false
  if (e.ctrlKey && e.code === 'KeyU' && current()) {
    toggleView('lanes')
    e.preventDefault()
    return true
  }
  const panel = e.target.closest('.motionPanel,.motionControl,.motionTab,.motionPath')
  if (!panel && !(s.ids.length && e.target.closest('#timeline .motionCapture'))) return false
  const v = current()
  if (!v) return false
  const code = e.code
  if (code === 'Escape') set({ ids: [], issue: '' })
  else if (code === 'Delete' || code === 'Backspace') operate('delete')
  else if (e.ctrlKey && code === 'KeyA')
    set({ ids: v.clip.animation?.channels.flatMap((c) => c.keys.map((k) => k.id)) ?? [] })
  else if (e.ctrlKey && !e.altKey && !e.shiftKey && ['KeyC', 'KeyX', 'KeyV', 'KeyD'].includes(code))
    operate(code === 'KeyC' ? 'copy' : code === 'KeyV' ? 'paste' : code === 'KeyD' ? 'duplicate' : 'cut')
  else if (code === 'F9') convert(e.shiftKey ? (e.ctrlKey ? 'ease-out' : 'ease-in') : 'ease-in-out', true)
  else if (e.altKey && ['ArrowLeft', 'ArrowRight'].includes(code))
    jump(v, code === 'ArrowLeft' ? 'prev' : 'next', get(v.clip.animation, s.field) ? [s.field] : undefined)
  else return false
  e.preventDefault()
  return true
}
useSelectionStore.subscribe((a, b) => {
  if (a.clipId !== b.clipId) {
    abort?.()
    set({ ids: [], issue: '', hidden: [], draft: undefined })
  }
})
useProjectStore.subscribe((a, b) => {
  if (a.project !== b.project) abort?.()
  if (a.project.id !== b.project.id || a.project.activeSequenceId !== b.project.activeSequenceId)
    set({ view: 'closed', ids: [], issue: '' })
})
