import { create } from 'zustand'
import { active, type Project } from '../../../shared/project'
import { type Recipe, type Transition } from '../../../shared/transitions/model'
import {
  cuts,
  keyOf,
  replace,
  place,
  rate,
  measure,
  checkLinks,
  type Cut
} from '../../../shared/transitions/timing'
import { standard, settings } from '../../../shared/transitions/registry'
import {
  applyTransitionPlan,
  previewTransitionPlan,
  type TransitionPlan
} from '../../../shared/transitions/plan'
import { publish, useProjectStore, useSelectionStore, useWorkspaceStore } from '../stores/editor'
import { useHistoryUI } from '../history/actions'
import { useLibrary } from '../features/media'
import { program } from '../preview/transport'
import { clear as clearCamera, setCamera } from '../camera/state'
import { useLayoutStore } from '../stores/preferences'
import type { Key } from '../i18n'
function load(key: string) {
  try {
    return JSON.parse(localStorage.getItem('bara.transitions.' + key) ?? '[]').filter(
      (v: number) => Number.isInteger(v) && v > 0 && v <= 60
    ) as number[]
  } catch {
    return []
  }
}
export const useFX = create(() => ({
  batch: false,
  open: false,
  key: '',
  preview: undefined as Project | undefined,
  plan: undefined as TransitionPlan | undefined,
  clipboard: undefined as Recipe | undefined,
  issue: '' as '' | Key,
  progress: -1,
  compare: false,
  drag: undefined as { recipe: Recipe; move?: string } | undefined,
  over: '',
  requested: undefined as Recipe | undefined,
  recent: load('recent'),
  favorites: load('favorites'),
  defaultId: load('defaultId')[0] ?? 1
}))
export const set = useFX.setState,
  get = useFX.getState,
  store = useProjectStore.getState
export function save(key: 'recent' | 'favorites' | 'defaultId', list: number[]) {
  if (key === 'defaultId') set({ defaultId: list[0] })
  else set({ [key]: list })
  try {
    localStorage.setItem('bara.transitions.' + key, JSON.stringify(list))
  } catch {
    return
  }
}
let isolation: ReturnType<typeof program.get>['work']
export function clear() {
  if (isolation && program.get().work === isolation) {
    program.pause()
    program.set({ work: null })
  }
  isolation = null
  if (get().compare || get().preview) program.pause()
  set({
    preview: undefined,
    plan: undefined,
    progress: -1,
    issue: '',
    compare: false,
    drag: undefined,
    over: '',
    requested: undefined
  })
}
export function close() {
  clear()
  set({ open: false, key: '' })
}
export function problem(key: Key = 'transitionInvalid') {
  set({ issue: key })
}
export function show(c?: Cut) {
  clear()
  clearCamera()
  setCamera({ editing: false })
  useHistoryUI.setState({ shown: false })
  useLibrary.setState({ source: false })
  useLayoutStore.setState({ right: true })
  set({ open: true, batch: false, key: c?.key ?? '' })
}
export function findCut(id = 1) {
  const { project: p } = store(),
    s = active(p),
    all = cuts(s, true),
    { clipId, clipIds } = useSelectionStore.getState()
  const now = program.get().frame
  const current = all.find((c) => c.key === get().key)
  if (
    current &&
    ((current.into && current.out && id !== 9 && id !== 10) ||
      (id === 9 && !current.out) ||
      (id === 10 && !current.into))
  )
    return current
  const pool = all.filter((c) => (id === 9 ? !c.out : id === 10 ? !c.into : c.out && c.into))
  const score = (c: Cut) =>
    Math.abs(c.frame - now) + (clipIds.length && c.out?.id !== clipId && c.into?.id !== clipId ? 1e8 : 0)
  return pool.sort((a, b) => score(a) - score(b))[0]
}
export function commit(next: Project, batch = false) {
  if (!checkLinks(next)) {
    problem()
    return false
  }
  const ok = publish(
    { ...next, updatedAt: new Date().toISOString() },
    {
      type: 'transform',
      label: batch ? 'transitionBatch' : 'transitionEdit',
      count: batch ? get().plan?.generatedTransitions.length : 1
    }
  )
  if (ok) clear()
  else problem()
  return !!ok
}
export function draft(c: Cut, r: Recipe, move?: string, final = false) {
  const { project: p } = store(),
    s = active(p),
    list = s.transitions ?? [],
    old = list.find((t) => keyOf(t) === c.key)
  const moving = list.find((t) => t.id === move)
  if (
    c.track.locked ||
    moving?.locked ||
    old?.locked ||
    (moving && s.tracks.find((t) => t.id === moving.trackId)?.locked)
  ) {
    problem('trackLocked')
    return
  }
  if ((move && old && old.id !== move) || (!c.out?.enabled && c.out) || (!c.into?.enabled && c.into)) {
    problem('transitionRange')
    return
  }
  const others = list.filter((t) => t !== old && t !== moving)
  set({
    open: true,
    key: c.key,
    requested: r,
    issue: '',
    compare: false,
    plan: undefined,
    preview: undefined
  })
  try {
    const t = place(p, c, r, others, moving?.id ?? old?.id)
    const next = replace(p, [...others, { ...t, enabled: (moving ?? old)?.enabled ?? true }])
    const short = t.durationFrames !== r.durationFrames
    set({ preview: next, issue: short ? 'transitionRange' : '' })
    if (final && !short) apply()
  } catch {
    problem('transitionRange')
  }
}
export function selectCut(c: Cut) {
  show(c)
  const t = active(store().project).transitions?.find((t) => keyOf(t) === c.key)
  program.seek(t ? Math.floor((t.startFrame + t.endFrame - 1) / 2) : Math.max(0, c.frame - 1))
}
export function choose(id: number, r?: Recipe, final = false) {
  const c = findCut(id)
  if (!c) {
    show()
    problem('transitionRange')
    return
  }
  selectCut(c)
  draft(c, r ?? standard(id, rate(store().project)), undefined, final)
}
export function patch(t: Transition, change: Partial<Pick<Transition, 'enabled' | 'locked'>> | null) {
  const p = store().project,
    s = active(p),
    list = s.transitions ?? []
  if (s.tracks.find((a) => a.id === t.trackId)?.locked || (t.locked && change?.locked !== false)) {
    problem('trackLocked')
    return
  }
  commit(
    replace(
      p,
      list.flatMap((a) => (a.id !== t.id ? [a] : change ? [{ ...a, ...change }] : []))
    )
  )
}
export function previewBatch(plan: TransitionPlan) {
  const { project, revision } = store()
  set({
    plan,
    preview: previewTransitionPlan(project, revision, plan),
    compare: false,
    progress: -1,
    issue: '',
    requested: undefined
  })
}
export function apply() {
  const { plan, preview, key } = get(),
    { project, revision } = store()
  if (!preview) return
  try {
    const next = plan ? applyTransitionPlan(project, revision, plan) : preview
    const t = active(next).transitions?.find((v) => keyOf(v) === key)
    if (commit(next, !!plan) && !plan && t)
      save('recent', [t.presetId, ...get().recent.filter((i) => i !== t.presetId)].slice(0, 12))
  } catch {
    problem()
  }
}
export function isolate(t: Transition, loop = false) {
  program.pause()
  program.seek(t.startFrame)
  isolation = { startFrame: t.startFrame, endFrameExclusive: t.endFrame, repeat: loop }
  program.set({ work: isolation })
  program.play()
}
export function transitionKeys(e: KeyboardEvent) {
  const { open, key } = get()
  if (
    useWorkspaceStore.getState().dialog ||
    !(e.target instanceof Element) ||
    e.target.closest('input,textarea,select,[contenteditable=true],[role=menu]')
  )
    return false
  if (e.ctrlKey && e.code === 'KeyD' && !e.shiftKey && !e.altKey && e.target.closest('#timeline,[data-fx]')) {
    choose(get().defaultId, undefined, true)
  } else if (!open) return false
  else {
    const t = active(store().project).transitions?.find((t) => keyOf(t) === key)
    if (e.key === 'Escape') {
      program.pause()
      program.set({ work: null })
      if (get().preview || get().progress >= 0 || get().drag || get().requested) clear()
      else close()
    } else if (e.key === 'Delete' && t) patch(t, null)
    else if (e.ctrlKey && e.code === 'KeyC' && t) set({ clipboard: settings(t) })
    else if (e.ctrlKey && e.code === 'KeyV' && get().clipboard)
      choose(get().clipboard!.presetId, get().clipboard, true)
    else return false
  }
  e.preventDefault()
  return true
}
useWorkspaceStore.subscribe((s, b) => {
  if (s.space !== b.space) close()
})
useProjectStore.subscribe((s, b) => {
  if (s.project.id !== b.project.id || s.project.activeSequenceId !== b.project.activeSequenceId) close()
  else if (s.revision !== b.revision) clear()
})
useSelectionStore.subscribe((s, b) => {
  if (s.clipId !== b.clipId && get().open) close()
})
export function resize(t: Transition, delta: number) {
  const c = cuts(active(store().project), true).find((c) => c.key === keyOf(t))
  if (!c) return
  const r = {
    ...settings(t),
    durationFrames: Math.max(1, t.durationFrames + delta * (t.alignment === 'center' ? 2 : 1))
  }
  if (measure(store().project, c, r).duration) draft(c, r)
}
