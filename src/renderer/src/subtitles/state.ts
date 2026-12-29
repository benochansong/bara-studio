import { content, primary } from '../../../shared/i18n/model'
import { create } from 'zustand'
import { active, sequenceSettings, type Project } from '../../../shared/project'
import { publish, useProjectStore as store, useWorkspaceStore } from '../stores/editor'
import {
  getBook,
  freshTrack,
  uuid,
  book,
  makeCue,
  type Track,
  type Cue,
  type Book
} from '../../../shared/subtitles/model'
import { mergeCues, splitCue, retime } from '../../../shared/subtitles/timing'
import { checkCollisions, patchTrack, replaceCues, timingEdit } from '../../../shared/subtitles/edit'
import { context, applySubtitlePlan, type SubtitlePlan } from '../../../shared/subtitles/plan'
import { program } from '../preview/transport'
import { normal, type Speed, type Issue } from '../../../shared/subtitles/quality'
import type { Wave } from '../../../shared/subtitles/wave'
import { profile } from '../../../shared/subtitles/segment'
export const tabs = [
  'style',
  'auto',
  'timing',
  'words',
  'effects',
  'search',
  'tracks',
  'quality',
  'file'
] as const
export type Tab = (typeof tabs)[number]
export const initial = () => ({
  track: '',
  ids: [] as string[],
  tab: 'style' as Tab,
  clipboard: [] as Cue[],
  message: '',
  progress: 0,
  preview: undefined as Project | undefined,
  plan: undefined as SubtitlePlan | undefined,
  auto: true,
  linked: true,
  snap: true,
  guides: true,
  scope: 'current' as 'current' | 'selection' | 'track' | 'all',
  query: '',
  speaker: '',
  filter: 'all',
  cursor: 0,
  range: [0, 0] as [number, number],
  speed: normal as Speed,
  limits: profile(),
  issues: [] as Issue[],
  audio: 'A1',
  waves: [] as (Wave & { start: number; frames: number })[],
  quiet: [] as number[],
  db: -40,
  min: 0.35,
  zoom: 65,
  undoFocus: 0
})
export const useSub = create(initial)
export const set = useSub.setState,
  get = useSub.getState
export const current = () => store.getState().project
export const subtitlesFor = (p: Project) => {
  const seq = active(p)
  if (seq.captions) return seq.captions
  const b = getBook(seq)
  b.tracks[0] = freshTrack(seq.id, 1, primary(content(p).subtitleLanguage), 'S1')
  return b
}
export const data = () => subtitlesFor(current())
export const rate = () => sequenceSettings(current()).frameRate
export const selected = (b = data()) => b.tracks.find((t) => t.id === get().track) ?? b.tracks[0]
export const focus = (t = selected()) => t?.cues.find((c) => c.id === get().ids[0])
export function useBook() {
  const p = store((s) => s.project),
    seq = active(p),
    b = subtitlesFor(p),
    id = useSub((s) => s.track),
    ids = useSub((s) => s.ids)
  const t = b.tracks.find((t) => t.id === id) ?? b.tracks[0],
    c = t?.cues.find((c) => c.id === ids[0])
  return { p, b, t, c, r: sequenceSettings(p).frameRate, seq, ids }
}
const messages: Record<string, [string, string]> = {
  locked: ['Track or cue is locked', '잠긴 트랙 또는 자막입니다.'],
  overlap: ['Overlap. Move the cue or allow overlap.', '자막이 겹칩니다. 위치를 옮기거나 겹침을 허용하세요.'],
  stale: ['Project changed. Regenerate the plan.', '프로젝트 변경 후 다시 생성하세요.'],
  timestamp: ['Check times and units.', '시작·종료 시간과 단위를 확인하세요.'],
  word: ['Review word positions and times.', '단어 위치와 시간을 확인하세요.'],
  merge: [
    'Select matching adjacent cues within one second.',
    '같은 화자와 서식으로 1초 이내 인접한 자막을 선택하세요.'
  ],
  short: ['Extend the range or reduce minimum time or pause.', '구간을 늘리거나 최소 길이와 쉼을 줄이세요.'],
  empty: ['Nothing selected or no valid rows.', '선택한 항목이나 유효한 행이 없습니다.'],
  failed: [
    'Unable to read or save. Check the file and choose a new name.',
    '읽거나 저장하지 못했습니다. 파일을 확인하고 새 이름으로 저장하세요.'
  ],
  saved: ['Saved', '저장했습니다.'],
  invalid: ['Check values, selection and source.', '입력값, 선택 영역 및 원본을 확인하세요.'],
  query: [
    'Invalid or slow search. Simplify the pattern.',
    '검색식 오류 또는 시간 초과입니다. 식을 단순화하세요.'
  ],
  audio: ['Check the audio clip and FFmpeg.', '오디오 클립과 FFmpeg를 확인하세요.'],
  split: ['Choose an interior frame and text boundary.', '자막 안쪽 프레임과 글자 경계를 선택하세요.'],
  large: ['Input or output too large', '입력 또는 출력이 너무 큽니다.']
}
export const message = (k: string, l: (a: string, b: string) => string) =>
  l(...(messages[k] ?? messages.invalid))
export const fail = (e: unknown) =>
  set({
    message: typeof e === 'string' ? e : e instanceof Error && e.message in messages ? e.message : 'invalid'
  })
export function attempt<T>(fn: () => T) {
  try {
    return fn()
  } catch (e) {
    fail(e)
  }
}
export const cancel = () => set({ preview: undefined, plan: undefined, message: '', progress: 0 })
export const atBook = (p: Project, b: Book): Project => ({
  ...p,
  sequences: p.sequences.map((s) => (s.id === p.activeSequenceId ? { ...s, captions: b } : s))
})
export function edit(b: Book, key?: string, ids?: string[]) {
  return attempt(() => {
    const p = current()
    checkCollisions(b, data())
    if (!book.safeParse(b).success || !b.tracks.length) throw Error('invalid')
    const ok = publish(
      { ...atBook(p, b), updatedAt: new Date().toISOString() },
      {
        type: 'project',
        label: 'captionEdit',
        mergeKey: key ? 'subtitle/' + key : undefined,
        count: ids?.length
      }
    )
    if (ok) {
      cancel()
      set({ issues: [], ...(ids ? { ids } : {}) })
    }
    return ok
  })
}
export function trackEdit(delta: Partial<Track>, key?: string, unlock = false) {
  const b = data(),
    t = selected(b)
  if (!t || (t.locked && !unlock)) return fail('locked')
  return edit(patchTrack(b, { ...t, ...delta }), key)
}
export function change(c: Cue, v: Partial<Cue>, key?: string) {
  const t = selected()
  if (t.locked || (c.locked && v.locked === undefined)) return fail('locked')
  if (v.locked === false)
    return trackEdit({ cues: t.cues.map((a) => (a.id === c.id ? { ...a, locked: false } : a)) })
  return edit(replaceCues(data(), [{ ...c, ...v }]), key ? c.id + '/' + key : undefined)
}
export function pick(c: Cue, multi = false, jump = true) {
  const ids = get().ids
  set({
    track: c.trackId,
    ids: multi ? (ids.includes(c.id) ? ids.filter((id) => id !== c.id) : [c.id, ...ids]) : [c.id],
    message: '',
    cursor: 0,
    range: [0, 0]
  })
  if (jump) {
    program.pause()
    program.seek(c.startFrame)
  }
}
export function openTrack(t: Track) {
  cancel()
  set({
    track: t.id,
    ids: t.cues.length ? [t.cues[0].id] : [],
    query: '',
    speaker: '',
    filter: 'all',
    range: [0, 0]
  })
}
export const chosen = (t = selected()) => {
  const ids = new Set(get().ids)
  return t.locked ? [] : t.cues.filter((c) => ids.has(c.id) && !c.locked)
}
export function move(list: Cue[]) {
  return attempt(() => edit(timingEdit(data(), rate(), list, get().linked)))
}
export function add() {
  const t = selected(),
    n = program.get().frame
  if (t.locked) return fail('locked')
  const right = t.cues.find((c) => c.startFrame > n)?.startFrame ?? Infinity
  const c = makeCue(t.id, '', n, Math.min(right, n + Math.round((3 * rate().num) / rate().den)))
  if (edit(replaceCues(data(), [c]))) {
    pick(c)
    set({ undoFocus: get().undoFocus + 1 })
  }
}
export function remove() {
  const v = chosen()
  if (!v.length) return fail('locked')
  edit(
    replaceCues(
      data(),
      [],
      v.map((c) => c.id)
    ),
    undefined,
    []
  )
}
export function copyCue(paste = false) {
  const t = selected(),
    items = paste ? get().clipboard : chosen()
  if (t.locked || !items.length) return fail('empty')
  const at = paste ? program.get().frame : Math.max(...items.map((v) => v.endFrame))
  const delta = at - Math.min(...items.map((c) => c.startFrame))
  attempt(() => {
    const copies = items.map((c) => ({
      ...retime(c, rate(), c.startFrame + delta, c.endFrame + delta),
      id: uuid(),
      trackId: t.id,
      linkedCueIds: undefined,
      audioId: undefined,
      original: undefined
    }))
    if (edit(replaceCues(data(), copies))) pick(copies[0])
  })
}
export function split(mode = 'playhead', v = 0) {
  const c = focus()
  if (!c || c.locked || selected().locked) return fail('locked')
  attempt(() => {
    const start = c.startFrame,
      end = c.endFrame,
      cursor =
        mode === 'cursor'
          ? get().cursor
          : mode === 'sentence'
            ? (c.text.match(/[.?!。！？]/)?.index ?? -1) + 1
            : mode === 'word'
              ? c.wordTimings?.[v]?.characterStart
              : undefined
    const at =
      mode === 'duration'
        ? start + v
        : mode === 'word'
          ? Math.round(((c.wordTimings?.[v]?.startTime ?? 0) * rate().num) / rate().den)
          : cursor !== undefined
            ? Math.round(start + ((end - start) * cursor) / Math.max(1, c.text.length))
            : program.get().frame
    const [a, b] = splitCue(c, rate(), at, cursor)
    const prev = data(),
      related = prev.tracks.flatMap((t) =>
        t.locked
          ? []
          : t.cues
              .filter((x) => x.linkedCueIds?.includes(c.id) && !x.locked)
              .map((x) => ({ ...x, linkedCueIds: [...x.linkedCueIds!, b.id] }))
      )
    if (edit(replaceCues(prev, [a, b, ...related]))) pick(b)
  })
}
export function merge(mode = 'selected') {
  const t = selected(),
    c = focus()
  if (!c || c.locked || t.locked) return fail('locked')
  attempt(() => {
    const i = t.cues.indexOf(c)
    const list =
      mode === 'selected'
        ? chosen()
        : mode === 'previous'
          ? t.cues.slice(Math.max(0, i - 1), i + 1)
          : t.cues.slice(i, i + 2)
    const result = mergeCues(list, rate())
    const del = list.slice(1).map((c) => c.id)
    const b = data(),
      related = b.tracks.flatMap((t) =>
        t.locked
          ? []
          : t.cues
              .filter((x) => !x.locked && x.linkedCueIds?.some((id) => del.includes(id)))
              .map((x) => ({ ...x, linkedCueIds: [...new Set([...(x.linkedCueIds ?? []), result.id])] }))
      )
    if (edit(replaceCues(b, [result, ...related], del))) pick(result)
  })
}
export function apply() {
  const p = get().plan
  if (!p) return
  attempt(() => {
    const b = applySubtitlePlan(context(current(), store.getState().revision), p)
    if (edit(b)) {
      pick(p.generatedCues[0])
      set({ tab: 'style' })
    }
  })
}
export function keys(e: KeyboardEvent) {
  if (
    useWorkspaceStore.getState().space !== 'captions' ||
    useWorkspaceStore.getState().dialog ||
    useWorkspaceStore.getState().fullscreenPreview ||
    e.isComposing ||
    e.keyCode === 229
  )
    return false
  if (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable=true]'))
    return false
  if (e.key === 'Escape') {
    if (get().plan) cancel()
    else return false
  } else if (e.ctrlKey && e.code === 'Enter') add()
  else if (e.key === 'Enter' && focus() && !(e.target instanceof Element && e.target.closest('button'))) {
    set({ undoFocus: get().undoFocus + 1 })
  } else if (e.ctrlKey && e.shiftKey && e.code === 'KeyK') split()
  else if (e.ctrlKey && e.shiftKey && e.code === 'KeyM') merge()
  else if (e.ctrlKey && ['KeyH', 'KeyF'].includes(e.code)) {
    set({ tab: 'search' })
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[data-cue-find]')?.focus())
  } else if (e.ctrlKey && e.code === 'KeyC') set({ clipboard: chosen() })
  else if (e.ctrlKey && e.code === 'KeyV') copyCue(true)
  else if (e.key === 'Delete') remove()
  else if (e.altKey && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
    const t = selected(),
      i = t.cues.findIndex((c) => c.id === get().ids[0]),
      c = t.cues[i + (e.key === 'ArrowUp' ? -1 : 1)]
    if (c) pick(c)
  } else return false
  e.preventDefault()
  return true
}
store.subscribe((s, old) => {
  if (s.project.id !== old.project.id || s.project.activeSequenceId !== old.project.activeSequenceId)
    set(initial())
  else if (s.revision !== old.revision) {
    cancel()
    set({ issues: [] })
  }
})
useWorkspaceStore.subscribe((s, b) => {
  if (s.space !== b.space) cancel()
})
