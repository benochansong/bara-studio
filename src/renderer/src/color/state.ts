import { create } from 'zustand'
import { active, type Project } from '../../../shared/project'
import {
  publish,
  useProjectStore as store,
  useWorkspaceStore,
  useSelectionStore as selection,
  endGesture,
  frameLimit
} from '../stores/editor'
import { program } from '../preview/transport'
import { visual, applyColorPlan, type ColorPlan } from '../../../shared/color/plan'
import {
  uid,
  freshGrade,
  emptyLibrary,
  grade,
  adjustment,
  library,
  type Grade,
  type Adjustment,
  type Library,
  type hueGroups
} from '../../../shared/color/model'
import { rebaseGrades, at } from '../../../shared/color/curves'
import type { Mode } from '../../../shared/animation/model'
import type { sample } from '../../../shared/color/analysis'
import { clamp } from '../../../shared/color/space'
import { session } from './runtime'
export const initial = () => ({
  layer: '',
  idx: 0,
  tab: 'basic',
  page: 'looks',
  matchRef: false,
  mode: 'linear' as Mode,
  group: 'red' as (typeof hueGroups)[number],
  view: 'after',
  filter: 'off',
  split: 0.5,
  zebra: 95,
  tool: 'off',
  size: 5,
  points: [] as ReturnType<typeof sample>[],
  ref: '',
  message: '',
  busy: 0,
  job: undefined as AbortController | undefined,
  plan: undefined as ColorPlan | undefined,
  preview: undefined as Project | undefined,
  clipboard: [] as Grade[],
  draft: false,
  gpu: false,
  region: { x: 0, y: 0, w: 1, h: 1 }
})
export const useColor = create(initial),
  get = useColor.getState,
  set = useColor.setState
export const project = () => store.getState().project
export const rev = () => store.getState().revision
const blank = emptyLibrary()
const base = freshGrade('blank')
const indexed = new WeakMap<Project, ReturnType<typeof visual>>()
function clipList(p: Project) {
  const cached = indexed.get(p)
  if (cached) return cached
  const list = visual(p)
  indexed.set(p, list)
  return list
}
function context(p: Project, frame: number, ids: string[], s: ReturnType<typeof initial>) {
  const seq = active(p),
    all = clipList(p),
    sel =
      all.find(({ c }) => c.id === ids[0]) ??
      all.find(({ c }) => c.startFrame <= frame && c.startFrame + c.durationFrames > frame) ??
      all[0]
  const c = sel?.c,
    t = sel?.t,
    a = seq.adjustments?.find((x) => x.id === s.layer),
    lib = p.colors ?? blank
  const id = a?.id ?? c?.id,
    start = a?.start ?? c?.startFrame ?? 0
  const n = clamp(frame - start, 0, (a ? a.end - a.start : (c?.durationFrames ?? 1)) - 1)
  const grades = (a ?? c)?.grades ?? [],
    i = clamp(s.idx, 0, Math.max(0, grades.length - 1))
  const raw = grades[i] ?? base,
    g = at(raw, n)
  const asset = p.mediaAssets.find((v) => v.id === c?.assetId)
  return {
    seq,
    p,
    frame,
    ids,
    all,
    c,
    t,
    a,
    lib,
    id,
    n,
    start,
    grades,
    i,
    raw,
    g,
    asset,
    ref: lib.refs.find((v) => v.id === s.ref) ?? lib.refs[0]
  }
}
export const now = () => context(project(), program.get().frame, selection.getState().clipIds, get())
export const useTarget = () =>
  context(
    store((s) => s.project),
    program.use((s) => s.frame),
    selection((s) => s.clipIds),
    useColor()
  )
export type Target = ReturnType<typeof context>
export function pick(id: string, multi = false, extend = false) {
  const { ids, all } = now(),
    c = all.find((x) => x.c.id === id)?.c
  if (!c) return
  let clipIds = multi ? (ids.includes(id) ? ids.filter((v) => v !== id) : [id, ...ids]) : [id]
  if (extend && ids.length) {
    const x = all.findIndex((v) => v.c.id === ids[0]),
      y = all.findIndex((v) => v.c.id === id)
    if (x >= 0) clipIds = all.slice(Math.min(x, y), Math.max(x, y) + 1).map((v) => v.c.id)
  }
  selection.setState({ clipIds, clipId: clipIds[0] ?? null })
  set({ layer: '', idx: 0 })
  program.seek(c.startFrame + Math.floor(c.durationFrames / 2))
}
export function cancel() {
  get().job?.abort()
  set({ job: undefined, plan: undefined, preview: undefined, busy: 0, message: '', tool: 'off' })
}
export function alertColor(e: unknown) {
  set({ message: e instanceof Error ? e.message : String(e) })
}
export function attempt(fn: () => unknown) {
  try {
    const x = fn()
    if (x instanceof Promise) void x.catch(alertColor)
  } catch (e) {
    alertColor(e)
  }
}
export function commit(p: Project, key?: string) {
  if (
    publish(
      { ...p, updatedAt: new Date().toISOString() },
      { type: 'project', label: 'colorEdit', mergeKey: key ? 'color/' + key : undefined }
    )
  ) {
    if (get().plan || get().job) cancel()
    else set({ message: '' })
    return true
  }
  return false
}
export function saveLib(update: Partial<Library>) {
  const { lib, p } = now()
  attempt(() => {
    const colors = { ...lib, ...update }
    library.parse(colors)
    const next = { ...p, colors }
    if (new TextEncoder().encode(JSON.stringify(next)).length > 16 * 1024 * 1024 - 1024) throw Error('large')
    commit(next)
  })
}
export function layers(next: Adjustment[], key?: string) {
  const { p, seq } = now()
  attempt(() => {
    commit(
      {
        ...p,
        sequences: p.sequences.map((s) =>
          s === seq ? { ...s, adjustments: next.map((v) => adjustment.parse(v)) } : s
        )
      },
      key
    )
  })
}
export function addLayer() {
  const { p, seq } = now(),
    id = uid()
  layers([
    ...(seq.adjustments ?? []),
    {
      id,
      name: 'Grade ' + ((seq.adjustments?.length ?? 0) + 1),
      enabled: true,
      tracks: [],
      start: 0,
      end: Math.max(1, frameLimit(p)),
      opacity: 100,
      grades: [freshGrade(id)]
    }
  ])
  set({ layer: id, idx: 0 })
}
export function replace(list: Grade[], key?: string, recent?: string) {
  const { p, seq, c, t, a, id, lib } = now()
  if (!id || (!a && t?.locked)) return alertColor('locked')
  if (list.length > 32) return alertColor('large')
  attempt(() => {
    const grades = list.map((v) => grade.parse({ ...v, clipId: id, id: v.id === base.id ? uid() : v.id }))
    const next = a
      ? { ...seq, adjustments: seq.adjustments!.map((v) => (v === a ? { ...a, grades } : v)) }
      : {
          ...seq,
          tracks: seq.tracks.map((v) =>
            v === t ? { ...v, clips: v.clips.map((x) => (x === c ? { ...x, grades } : x)) } : v
          )
        }
    commit(
      {
        ...p,
        colors: recent
          ? { ...lib, recent: [recent, ...lib.recent.filter((v) => v !== recent)].slice(0, 40) }
          : p.colors,
        sequences: p.sequences.map((s) => (s === seq ? next : s))
      },
      key ? id + '/' + get().idx + '/' + key : undefined
    )
  })
}
export function edit(change: Partial<Grade>, key?: string, recent?: string) {
  const { raw, grades, i } = now()
  const next = [...grades]
  next[i] = { ...raw, ...change }
  replace(next, key, recent)
}
export function apply(list: Grade[], recent?: string, append = false) {
  const { id, grades } = now()
  if (!id) return
  replace([...(append ? grades : []), ...rebaseGrades(list, id)!], undefined, recent)
  set({ idx: append ? grades.length : 0, view: 'after' })
}
export function accept() {
  const q = get().plan
  if (q) attempt(() => commit(applyColorPlan(project(), rev(), q)))
}
export function resetSelection() {
  const { p, seq, a, ids } = now()
  if (a || ids.length < 2) return replace([])
  const selected = new Set(ids)
  commit({
    ...p,
    sequences: p.sequences.map((s) =>
      s !== seq
        ? s
        : {
            ...s,
            tracks: s.tracks.map((t) =>
              t.locked || t.kind !== 'video'
                ? t
                : {
                    ...t,
                    clips: t.clips.map((c) =>
                      selected.has(c.id) && c.grades?.length ? { ...c, grades: undefined } : c
                    )
                  }
            )
          }
    )
  })
}
export function colorKeys(e: KeyboardEvent) {
  if (
    useWorkspaceStore.getState().dialog ||
    e.isComposing ||
    e.repeat ||
    (e.target instanceof HTMLElement &&
      e.target.closest('input,textarea,select,[contenteditable=true]') &&
      e.key !== 'Escape')
  )
    return false
  const k = e.key.toLowerCase()
  if (e.shiftKey && !e.ctrlKey && !e.altKey && k === 'c') useWorkspaceStore.setState({ space: 'grading' })
  else if (useWorkspaceStore.getState().space !== 'grading') return false
  else if (k === 'escape' && !useWorkspaceStore.getState().fullscreenPreview) {
    endGesture(true)
    cancel()
    set({ view: 'after', filter: 'off' })
  } else if (e.shiftKey && !e.ctrlKey && k === 'b')
    set({ view: get().view === 'before' ? 'after' : 'before' })
  else if (e.ctrlKey && e.altKey && k === 'c') set({ clipboard: now().grades })
  else if (e.ctrlKey && e.altKey && k === 'v' && get().clipboard.length) apply(get().clipboard)
  else if (e.ctrlKey && e.altKey && k === 'r') resetSelection()
  else return false
  e.preventDefault()
  return true
}
store.subscribe((s, b) => {
  if (s.project.id !== b.project.id || s.project.activeSequenceId !== b.project.activeSequenceId) {
    cancel()
    set(initial())
    session.gpu = session.draft = false
  } else if (s.revision !== b.revision && (get().plan || get().job)) {
    cancel()
    alertColor('stale')
  }
})
