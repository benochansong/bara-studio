import { create } from 'zustand'
import { active, projectSchema, sequenceSettings, type Project } from '../../../shared/project'
import {
  applyTitlePlan,
  createTitlePlan,
  previewTitlePlan,
  type TitlePlan,
  type Options,
  type Row
} from '../../../shared/titles/plan'
import { face, styled, type Title, type Face, type Kit } from '../../../shared/titles/model'
import { template, brands, brandFace } from '../../../shared/titles/templates'
import { layout, resetLayout } from '../../../shared/titles/layout'
import { reconcile } from '../../../shared/transitions/timing'
import {
  publish,
  useProjectStore as store,
  useSelectionStore as selection,
  useWorkspaceStore
} from '../stores/editor'
import { useLayoutStore } from '../stores/preferences'
import { useLibrary } from '../features/media'
import { close as closeFX } from '../transitions/state'
import { setCamera, clear as clearCamera } from '../camera/state'
import { program } from '../preview/transport'
import { useHistoryUI } from '../history/actions'
import type { Key } from '../i18n'
export const project = () => store.getState().project
export const current = () => active(project())
export const rate = () => {
  const r = sequenceSettings(project()).frameRate
  return r.num / r.den
}
export const prefs = (p = project()): Kit => p.kits ?? { brands, colors: [], saved: [] }
export const titles = (p: Project) =>
  active(p)
    .tracks.flatMap((t) => t.clips)
    .filter((c): c is Title => c.type === 'text')
export const chosen = (p = project()) => titles(p).find((c) => c.id === selection.getState().clipId)
export const blocked = (c: Title, p = project()) =>
  !!(c.text.design?.locked || active(p).tracks.find((t) => t.id === c.trackId)?.locked)
export function load(key: string): string[] {
  try {
    const a = JSON.parse(localStorage.getItem('bara.title.' + key) ?? '[]')
    return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}
export function save(key: string, values: string[]) {
  try {
    localStorage.setItem('bara.title.' + key, JSON.stringify(values))
  } catch {
    return
  }
}
export const useTitles = create(() => ({
  open: false,
  tool: false,
  point: false,
  guides: true,
  customX: 0.5,
  customY: 0.5,
  grid: false,
  tab: 'style' as 'style' | 'graphics' | 'motion' | 'batch' | 'kit' | 'transform',
  edit: undefined as Title | undefined,
  range: [0, 0] as [number, number],
  base: undefined as Project | undefined,
  preview: undefined as Project | undefined,
  plan: undefined as TitlePlan | undefined,
  warning: '' as Key | '',
  drag: undefined as Face | undefined,
  fonts: [] as string[],
  imported: [] as string[],
  recent: load('recent'),
  favorites: load('favorites'),
  clipboard: [] as Title[],
  back: [] as Title[],
  forward: [] as Title[]
}))
export const set = useTitles.setState,
  get = useTitles.getState
export const warn = (warning: Key = 'titleInvalid') => set({ warning })
export const reset = () =>
  set({
    edit: undefined,
    preview: undefined,
    plan: undefined,
    warning: '',
    point: false,
    base: undefined,
    back: [],
    forward: [],
    range: [0, 0],
    drag: undefined
  })
export function close() {
  reset()
  set({ open: false, tool: false })
}
export async function fonts() {
  const res = await window.studio!.titleAssets('fonts')
  if (typeof res !== 'string' && 'fonts' in res) set({ fonts: res.fonts })
}
export async function importFont() {
  const res = await window.studio!.titleAssets('font')
  if (res === 'cancelled') return
  if (typeof res === 'string' || !('bytes' in res)) {
    warn('fontIssue')
    return
  }
  try {
    const font = new FontFace(res.name, new Uint8Array(res.bytes))
    await font.load()
    document.fonts.add(font)
    resetLayout()
    set({ imported: [...new Set([res.name, ...get().imported])] })
    await fonts()
    return res.name
  } catch {
    warn('fontIssue')
  }
}
export function show(tab: ReturnType<typeof get>['tab'] = 'style') {
  closeFX()
  clearCamera()
  setCamera({ editing: false })
  useHistoryUI.setState({ shown: false })
  useLibrary.setState({ source: false })
  useLayoutStore.setState({ right: true, left: true })
  if (!get().fonts.length) void fonts()
  if (!get().edit) reset()
  set({ open: true, tab, tool: false })
}
export function select(ids: string[]) {
  const clipId = ids.at(-1) ?? null
  selection.setState({
    clipIds: ids,
    clipId,
    anchor: clipId,
    trackIds: [
      ...new Set(
        titles(project())
          .filter((c) => ids.includes(c.id))
          .map((c) => c.trackId)
      )
    ]
  })
}
export function commit(next: Project, mergeKey?: string, batch = false, ids?: string[]) {
  if (!projectSchema.safeParse(next).success) {
    warn()
    return false
  }
  const after = ids
    ? {
        mediaId: null,
        folderId: null,
        clipIds: ids,
        clipId: ids[0],
        anchor: ids[0],
        trackIds: [
          ...new Set(
            titles(next)
              .filter((t) => ids.includes(t.id))
              .map((c) => c.trackId)
          )
        ]
      }
    : undefined
  const ok = publish(
    { ...next, updatedAt: new Date().toISOString() },
    { type: 'transform', label: batch ? 'titleBatch' : 'titleEdit', mergeKey, count: ids?.length },
    after
  )
  if (ok) {
    reset()
    if (after) selection.setState(after)
  } else warn()
  return ok
}
export function change(p: Project, list: Title[], unlock = false) {
  const map = new Map(list.map((c) => [c.id, c]))
  return {
    ...p,
    sequences: p.sequences.map((s) =>
      s !== active(p)
        ? s
        : {
            ...s,
            tracks: s.tracks.map((t) =>
              t.locked || !t.clips.some((c) => map.has(c.id))
                ? t
                : {
                    ...t,
                    clips: t.clips.map((c) =>
                      c.type === 'text' && (unlock || !c.text.design?.locked) ? (map.get(c.id) ?? c) : c
                    )
                  }
            )
          }
    )
  }
}
export function update(c: Title, key?: string, unlock = false) {
  const s = get(),
    next = change(s.base ?? project(), [c], unlock)
  if (s.edit) {
    set({ edit: c, preview: next, back: [...s.back.slice(-79), s.edit], forward: [] })
    return
  }
  commit(next, key ? 'title/' + c.id + '/' + key : undefined)
}
export function begin(c: Title) {
  if (blocked(c)) return
  program.pause()
  select([c.id])
  show()
  const base = project()
  set({ base, edit: c, range: [0, c.text.value.length], preview: base })
}
export function finish() {
  const { base, edit } = get()
  if (!edit || !base) return
  if (base !== project()) {
    reset()
    return
  }
  if (!styled.safeParse(edit.text).success) {
    warn()
    return
  }
  if (commit(change(base, [edit]))) set({ tool: false })
}
export function undoText(reverse = false) {
  const { back, forward, edit, base } = get(),
    src = reverse ? forward : back
  if (!edit || !src.length || !base) return
  const c = src.at(-1)!
  set({
    edit: c,
    preview: change(base, [c]),
    back: reverse ? [...back, edit] : back.slice(0, -1),
    forward: reverse ? forward.slice(0, -1) : [...forward, edit]
  })
}
export function draft(data: Row[], options: Options, manual?: Face) {
  reset()
  const { project: p, revision } = store.getState()
  const s = sequenceSettings(p),
    ctx = document.createElement('canvas').getContext('2d')!
  try {
    const plan = createTitlePlan(p, revision, data, options, (f) => [
      ...(layout(ctx, f, s).overflow ? ['overflow'] : []),
      ...(get().fonts.length && !get().fonts.includes(f.font) ? ['font'] : [])
    ])
    if (!plan.validationResult) {
      set({ plan, warning: 'titleBlocked' })
      return
    }
    if (manual) {
      const c = plan.generatedTitles[0]
      if (c.type === 'text') c.text = manual
    }
    const preview = previewTitlePlan(p, revision, plan)
    set({ preview, plan })
    program.pause()
    requestAnimationFrame(() => {
      if (get().preview === preview)
        program.seek(
          plan.generatedTitles[0].startFrame + Math.floor(plan.generatedTitles[0].durationFrames * 0.5)
        )
    })
    return plan
  } catch {
    warn()
  }
}
export function apply() {
  const { plan } = get()
  if (!plan) return
  try {
    const p = applyTitlePlan(project(), store.getState().revision, plan)
    const c = plan.generatedTitles[0]
    if (
      commit(
        p,
        undefined,
        true,
        plan.generatedTitles.map((c) => c.id)
      )
    ) {
      set({ tab: 'style', tool: false })
      requestAnimationFrame(() => program.seek(c.startFrame + Math.floor(c.durationFrames * 0.5)))
      return c as Title
    }
  } catch {
    warn()
  }
}
export function add(input?: Face, at = program.get().frame, track?: string, edit = false) {
  if (get().edit) finish()
  show()
  const kit = prefs(),
    brand = kit.brands.find((b) => b.id === kit.defaultId)
  let f = input ?? template(brand?.title ?? 1, 'BARA STUDIO', rate())
  if (!input && brand) f = brandFace(f, brand, true)
  if (!input) {
    delete f.design.entrance
    delete f.design.emphasis
    delete f.design.exit
  }
  const duration = Math.round(
    rate() * (f.design.template >= 71 ? 3 : f.design.graphic.kind === 'lower' ? 6 : 5)
  )
  if (!draft([{ title: f.value || 'Title' }], { start: at, duration, track, template: f.design.template }, f))
    return
  const added = apply()
  if (added) {
    const id = String(f.design.template),
      recent = [id, ...get().recent.filter((x) => x !== id)].slice(0, 16)
    set({ recent })
    save('recent', recent)
    if (edit) begin(added)
  }
  return added
}
export function duplicate(list: Title[], at?: number) {
  if (!list.length) return
  const p = project(),
    s = active(p),
    offset = at ?? Math.max(...list.map((c) => c.startFrame + c.durationFrames)),
    first = Math.min(...list.map((c) => c.startFrame))
  const copies = list.map((c) => ({
    ...structuredClone(c),
    id: crypto.randomUUID(),
    startFrame: c.startFrame - first + offset,
    text: { ...c.text, design: { ...face(c.text).design, group: undefined, locked: false } }
  }))
  const tracks = s.tracks.map((t) => ({ ...t, clips: [...t.clips] }))
  for (const c of copies) {
    const tr = tracks.find((t) => t.id === c.trackId)
    if (
      !tr ||
      tr.locked ||
      tr.clips.some(
        (a) =>
          a.startFrame < c.startFrame + c.durationFrames && a.startFrame + a.durationFrames > c.startFrame
      )
    ) {
      warn('titleBlocked')
      return
    }
    tr.clips.push(c)
    tr.clips.sort((a, b) => a.startFrame - b.startFrame)
  }
  if (
    commit(
      reconcile({ ...p, sequences: p.sequences.map((v) => (v === s ? { ...s, tracks } : v)) }),
      undefined,
      false,
      copies.map((c) => c.id)
    )
  )
    requestAnimationFrame(() => program.seek(offset))
}
export function titleKeys(e: KeyboardEvent) {
  if (
    useWorkspaceStore.getState().dialog ||
    useWorkspaceStore.getState().fullscreenPreview ||
    !(e.target instanceof Element)
  )
    return false
  if (get().edit) {
    if (e.isComposing || e.keyCode === 229 || e.target.closest('[data-title-editor]')) return true
    if (e.ctrlKey && e.key === 'Enter') {
      finish()
      e.preventDefault()
    }
    if (e.key === 'Escape') {
      reset()
      e.preventDefault()
    }
    return true
  }
  if (e.target.closest('input,textarea,select,[contenteditable=true],[role=menu]')) return false
  if (e.code === 'KeyT' && !e.altKey && !e.shiftKey && useWorkspaceStore.getState().space === 'edit') {
    if (!e.repeat) {
      if (e.ctrlKey) add(undefined, undefined, undefined, true)
      else {
        show()
        set({ tool: true })
      }
    }
  } else if (get().open && e.key === 'Escape') {
    if (get().tool) set({ tool: false })
    else if (get().plan || get().point || get().drag) reset()
    else close()
  } else if (get().open && e.ctrlKey && !e.shiftKey && e.code === 'KeyC' && chosen()) {
    set({ clipboard: titles(project()).filter((c) => selection.getState().clipIds.includes(c.id)) })
  } else if (get().open && e.ctrlKey && e.code === 'KeyV' && get().clipboard.length)
    duplicate(get().clipboard, program.get().frame)
  else return false
  e.preventDefault()
  return true
}
store.subscribe((s, b) => {
  if (s.project.id !== b.project.id || s.project.activeSequenceId !== b.project.activeSequenceId) close()
  else if (s.revision !== b.revision && get().preview) reset()
})
useWorkspaceStore.subscribe((s, b) => {
  if (s.space !== b.space) close()
})
selection.subscribe((s, b) => {
  if (s.clipId === b.clipId) return
  const c = chosen()
  if (c) {
    if (!get().edit) show(c.text.design ? 'style' : 'transform')
  } else if (s.clipId && get().open) close()
})
