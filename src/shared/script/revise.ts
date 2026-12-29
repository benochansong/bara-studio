import { type Book, type Chapter, type Doc, type Sentence, uid } from './model'
import { sentences } from '../korean/segment'
import { prose, protectedText, sentence, body, complete } from './chapters'
import { unsupported, prompt, type Ask, promptVersion } from './generate'
import { writerFormats } from './outputs'
import { duration } from './timing'
export function change(d: Doc, v: Partial<Doc>): Doc {
  return { ...d, ...v, status: 'draft', revision: d.revision + 1, updated: Date.now() }
}
export function checkpoint(b: Book, name: string, author: Book['versions'][number]['author'] = 'user'): Book {
  if (b.versions.length >= 60) throw Error('size')
  const d = b.draft
  return {
    ...b,
    versions: [
      {
        id: uid(),
        name,
        created: Date.now(),
        parent: d.revision,
        author,
        model: d.settings.model,
        prompt: promptVersion,
        snapshot: d
      },
      ...b.versions
    ]
  }
}
export function restore(b: Book, index: number, name: string, chapterId?: string) {
  const d = b.draft,
    old = b.versions[index].snapshot
  const chapter = old.chapters.find((c) => c.id === chapterId)
  if (chapterId && (!chapter || !d.chapters.some((c) => c.id === chapterId))) throw Error('invalid')
  const next = change(
    d,
    chapter ? { chapters: d.chapters.map((c) => (c.id === chapter.id ? chapter : c)) } : old
  )
  return checkpoint({ ...checkpoint(b, name + ' · 1'), draft: next }, name + ' · 2')
}
export function approve(b: Book, name: string) {
  const d = b.draft
  if (!complete(d) || d.chapters.reduce((a, c) => a + c.target, 0) !== d.settings.target)
    throw Error('incomplete')
  return checkpoint({ ...b, draft: { ...change(d, {}), status: 'approved' } }, name, 'mixed')
}
export function diff(before: Doc, after: Doc) {
  const rows = (d: Doc) =>
    new Map(
      d.chapters.flatMap((c) => c.paragraphs.flatMap((p) => p.sentences.map((s) => [s.id, s.text] as const)))
    )
  const a = rows(before),
    b = rows(after)
  return [...new Set([...a.keys(), ...b.keys()])].flatMap((id) =>
    a.get(id) === b.get(id) ? [] : [{ id, before: a.get(id), after: b.get(id) }]
  )
}
export function edited(v: Sentence, text: string): Sentence {
  if (text === v.text) return v
  if (v.locked) throw Error('locked')
  return { ...v, text, revision: v.revision + 1, review: 'unverified', stale: true, sources: [], notes: '' }
}
export function replaceAll(d: Doc, find: string, replacement: string) {
  if (!find) return d
  return change(d, {
    chapters: d.chapters.map((c) =>
      c.locked
        ? c
        : {
            ...c,
            paragraphs: c.paragraphs.map((p) =>
              p.locked
                ? p
                : {
                    ...p,
                    sentences: p.sentences.map((v) =>
                      v.locked ? v : edited(v, v.text.replaceAll(find, replacement))
                    )
                  }
            )
          }
    )
  })
}
export const commands = [
  'Rewrite',
  'Simplify',
  'Expand',
  'Shorten',
  'Make natural',
  'Make professional',
  'Add example',
  'Remove repetition',
  'Improve transition',
  'Translate',
  'Alternative',
  'Proofread'
] as const
export type Scope = { chapters: string[]; paragraph?: string; sentence?: string }
export function targets(c: Chapter, scope: Scope) {
  return c.paragraphs.filter(
    (p) =>
      !c.locked &&
      !p.locked &&
      scope.chapters.includes(c.id) &&
      (!scope.paragraph || p.id === scope.paragraph) &&
      (scope.sentence
        ? p.sentences.some((v) => v.id === scope.sentence && !v.locked)
        : !p.sentences.some((v) => v.locked))
  )
}
export async function rewrite(d: Doc, scope: Scope, op: (typeof commands)[number], ask: Ask) {
  const lengths = duration(d).chapters
  let changed = false
  const chapters = d.chapters.slice()
  for (const [i, c] of chapters.entries()) {
    const paragraphs = c.paragraphs.slice()
    for (const p of targets(c, scope)) {
      const j = paragraphs.indexOf(p),
        v = p.sentences.find((x) => x.id === scope.sentence)
      const text = v?.text ?? prose(p)
      const rate = c.target / Math.max(lengths[i].seconds, 1)
      const ratio =
        op === 'Expand'
          ? Math.max(1.15, Math.min(rate, 2))
          : op === 'Shorten'
            ? Math.max(0.35, Math.min(0.85, rate))
            : 1
      const request = prompt(
        d.settings,
        op === 'Expand' ? 'SCRIPT_EXPANSION' : 'SCRIPT_REWRITE',
        'scriptEdit',
        op +
          ' · ' +
          c.title +
          ' · ' +
          Math.round(text.length * ratio) +
          ' characters. Keep facts and terminology. ' +
          (op === 'Translate'
            ? 'Translate into ' + (d.settings.language === 'ko' ? 'English' : 'Korean')
            : '') +
          ' Expand with explanations or hypothetical examples only. Cut filler before meaning. Return ONLY revised narration. Context: ' +
          (i ? body(chapters[i - 1]).slice(-95) : '') +
          ' / ' +
          (chapters[i + 1]?.title ?? '')
      )
      if (op === 'Translate') request.system = 'Translate faithfully. Preserve numbers. No new facts.'
      request.context.push({ label: 'Source passage', text, important: true })
      const next = writerFormats.scriptEdit.parse(JSON.parse(await ask(request))).narration
      if (next === text) continue
      if (unsupported(next, { ...d.settings, references: text + ' ' + d.settings.references }))
        throw Error('unsourced')
      if (/https?:\/\/|<\/?think>/i.test(next)) throw Error('invalid')
      const old = v ? [v] : p.sentences
      const lines = sentences(next)
        .map((x) => x.trim())
        .filter(Boolean)
      if (!lines.length) throw Error('invalid')
      const fresh = lines.map((x, k) => ({
        ...edited(old[k] ?? sentence(''), x),
        parents: old.map((t) => t.id)
      }))
      const values = p.sentences.slice()
      values.splice(v ? values.indexOf(v) : 0, old.length, ...fresh)
      paragraphs[j] = { ...p, sentences: values }
      changed = true
    }
    chapters[i] = { ...c, paragraphs }
  }
  if (!changed) throw Error('incomplete')
  return change(d, { chapters })
}
export function resetChapter(d: Doc, id: string) {
  const c = d.chapters.find((v) => v.id === id)
  if (!c || protectedText(c)) throw Error('locked')
  return {
    ...d,
    chapters: d.chapters.map((v) => (v === c ? { ...c, parts: Math.ceil(c.target / 64), paragraphs: [] } : v))
  }
}
