import { content, primary } from '../../../shared/i18n/model'
import { create } from 'zustand'
import { modify, useProjectStore } from '../stores/editor'
import { empty } from '../../../shared/ai/project'
import { usePreferencesStore } from '../stores/preferences'
import { type Book, uid } from '../../../shared/script/model'
import { book, current } from '../script/session'
import { useAI, call, openAI } from '../ai/state'
import { type Query } from '../../../shared/research/ipc'
import {
  addSource,
  library,
  createStudy,
  type Result,
  type Source,
  type Study,
  type Library
} from '../../../shared/research/model'
import { type Hit, budget } from '../../../shared/research/retrieve'
import type { Options } from '../../../shared/script/files'
export const tabs = [
  'Search',
  'Library',
  'Evidence',
  'Analysis',
  'Compare',
  'Review',
  'Script',
  'Publish'
] as const
export type Tab = (typeof tabs)[number]
const fresh = () => ({
  id: '',
  tab: 'Search' as Tab,
  query: '',
  url: '',
  results: [] as Result[],
  source: '',
  page: 0,
  lib: new Map() as Library,
  marks: [] as Hit[],
  hit: undefined as Hit | undefined,
  sentence: '',
  claim: 0,
  busy: '',
  message: '',
  step: false,
  model: '',
  request: '',
  usage: '',
  filter: '',
  limit: 30,
  done: 0
})
export const useDesk = create(fresh),
  set = useDesk.setState,
  get = useDesk.getState
export const lang = () => usePreferencesStore.getState().lang
export const local = () => {
  const { privacy, mode } = useAI.getState().info.settings
  return privacy === 'localOnly' || mode === 'localOnly'
}
export const list = () => current().project.ai?.research?.studies ?? []
export function selected() {
  return list().find((x) => x.id === get().id) ?? list()[0]
}
export function useStudy() {
  useProjectStore((v) => v.project)
  useDesk((v) => v.id)
  return selected()
}
export function save(s: Study, writer?: Book, key?: string) {
  const p = current().project
  if (p.id !== s.projectId) throw Error('stale')
  const studies = list().some((v) => v.id === s.id)
    ? list().map((x) => (x.id === s.id ? { ...s, updated: Date.now() } : x))
    : [s, ...list()]
  const research = library.parse({ v: 1, studies })
  if (JSON.stringify(research).length > 5500000) throw Error('size')
  if (
    !modify(() => ({ ai: { ...(p.ai ?? empty()), research, ...(writer ? { writer } : {}) } }), {
      type: 'ai',
      label: 'aiScript',
      mergeKey: key
    })
  )
    throw Error('save')
}
export function patch(v: Partial<Study>, key?: string) {
  try {
    save({ ...selected(), ...v }, undefined, key ? 'research-' + get().id + key : undefined)
  } catch (e) {
    fail(e)
  }
}
export function update(a: Source, v: Partial<Source>) {
  patch(
    { sources: selected().sources.map((x) => (x.id === a.id ? { ...x, ...v, updated: Date.now() } : x)) },
    a.id + Object.keys(v).join()
  )
}
export function switchTo(id: string) {
  set({ ...fresh(), id })
}
export function start(topic = '') {
  const s = createStudy(current().project.id, topic)
  s.language = primary(content(current().project).researchLanguage)
  try {
    save(s)
    switchTo(s.id)
  } catch (e) {
    fail(e)
  }
}
export function openResearch(id = '', query = '') {
  if (!selected()) start(book().draft.settings.topic)
  set({ sentence: id, claim: 0, query: query.slice(0, 500), tab: id ? 'Review' : 'Search' })
  openAI('research')
}
export function focus(h: Hit) {
  set({ source: h.source, page: h.page, hit: h, tab: 'Library' })
}
export function toggle(h: Hit) {
  const same = (v: Hit) =>
    v.source === h.source &&
    v.page === h.page &&
    v.start === h.start &&
    v.row === h.row &&
    v.quote === h.quote
  set({
    marks: get().marks.some(same) ? get().marks.filter((v) => !same(v)) : [...get().marks, h].slice(-12)
  })
}
function fail(e: unknown) {
  set({ message: e instanceof Error && e.message.length < 40 ? e.message : 'invalid' })
}
let ctrl: AbortController | undefined
export async function job(fn: (check: () => void, signal: AbortSignal) => Promise<void> | void) {
  if (get().busy) return
  const id = uid(),
    c = new AbortController(),
    before = current(),
    study = selected()?.id
  ctrl = c
  set({ busy: id, message: '', done: 0 })
  const check = () => {
    if (c.signal.aborted) throw Error('cancelled')
    if (
      get().busy !== id ||
      current().history.sessionId !== before.history.sessionId ||
      current().revision !== before.revision ||
      selected()?.id !== study
    )
      throw Error('stale')
  }
  try {
    await fn(check, c.signal)
  } catch (e) {
    if (get().busy === id) fail(c.signal.aborted ? Error('cancelled') : e)
  } finally {
    if (get().busy === id) set({ busy: '', request: '' })
  }
}
export async function request(action: Query['action'], files?: File[]) {
  const q: Query = {
    op: 'research',
    job: get().busy,
    action,
    lang: lang(),
    seconds: selected()?.seconds ?? 35
  }
  const r = files ? await window.studio!.dropResearch(q, files) : await window.studio!.ai(q)
  if (!r.research) throw Error(r.error ?? 'invalid')
  return r.research
}
export function cancel() {
  ctrl?.abort()
  if (get().busy) void request({ kind: 'cancel' }).catch(() => {})
  if (get().request) void call({ op: 'cancel', id: get().request })
}
useProjectStore.subscribe((a, b) => {
  if (a.history.sessionId !== b.history.sessionId) {
    cancel()
    set(fresh())
  }
})
export function importDocs(web = false, old?: Source, files?: File[]) {
  return job(async (check, signal) => {
    const s = selected(),
      v = get(),
      max = old ? 1 : budget(s).sources
    if (web && (local() || s.depth === 'Local')) throw Error('privacy')
    const reply = await request(
      web ? { kind: 'web', url: v.url, official: s.depth === 'Official' } : { kind: 'pick', count: max },
      files
    )
    check()
    const lib = new Map(v.lib),
      sources = [...s.sources],
      failed = [...(reply.failed ?? [])]
    let last: Source | undefined
    for (const a of reply.assets ?? []) {
      check()
      try {
        const bytes = (await request({ kind: 'load', asset: a })).data!
        const parsed = await (await import('./parse')).parse(a, bytes, reply.final ?? '', signal)
        const info = {
          ...parsed.meta,
          title: parsed.meta.title || a.name,
          access: web ? 'public page' : 'local',
          ...(web ? { url: v.url, final: reply.final, kind: 'Website' as const } : {})
        }
        const b = addSource(a, info, old)
        lib.set(b.asset.key, parsed)
        if (old)
          sources.splice(
            sources.findIndex((x) => x.id === old.id),
            1,
            b
          )
        else sources.push(b)
        last = b
      } catch {
        failed.push(a.name)
      }
      set({ done: get().done + 1 })
    }
    check()
    if (last) {
      save({ ...s, sources })
      set({ lib, source: last.id, page: 0, tab: 'Library', hit: undefined, marks: [] })
    }
    if (failed.length) set({ message: 'invalid', usage: failed.slice(0, 4).join(', ') })
  })
}
export function loadSource(a: Source, h?: Hit) {
  return job(async (check, signal) => {
    const lib = new Map(get().lib)
    if (!lib.has(a.asset.key)) {
      const b = await request({ kind: 'load', asset: a.asset })
      check()
      lib.set(a.asset.key, await (await import('./parse')).parse(a.asset, b.data!, a.final, signal))
    }
    check()
    set({ source: a.id, lib, page: h?.page ?? 0, hit: h, tab: 'Library' })
  })
}
export async function output(format: Options['format'], text: string) {
  if (!text.trim()) throw Error('missing')
  const r = await call({ op: 'scriptFile', format, text })
  if (r.error) throw Error(r.error)
  if (r.saved) set({ message: 'exported' })
}
