import { z } from 'zod'
import { document, blank, uid, type Doc } from './model'
import { paragraph, chapter, allocate } from './chapters'
import { duration, clock } from './timing'
import { facts, scenePlan } from './review'

export const extensions = z.enum(['txt', 'md', 'json', 'csv'])
export const formats = z.enum([...extensions.options, 'docx', 'pdf'])
export const kinds = z.enum([
  'full',
  'narration',
  'chapter',
  'spoken',
  'captions',
  'direction',
  'images',
  'search',
  'claims',
  'sources'
])
export const exportSettings = z.strictObject({
  format: formats.default('txt'),
  kind: kinds.default('full'),
  chapter: z.uuid().optional(),
  number: z.boolean().default(true),
  title: z.boolean().default(true),
  time: z.boolean().default(true),
  art: z.boolean().default(false),
  sources: z.boolean().default(false),
  notes: z.boolean().default(false)
})
export type Options = z.infer<typeof exportSettings>
export const fileQuery = z.strictObject({
  op: z.literal('scriptFile'),
  format: formats.optional(),
  text: z.string().max(6000000).optional()
})
export const narrate = (d: Doc) =>
  d.chapters.flatMap((c) => c.paragraphs.map((p) => p.sentences.map((s) => s.text).join(' '))).join('\n\n')
const quote = (s: string) => '"' + s.replace(/^[ \t]*[=+\-@]/, (x) => "'" + x).replaceAll('"', '""') + '"'
export function serialize(d: Doc, o: Options, t = duration(d)) {
  const scenes = scenePlan(d, t),
    items = facts(d)
  const content: string[][] = []
  const withHeader = ['full', 'chapter'].includes(o.kind)
  if (o.kind === 'full' && o.format === 'json') {
    return JSON.stringify(
      {
        schema: 'bara-script-1',
        document: d,
        estimated: t.estimate,
        measured: t.measured,
        readings: [...t.rows.values()],
        facts: items,
        scenes
      },
      null,
      2
    )
  }
  const metadata = (name: string, text: string) => content.push(['', name, text])
  const md = o.format === 'md'
  if (o.kind === 'claims')
    for (const x of items)
      metadata(
        x.reviewStatus,
        [x.originalClaim, ...x.claimType, ...x.referenceDate, o.notes ? x.reviewNotes : ''].join(' · ')
      )
  else if (o.kind === 'sources')
    for (const x of d.settings.sources) metadata(x.title, [x.location, x.date, x.note].join(' · '))
  else if (['direction', 'images', 'search'].includes(o.kind)) {
    for (const x of scenes)
      metadata(
        o.time ? clock(x.start) : '',
        o.kind === 'search'
          ? [x.keywords, x.englishKeywords].join(' / ')
          : o.kind === 'images'
            ? x.description
            : [x.description, x.suggestedCameraMotion, x.suggestedTransition, x.sound].join(' / ')
      )
  } else {
    if (withHeader && o.title) metadata('title', (md ? '# ' : '') + d.title)
    for (const [i, c] of d.chapters.entries()) {
      if (o.kind === 'chapter' && c.id !== o.chapter) continue
      if (withHeader && (o.number || o.title || o.time))
        metadata(
          'chapter',
          (md ? '## ' : '') +
            [o.number ? i + 1 : '', o.title ? c.title : '', o.time ? clock(t.chapters[i].seconds) : '']
              .filter(Boolean)
              .join(' · ')
        )
      for (const p of c.paragraphs) {
        const lines = p.sentences.map((v) => (o.kind === 'spoken' ? t.rows.get(v.id)!.spoken : v.text))
        for (const text of o.kind === 'captions' ? lines : [lines.join(' ')])
          content.push([c.id, 'text', text])
        if (withHeader && o.art) metadata('visual', '[' + (p.direction.visual || c.visual) + ']')
        if (withHeader && o.notes) for (const v of p.sentences) if (v.notes) metadata('note', v.notes)
      }
    }
    if (withHeader && o.sources)
      for (const x of d.settings.sources) metadata('source', x.title + ' ' + x.location)
  }
  if (!content.some((x) => x[2].trim())) throw Error('incomplete')
  if (o.format === 'json') return JSON.stringify({ kind: o.kind, rows: content }, null, 2)
  if (o.format === 'csv')
    return [['chapter', 'type', 'text'], ...content].map((a) => a.map(quote).join(',')).join('\r\n')
  return content.map((a) => a[2]).join(o.kind === 'captions' ? '\n' : '\n\n')
}
function readCsv(raw: string) {
  const rows: string[][] = []
  let a: string[] = [],
    cell = '',
    quoted = false
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i]
    if (c === '"') {
      if (quoted && raw[i + 1] === '"') {
        cell += '"'
        i++
      } else quoted = !quoted
    } else if (!quoted && (c === ',' || c === '\n')) {
      a.push(cell)
      cell = ''
      if (c === '\n') {
        rows.push(a)
        a = []
      }
    } else cell += c
  }
  if (quoted) throw Error('invalid')
  if (a.length || cell) rows.push([...a, cell])
  const col = rows[0]?.findIndex((x) => /^(text|narration|대본|나레이션)$/i.test(x))
  if (!(col >= 0)) throw Error('invalid')
  const kind = rows[0].indexOf('type')
  return rows
    .slice(1)
    .filter((a) => kind < 0 || a[kind] === 'text')
    .map((a) => a[col])
    .join('\n\n')
}
export function deserialize(projectId: string, format: Options['format'], raw: string): Doc {
  let text = raw.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n')
  if (format === 'json') {
    const data = JSON.parse(text)
    if (data.rows)
      text = z
        .array(z.tuple([z.string(), z.string(), z.string()]))
        .parse(data.rows)
        .filter((x) => x[1] === 'text')
        .map((x) => x[2])
        .join('\n\n')
    else {
      const d = document.parse(data.document ?? data)
      return {
        ...d,
        projectId,
        id: uid(),
        status: 'draft',
        settings: { ...d.settings, model: undefined, profile: undefined },
        chapters: d.chapters.map((c) => ({
          ...c,
          paragraphs: c.paragraphs.map((p) => ({
            ...p,
            clips: [],
            assets: [],
            cues: [],
            sentences: p.sentences.map((v) => ({ ...v, review: 'unverified', stale: true }))
          }))
        }))
      }
    }
  }
  if (format === 'csv') text = readCsv(text)
  if (!text.trim() || text.length > 500000) throw Error('invalid')
  const d = blank(projectId)
  for (const line of text
    .split(/\n+/)
    .map((x) => x.trim())
    .filter(Boolean)) {
    if (format === 'md' && line.startsWith('# ')) {
      d.title = line.slice(2)
      continue
    }
    if (format === 'md' && line.startsWith('## ')) {
      d.chapters.push(chapter(line.slice(3)))
      continue
    }
    if (!d.chapters.length) d.chapters.push(chapter(d.title))
    const c = d.chapters.at(-1)!
    c.paragraphs.push(paragraph(line, d.settings))
    c.parts = c.paragraphs.length
  }
  d.settings.topic = d.title || text.slice(0, 80)
  return document.parse({ ...d, chapters: allocate(d.chapters, d.settings) })
}
