import { content, primary } from '../../../shared/i18n/model'
import { create } from 'zustand'
import { useProjectStore, modify } from '../stores/editor'
import { empty } from '../../../shared/ai/project'
import { type Book, type Doc, type Settings, newBook, notebook, uid } from '../../../shared/script/model'
import { change, checkpoint } from '../../../shared/script/revise'
import { allocate } from '../../../shared/script/chapters'
import { active } from '../../../shared/project'
import { useAI, call } from '../ai/state'
import { duration } from '../../../shared/script/timing'
import { deserialize, extensions, serialize, type Options } from '../../../shared/script/files'
import { useMemo } from 'react'
export const panels = [
  'editor',
  'candidates',
  'quality',
  'claims',
  'scenes',
  'versions',
  'files',
  'transfer'
] as const
const fresh = () => ({
  panel: 'editor' as (typeof panels)[number],
  busy: '',
  error: '',
  status: '',
  cancel: false,
  request: '',
  done: 0,
  total: 0,
  cost: 0,
  tokens: 0,
  focus: false,
  chapter: '',
  sentence: '',
  paragraph: '',
  checked: [] as string[],
  find: '',
  wizard: false,
  advanced: false,
  showTime: true,
  pending: undefined as { doc: Doc; base: number } | undefined
})
export const useWriter = create(fresh)
export const ui = useWriter.setState
export const current = useProjectStore.getState
export function stop() {
  const request = useWriter.getState().request
  ui({ cancel: true })
  if (request) void call({ op: 'cancel', id: request })
}
useProjectStore.subscribe((state, old) => {
  if (state.history.sessionId !== old.history.sessionId) {
    if (useWriter.getState().busy) stop()
    ui(fresh())
  }
})
const initialBooks = new Map<string, Book>()
export function book() {
  const p = current().project
  if (p.ai?.writer) return p.ai.writer
  const language = primary(content(p).scriptLanguage)
  const key = p.id + '/' + language
  if (!initialBooks.has(key)) {
    initialBooks.clear()
    const b = newBook(p.id)
    b.draft.settings.language = language
    initialBooks.set(key, b)
  }
  return initialBooks.get(key)!
}
export function useBook() {
  useProjectStore((s) => s.project)
  return book()
}
export function useTiming(d: Doc) {
  const narration = useProjectStore((s) => active(s.project).narration)
  return useMemo(() => duration(d, narration), [d, narration])
}
export function persist(b: Book, key?: string) {
  if (b.draft.projectId !== current().project.id) throw Error('stale')
  if (!notebook.safeParse(b).success) throw Error('invalid')
  if (JSON.stringify(b).length > 5000000) throw Error('size')
  const ok = modify((p) => ({ ai: { ...(p.ai ?? empty()), writer: b } }), {
    type: 'ai',
    label: 'aiScript',
    mergeKey: key
  })
  if (!ok) throw Error('save')
  ui({ status: '', error: '' })
}
export function fail(e: unknown) {
  ui({ error: e instanceof Error ? e.message : 'invalid' })
}
export function safe(fn: () => unknown) {
  try {
    const result = fn()
    if (result instanceof Promise) void result.catch(fail)
  } catch (e) {
    fail(e)
  }
}
export function update(fn: (b: Book) => Book, key?: string) {
  if (useWriter.getState().busy) return
  safe(() => persist(fn(book()), key))
}
export function edit(p: Partial<Doc>, key?: string) {
  update((b) => ({ ...b, draft: change(b.draft, p) }), key ? 'writer-' + key : undefined)
}
export function configure(p: Partial<Settings>) {
  const d = book().draft,
    settings = { ...d.settings, ...p }
  safe(() =>
    edit(
      {
        settings,
        chapters:
          d.chapters.length && ('target' in p || 'distribution' in p)
            ? allocate(d.chapters, settings)
            : d.chapters
      },
      Object.keys(p).join()
    )
  )
}
export async function exportFile(d: Doc, o: Options) {
  ui({ status: '', error: '' })
  const r = await call({
    op: 'scriptFile',
    format: o.format,
    text: serialize(d, o, duration(d, active(current().project).narration))
  })
  if (r.saved) ui({ status: 'exported', error: '' })
}
export async function importFile(reference: boolean) {
  const base = current(),
    r = await call({ op: 'scriptFile' })
  if (!r.file?.text) return
  if (current().history.sessionId !== base.history.sessionId || current().revision !== base.revision)
    throw Error('stale')
  const type = r.file.id
  const extra = type === 'docx' || type === 'pdf'
  const text = extra ? await (await import('./readDocument')).extract(type, r.file.text) : r.file.text
  if (!text.trim()) throw Error('invalid')
  if (current().history.sessionId !== base.history.sessionId || current().revision !== base.revision)
    throw Error('stale')
  if (reference) {
    if (text.length > 12000) throw Error('size')
    configure({ references: text })
    return
  }
  const d = deserialize(base.project.id, extra ? 'txt' : extensions.parse(type), text)
  ui({ pending: { doc: d, base: base.revision }, panel: 'versions' })
}
export function applyPending(name: string) {
  const { pending } = useWriter.getState()
  if (!pending || pending.base !== current().revision) throw Error('stale')
  const b = book()
  persist(
    checkpoint(
      { ...checkpoint(b, name + ' · 1'), draft: change(b.draft, pending.doc) },
      name + ' · 2',
      'mixed'
    )
  )
  ui({ pending: undefined, panel: 'editor', sentence: '', paragraph: '', chapter: '' })
}
export function saveProfile(kind: 'channel' | 'preset', name: string, id: string = uid()) {
  const b = book(),
    old = b.profiles.find((x) => x.id === id),
    now = Date.now()
  if (!name.trim()) return
  const settings = { ...b.draft.settings, profile: id }
  const config = { ...settings, references: '', sources: [], previous: '', topic: '' }
  persist({
    ...b,
    draft: change(b.draft, { settings }),
    profiles: [
      { id, kind, name, created: old?.created ?? now, updated: now, settings: config },
      ...b.profiles.filter((x) => x.id !== id)
    ]
  })
}
export const models = () =>
  useAI
    .getState()
    .info.providers.flatMap((p) => p.models)
    .filter((m) => m.online && m.capabilities.includes('script') && m.capabilities.includes('json'))
