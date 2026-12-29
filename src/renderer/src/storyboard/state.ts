import { content, primary } from '../../../shared/i18n/model'
import { create } from 'zustand'
import { active, sequenceSettings, type Project } from '../../../shared/project'
import { empty } from '../../../shared/ai/project'
import { type Settings, type Board, board, defaults, locked } from '../../../shared/storyboard/model'
import { generate } from '../../../shared/storyboard/generate'
import { analyze, restoreText } from '../../../shared/storyboard/source'
import { refreshPart, edit } from '../../../shared/storyboard/edit'
import { type scopes, type edits, type reorder, type views } from '../../../shared/storyboard/catalog'
import { enhance } from '../../../shared/storyboard/ai'
import { restore } from '../../../shared/storyboard/files'
import { parseFile } from '../../../shared/subtitles/formats'
import { freshTrack } from '../../../shared/subtitles/model'
import { deserialize } from '../../../shared/script/files'
import { useAI, call, run } from '../ai/state'
import { useProjectStore, publish } from '../stores/editor'

import { commit, bridge } from './bridge'
const store = useProjectStore.getState
type Proposal = {
  base: Project
  board: Board
  conflicts: string[]
  delta: number
  timeline?: ReturnType<typeof bridge>
}
function fresh() {
  const p = store().project,
    b = p.ai?.storyboard,
    d = p.ai?.writer?.draft
  const k = b?.settings ?? {
    ...defaults(
      'YouTube',
      d?.settings.target ?? 0,
      d?.settings.language ?? primary(content(p).scriptLanguage)
    ),
    input: d ? ('Writer' as const) : ('Direct' as const)
  }
  return {
    k,
    raw: b && k.input === 'Direct' ? restoreText(b) : '',
    ids: [] as string[],
    shot: 0,
    mode: 'Visuals' as (typeof reorder)[number],
    scope: 'Scene' as (typeof scopes)[number],
    filter: 'All',
    chapter: '',
    view: 'Compact' as (typeof views)[number],
    section: 'settings',
    model: '',
    error: '',
    busy: '',
    job: '',
    proposal: undefined as Proposal | undefined,
    info: '',
    playing: false,
    loop: false,
    frame: 0,
    show: false
  }
}
export const ui = create(fresh),
  set = ui.setState
export const settings = (v: Partial<Settings>) => set((s) => ({ k: { ...s.k, ...v } }))
export const saved = () => store().project.ai?.storyboard
export const shown = () => ui.getState().proposal?.board ?? saved()
const cache = new Map<string, string>()
let token = 0
export function cancel() {
  token++
  const job = ui.getState().job
  if (job) void call({ op: 'cancel', id: job })
  set({ busy: '', job: '', playing: false, show: false, proposal: undefined, info: '', error: '' })
}
useProjectStore.subscribe((v, prior) => {
  if (v.history.sessionId !== prior.history.sessionId) {
    cancel()
    cache.clear()
    set(fresh())
  }
})
export function safe(fn: () => unknown) {
  function fail(e: unknown) {
    const key = e instanceof Error ? e.message : 'invalid'
    set({ error: /^[a-zA-Z]+$/.test(key) ? key : 'invalid', busy: '', job: '' })
  }
  set({ error: '' })
  try {
    const v = fn()
    if (v instanceof Promise) void v.catch(fail)
  } catch (e) {
    fail(e)
  }
}
export function save(b: Board, mergeKey?: string) {
  const p = store().project
  if (b.projectId !== p.id || ui.getState().proposal) throw Error('stale')
  const next = { ...b, revision: (saved()?.revision ?? 0) + 1 }
  board.parse(next)
  if (JSON.stringify(next).length > 8000000) throw Error('size')
  if (
    !publish(
      { ...p, ai: { ...(p.ai ?? empty()), storyboard: next } },
      { type: 'ai', label: 'aiScript', mergeKey }
    )
  )
    throw Error('invalid')
}
export function apply() {
  const v = ui.getState().proposal
  if (!v || store().project !== v.base) throw Error('stale')
  if (v.timeline) {
    if (!publish(commit(v.base, v.timeline, store().offline), { type: 'ai', label: 'aiScript' }))
      throw Error('invalid')
  } else {
    set({ proposal: undefined })
    try {
      save(v.board)
    } catch (e) {
      set({ proposal: v })
      throw e
    }
  }
  set({ proposal: undefined, info: '', playing: false, section: 'settings' })
}
export function stage(b: Board, conflicts: string[] = [], delta = b.total - (saved()?.total ?? 0)) {
  board.parse(b)
  set({
    proposal: { base: store().project, board: b, conflicts, delta },
    ids: ui.getState().ids.some((id) => b.scenes.some((s) => s.id === id))
      ? ui.getState().ids
      : [b.scenes[0].id],
    show: false,
    playing: false,
    frame: 0,
    filter: 'All',
    chapter: '',
    shot: 0,
    info: ''
  })
}
export function send(opt: Parameters<typeof bridge>[2]) {
  const b = saved()!,
    timeline = bridge(store().project, b, { ...opt, offline: store().offline })
  set({ proposal: { base: store().project, board: b, conflicts: [], delta: 0, timeline }, playing: false })
}
export function choose(id: string, multi = false) {
  const b = shown(),
    s = b?.scenes.find((v) => v.id === id)
  if (!s) return
  set((v) => ({
    ids: multi ? (v.ids.includes(id) ? v.ids.filter((x) => x !== id) : [...v.ids, id]) : [id],
    shot: 0,
    frame: s.start,
    playing: false
  }))
}
export function operation(op: (typeof edits)[number], value?: number) {
  const b = saved()!,
    { ids, mode, shot } = ui.getState(),
    id = ids[0] ?? b.scenes[0].id
  stage(edit(b, id, op, value ?? (op.endsWith('Shot') ? shot : 0), mode))
}
export async function produce(partial = false, only = false) {
  const p = store().project,
    prior = p.ai?.storyboard,
    { model, k, raw, ids: selection, scope, shot } = ui.getState(),
    ids = selection.length ? selection : prior ? [prior.scenes[0].id] : [],
    ticket = ++token
  if (
    prior &&
    !partial &&
    !only &&
    prior.scenes.some((s) => locked(prior, s) || s.shots.some((h) => h.review === 'Approved'))
  )
    throw Error('locked')
  set({ busy: '…', error: '' })
  await new Promise((resolve) => setTimeout(resolve, 16))
  if (ticket !== token) return
  const a = analyze(p, k, raw)
  if (only) {
    set({
      info: [a.chapters.length, a.lines.length, a.natural.toFixed(2) + 's', ...a.warnings].join(' · '),
      busy: ''
    })
    return
  }
  const chosen = prior?.scenes.filter((s) => ids.includes(s.id)) ?? []
  const keys = new Set(chosen.flatMap((s) => s.parts.map(([v]) => v)))
  if (model) {
    const old = new Map(prior?.lines.map((v) => [v.id, v]))
    const batch = a.lines.filter(
      (l) =>
        !partial ||
        scope === 'All' ||
        (scope === 'Changed'
          ? l.text !== old.get(l.id)?.text
          : scope === 'Missing'
            ? prior?.scenes.some(
                (s) => s.shots.some((h) => !h.asset) && s.parts.some(([key]) => key === l.id)
              )
            : scope === 'Chapter'
              ? chosen.some((s) => s.chapter === l.chapter)
              : scope === 'Paragraph'
                ? [...keys].some((v) => old.get(v)?.paragraph === l.paragraph)
                : keys.has(l.id))
    )
    set({ busy: '0 / ' + batch.length })
    const enhanced = await enhance(
      batch,
      k.lang,
      model,
      async (q) => {
        const job = run({
          ...q,
          model: { provider: 'ollama', model },
          options: {
            ...useAI.getState().info.settings.options,
            stream: false,
            language: k.lang,
            temperature: 0.1,
            timeout: 360
          }
        })
        set({ job: useAI.getState().current })
        const out = await job
        if (out?.status !== 'completed' || !out.text) throw Error(ticket !== token ? 'cancel' : 'model')
        return out.text
      },
      () => ticket !== token,
      (n) => set({ busy: n + ' / ' + batch.length }),
      cache
    )
    const m = new Map(enhanced.map((v) => [v.id, v]))
    a.lines = a.lines.map((l) => m.get(l.id) ?? l)
  }
  if (ticket !== token) return
  set({ busy: '', job: '' })
  if (store().project !== p || ui.getState().k !== k || ui.getState().raw !== raw) throw Error('stale')
  if (partial && prior) {
    const v = refreshPart(prior, a, scope, ids, shot)
    stage(v.board, v.conflicts, v.delta)
  } else {
    const b = generate(p, k, a)
    if (prior?.profile.locked) b.profile = prior.profile
    stage(b)
    set({ ids: [b.scenes[0].id] })
  }
}
export async function load() {
  const p = store().project,
    { file } = await call({ op: 'storyboardFile' })
  if (!file?.text || store().project !== p) return
  const k = ui.getState().k,
    ext = file.id,
    raw = file.text
  if (ext === 'json') {
    if (JSON.parse(raw).schema === 'bara-storyboard-1') {
      const b = restore(raw)
      if (saved()?.scenes.some((s) => locked(saved()!, s) || s.shots.some((h) => h.review === 'Approved')))
        throw Error('locked')
      if (b.projectId !== p.id) throw Error('stale')
      stage(b)
      set({ k: b.settings, raw: b.settings.input === 'Direct' ? restoreText(b) : '' })
      return
    }
    const doc = deserialize(p.id, 'json', raw)
    set({
      raw: doc.chapters
        .map(
          (c) =>
            '# ' +
            c.title +
            '\n' +
            c.paragraphs.map((v) => v.sentences.map((l) => l.text).join(' ')).join('\n')
        )
        .join('\n')
    })
  } else if (ext === 'srt' || ext === 'vtt') {
    const r = sequenceSettings(p).frameRate,
      { track, errors } = parseFile(raw, ext, freshTrack(active(p).id), r)
    if (errors.length || !track.cues.length) throw Error('invalid')
    const text = track.cues.map((v) => v.text.replaceAll('\n', ' ')).join('\n')
    const config: Settings = { ...k, input: 'Direct', selection: '', mode: 'Narration' }
    const a = analyze(p, config, text)
    let i = 0
    for (const row of new Set(a.lines.map((l) => l.paragraph))) {
      const cue = track.cues[i++],
        ls = a.lines.filter((l) => l.paragraph === row)
      let n = 0
      for (const l of ls) {
        const t = (j: number) =>
          ((cue.startFrame + ((cue.endFrame - cue.startFrame) * j) / ls.length) * r.den) / r.num
        l.source = 'caption'
        l.start = t(n++)
        l.end = t(n)
        l.cues = [cue.id]
      }
    }
    a.end = Math.max(...a.lines.map((v) => v.end), config.target)
    if (saved()?.scenes.some((s) => locked(saved()!, s) || s.shots.some((h) => h.review === 'Approved')))
      throw Error('locked')
    stage(generate(p, config, a))
    set({ raw: text, k: config })
    return
  } else set({ raw })
  settings({ input: 'Direct', selection: '' })
}
