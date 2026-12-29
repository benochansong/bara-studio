import { create } from 'zustand'
import { useProjectStore, publish } from '../stores/editor'
import { useAI, run, call } from '../ai/state'
import { enabled, type Model } from '../../../shared/ai/models'
import { empty } from '../../../shared/ai/project'
import {
  type Book,
  type Doc,
  type Field,
  type Scope,
  type Variation,
  type Config,
  type Profile,
  draft,
  start,
  current,
  library
} from '../../../shared/visualPrompt/model'
import { update } from '../../../shared/visualPrompt/profiles'
import {
  type Artwork,
  translate,
  translation,
  revise,
  generate,
  restore,
  version
} from '../../../shared/visualPrompt/compiler'
import { type Source, sources } from '../../../shared/visualPrompt/direction'
import { budget, batch, upsert } from '../../../shared/visualPrompt/batch'
import { read, readProfile } from '../../../shared/visualPrompt/files'
import { validate } from '../../../shared/visualPrompt/validate'
import { edit } from '../../../shared/storyboard/edit'
import { type Board, board as schema } from '../../../shared/storyboard/model'
import { stable } from '../../../shared/sync/model'
import { ko } from '../components/engine/state'
export const store = useProjectStore.getState
const cache = new Map<string, Artwork>(),
  initialBooks = new WeakMap<Board, Book>()
export const board = () => store().project.ai!.storyboard!
export function book() {
  const b = board(),
    old = store().project.ai?.visualPrompts
  if (old) return old
  if (!initialBooks.has(b)) initialBooks.set(b, start(b))
  return initialBooks.get(b)!
}
type Plan = {
  book: Book
  board: Board
  list: Source[]
  price: ReturnType<typeof budget>
  model?: Model
  count: number
  variation: Variation
  force: boolean
}
export const views = ['List', 'Cards', 'Table', 'Split', 'Editor', 'Full'] as const
export const tabs = [
  'Edit',
  'Structured',
  'Profiles',
  'Style',
  'References',
  'Validate',
  'Compare',
  'Batch',
  'Export',
  'Plan'
] as const
function initial() {
  return {
    shot: '',
    ids: [] as string[],
    chapter: '',
    profile: '',
    filter: '',
    tab: 'Edit' as (typeof tabs)[number],
    view: 'Split' as (typeof views)[number],
    field: 'subject' as Field,
    scope: 'Images' as Scope,
    model: '',
    count: 1,
    variation: 'Camera' as Variation,
    alternative: false,
    limit: 0,
    plan: undefined as Plan | undefined,
    busy: '',
    job: '',
    status: '',
    error: '',
    cancelled: false,
    translation: undefined as { source: string; id: string; to: 'en' | 'ko'; text: string } | undefined
  }
}
export const useVisual = create(initial),
  set = useVisual.setState
export const label = (a: string, b: string) => (ko() ? b : a)
export function safe(fn: () => unknown) {
  const session = store().history.sessionId
  const fail = (e: unknown) => {
    if (session !== store().history.sessionId) return
    const key = e instanceof Error ? e.message : 'invalid'
    set({ error: /^[a-zA-Z]+$/.test(key) ? key : 'invalid', busy: '', job: '' })
  }
  set({ status: '', error: '' })
  try {
    const out = fn()
    if (out instanceof Promise) void out.catch(fail)
  } catch (e) {
    fail(e)
  }
}
export function stop() {
  const id = useVisual.getState().job
  if (id) void call({ op: 'cancel', id })
  set({ cancelled: true, plan: undefined, translation: undefined })
}
useProjectStore.subscribe((s, prior) => {
  if (s.history.sessionId !== prior.history.sessionId) {
    stop()
    cache.clear()
    set(initial())
  }
})
export function save(data: Book, mergeKey?: string, b = board()) {
  const p = store().project
  if (data.projectId !== p.id || b.projectId !== p.id) throw Error('stale')
  library.parse(data)
  const next = { ...p, ai: { ...(p.ai ?? empty()), storyboard: b, visualPrompts: data } }
  if (new TextEncoder().encode(JSON.stringify(next)).length > 16500000) throw Error('size')
  if (!publish(next, { type: 'ai', label: 'aiScript', mergeKey })) throw Error('invalid')
}
export function configure(data: Partial<Config>, merge?: string) {
  const v = book(),
    c = v.config
  if (
    c.styleLock &&
    (data.style !== undefined || data.palette || (data.global && data.global.style !== c.global.style))
  )
    throw Error('locked')
  save({ ...v, config: { ...c, ...data } }, merge)
}
export function changeProfile(p: Profile, key?: string) {
  const next = update(book(), p)
  save(next, key && p.id + key)
  set({ profile: p.id })
}
export function doc(v: Source, data = book()) {
  return data.docs.find((d) => d.shot === v.h.id) ?? draft(board(), v.s.id, v.h.id)
}
export function change(v: Source, patch: Partial<Doc>, merge?: string) {
  const d = doc(v)
  save(
    upsert(book(), { ...d, ...patch, revision: d.revision + 1, updated: Date.now() }),
    merge && d.shot + merge
  )
}
export function write(d: Doc) {
  save(upsert(book(), d))
}
export function toggle(list: string[], key: string) {
  return list.includes(key) ? list.filter((v) => v !== key) : [...list, key]
}
export function models() {
  const { settings, providers } = useAI.getState().info
  return providers.flatMap((p) =>
    p.models.filter(
      (m) =>
        m.type === 'language' &&
        enabled(settings, m) &&
        m.capabilities.includes('json') &&
        (m.local || (settings.paid && settings.privacy !== 'localOnly' && settings.mode !== 'localOnly'))
    )
  )
}
export const token = (m: Model) => m.provider + '/' + m.model
export function plan(list: Source[], force = false) {
  const { model, variation, count } = useVisual.getState(),
    m = models().find((v) => token(v) === model)
  if (!list.length) throw Error('empty')
  if (model && !m) throw Error('model')
  const b = board(),
    data = book()
  set({
    plan: {
      book: data,
      board: b,
      list,
      price: budget(b, data, list, useAI.getState().info.settings, m),
      model: m,
      count,
      variation,
      force
    }
  })
}
function guard(b: Board, data: Book, session: string) {
  return session === store().history.sessionId && board() === b && book() === data
}
async function infer(q: Parameters<typeof run>[0], m: Model) {
  const cfg = useAI.getState().info.settings
  if (!m.local && (cfg.privacy === 'localOnly' || cfg.mode === 'localOnly' || !cfg.paid))
    throw Error('privacy')
  const promise = run({
    ...q,
    model: { provider: m.provider, model: m.model },
    options: { ...cfg.options, stream: false, language: 'auto', temperature: 0.2, timeout: 360 }
  })
  set({ job: useAI.getState().current })
  const out = await promise
  if (out?.status !== 'completed' || !out.text) throw Error(out?.error ?? out?.status ?? 'model')
  return out.text
}
export async function execute() {
  const q = useVisual.getState().plan,
    session = store().history.sessionId
  if (!q || !guard(q.board, q.book, session)) throw Error('stale')
  const { board: b, book: old, model: m, list } = q
  if (m && budget(b, old, list, useAI.getState().info.settings, m).cost !== q.price.cost) throw Error('stale')
  set({ busy: '0 / ' + list.length, plan: undefined, cancelled: false })
  const out = await batch(b, old, list, {
    model: m && token(m),
    variation: q.variation,
    count: q.count,
    force: q.force,
    cache,
    infer: m ? (request) => infer(request, m) : undefined,
    stop: () => useVisual.getState().cancelled || !guard(b, old, session),
    yield: () => new Promise((resolve) => setTimeout(resolve, 0)),
    step: (n, total, failed, id) =>
      set({
        busy:
          n +
          ' / ' +
          total +
          ' · ' +
          label('failed', '실패') +
          ' ' +
          failed +
          ' · #' +
          (list.find((v) => v.h.id === id)!.index + 1)
      })
  })
  if (!guard(b, old, session)) throw Error('stale')
  const warnings = validate(out.book, sources(b), store().project, store().offline)
  const issues = new Map<string, Set<string>>()
  for (const a of warnings) {
    const s = issues.get(a.shot) ?? new Set()
    s.add(a.code)
    issues.set(a.shot, s)
  }
  save({ ...out.book, docs: out.book.docs.map((d) => ({ ...d, issues: [...(issues.get(d.shot) ?? [])] })) })
  set({
    busy: '',
    job: '',
    status:
      label('Written', '작성') +
      ' ' +
      out.count +
      ' · ' +
      label('Failed', '실패') +
      ' ' +
      out.failed +
      ' · ' +
      label('Remaining', '남음') +
      ' ' +
      out.book.pending.length +
      ' · AI ' +
      out.requests,
    error: out.failed ? 'invalid' : '',
    tab: 'Edit',
    shot: list[0].h.id
  })
}
export async function sync(v: Source, to: 'en' | 'ko') {
  const d = doc(v),
    a = current(d),
    m = models().find((v) => token(v) === useVisual.getState().model)
  if (!a || !m) throw Error('model')
  if (d.locks.includes(to)) throw Error('locked')
  set({ busy: '…', cancelled: false })
  const value = translation.parse(JSON.parse(await infer(translate(to === 'ko' ? a.en : a.ko, to), m)))
  if (current(doc(v))?.id !== a.id || useVisual.getState().cancelled) throw Error('stale')
  set({ busy: '', job: '', translation: { source: a.id, id: d.id, text: value.text, to } })
}
export function accept(v: Source) {
  const d = doc(v),
    t = useVisual.getState().translation
  if (!t || t.id !== d.id || t.source !== d.selected) throw Error('stale')
  write(revise(book(), d, v, t.to, t.text, true))
  set({ translation: undefined })
}
export function optimize(v: Source, action: string) {
  const data = book(),
    d = doc(v, data)
  if (!current(d)) throw Error('empty')
  if (action === 'conflicts') {
    const a = current(d)!
    if (d.locks.includes('negative')) throw Error('locked')
    write(
      revise(
        data,
        d,
        v,
        'negative',
        a.negative
          .split(',')
          .filter((x) => !a.en.toLowerCase().includes(x.trim().toLowerCase()))
          .join(',')
      )
    )
    return
  }
  const base =
    action === 'restore' ? { ...d, manual: d.manual.filter((x) => !['en', 'ko', 'sync'].includes(x)) } : d
  write(
    generate(
      board(),
      data,
      base,
      v,
      'Camera',
      0,
      undefined,
      action === 'short' ? 450 : action === 'details' ? 4000 : undefined
    )
  )
}
export function selectVersion(v: Source, id: string, key?: 'en' | 'ko' | 'negative') {
  write(restore(book(), doc(v), v, id, key))
}
export function newShot(v: Source, id: string) {
  const d = doc(v),
    a = d.versions.find((x) => x.id === id)!
  const b = board(),
    next = edit(b, v.s.id, 'Add Shot', v.shotIndex)
  next.revision++
  schema.parse(next)
  const src = sources(next)
    .filter((x) => x.s.id === v.s.id)
    .at(-1)!
  const fresh = {
    ...draft(next, src.s.id, src.h.id),
    intent: d.intent,
    link: d.link,
    locks: d.locks,
    manual: ['en', 'ko', 'negative'],
    alternative: d.alternative
  }
  save(
    upsert(
      book(),
      version(book(), fresh, src, { en: a.en, ko: a.ko, negative: a.negative }, 'Editor', 'Variation')
    ),
    undefined,
    next
  )
  set({ shot: src.h.id, tab: 'Edit' })
}
export async function load(profile = false) {
  const b = board(),
    old = book(),
    reply = await call({ op: 'storyboardFile', visual: true })
  if (!reply.file?.text) return
  if (b !== board() || old !== book()) throw Error('stale')
  if (profile) {
    const p = readProfile(reply.file.text)
    if (old.profiles.some((v) => v.id === p.id)) throw Error('linked')
    changeProfile(p)
    return
  }
  const data = read(reply.file.text, b)
  if (old.docs.length || old.profiles.length) {
    if (stable(old) === stable(data)) {
      set({ status: label('Already loaded', '이미 불러온 문서') })
      return
    }
    const docs = data.docs.filter((d) => !old.docs.some((x) => x.shot === d.shot)),
      profiles = data.profiles.filter((p) => !old.profiles.some((x) => x.id === p.id))
    if (!docs.length && !profiles.length) throw Error('linked')
    save({ ...old, docs: [...old.docs, ...docs], profiles: [...old.profiles, ...profiles] })
  } else save(data)
}
