import { formats as base } from '../storyboard/catalog'
import { type Board, distinct } from '../storyboard/model'
import { type Book, current, library, profile, type Profile } from './model'
import { type Source } from './direction'
import { references } from './profiles'
import { adapt } from './adapter'
export const formats = [...base, 'ZIP'] as const
export type Options = {
  format: (typeof formats)[number]
  lang: 'Both' | 'EN' | 'KO'
  negative: boolean
  cast: boolean
  references: boolean
  params: boolean
  converted: boolean
  approved: boolean
  originals: boolean
}
export const options: Options = {
  format: 'JSON',
  lang: 'Both',
  negative: true,
  cast: true,
  references: true,
  params: true,
  converted: false,
  approved: false,
  originals: false
}
export function read(raw: string, b: Board) {
  const data = JSON.parse(raw)
  if (data.schema !== 'bara-visual-1') throw Error('invalid')
  const book = library.parse(data.book)
  const shots = new Map(b.scenes.flatMap((s) => s.shots.map((h) => [h.id, s.id] as const)))
  if (
    book.projectId !== b.projectId ||
    book.docs.some((d) => d.storyboard !== b.id || shots.get(d.shot) !== d.scene)
  )
    throw Error('stale')
  return book
}
export const writeProfile = (p: Profile) => JSON.stringify({ schema: 'bara-profile-1', profile: p }, null, 2)
export function readProfile(t: string) {
  const x = JSON.parse(t)
  if (x.schema !== 'bara-profile-1') throw Error('invalid')
  return profile.parse(x.profile)
}
const quote = (s: string) => '"' + s.replace(/^\s*[=+\-@]/, (v) => "'" + v).replaceAll('"', '""') + '"'
export function exportFile(book: Book, b: Board, rows: Source[], o = options) {
  const docs = new Map(book.docs.map((d) => [d.shot, d])),
    list = rows.flatMap((v) => {
      const d = docs.get(v.h.id),
        a = current(d)
      return a && d && (!o.approved || d.selected === d.approved) ? [{ d, a, v }] : []
    })
  if (!list.length) throw Error('empty')
  const zip: string[][] = [],
    images: string[] = [],
    pad = (i: number) => String(i + 1).padStart(3, '0')
  const values = list.map(({ v, d, a }) => {
    const row: Record<string, string> = {
        Scene: pad(v.index),
        Shot: pad(v.shotIndex),
        Title: v.s.title,
        Version: d.selected
      },
      base =
        'Chapter_' +
        pad(b.chapters.findIndex((c) => c.id === v.s.chapter)) +
        '/Scene_' +
        row.Scene +
        '_Shot_' +
        row.Shot +
        '_'
    const r = references(book, d)
    if (o.lang !== 'KO') row.EN = a.en
    if (o.lang !== 'EN') row.KO = a.ko
    if (o.negative) row.Negative = a.negative
    if (o.cast) row.Profiles = r.profiles.map((p) => p.name[o.lang === 'KO' ? 1 : 0]).join(', ')
    if (o.references) row.References = r.assets.join(', ')
    if (o.params) row.Parameters = JSON.stringify(a.params)
    if (o.converted) row.Adapted = JSON.stringify(adapt(book, d))
    for (const key of ['EN', 'KO', 'Negative']) if (row[key]) zip.push([base + key + '.txt', row[key]])
    zip.push([
      base + 'Info.txt',
      Object.entries(row)
        .filter(([k]) => !['EN', 'KO', 'Negative'].includes(k))
        .map(([k, v]) => k + ' · ' + v)
        .join('\n')
    ])
    if (o.originals) images.push(...r.assets)
    return row
  })
  const all = [Object.keys(values[0]), ...values.map((row) => Object.values(row))]
  const full = o.lang === 'Both' && o.cast && o.references && o.params && o.negative
  const text =
    o.format === 'JSON'
      ? JSON.stringify(
          full
            ? {
                schema: 'bara-visual-1',
                book: {
                  ...book,
                  docs: list.map((v) => v.d),
                  jobs: book.jobs.filter((j) => list.some((x) => x.d.shot === j.shot)),
                  pending: [],
                  failed: []
                },
                ...(o.converted ? { values } : {})
              }
            : { schema: 'bara-visual-report-1', values }
        )
      : o.format === 'ZIP'
        ? JSON.stringify(zip)
        : o.format === 'XLSX'
          ? JSON.stringify(all)
          : o.format === 'CSV'
            ? '\uFEFF' + all.map((row) => row.map(quote).join(',')).join('\r\n')
            : values
                .map(
                  (row) =>
                    (o.format === 'Markdown' ? '## ' : '') +
                    row.Scene +
                    ' / ' +
                    row.Shot +
                    ' · ' +
                    row.Title +
                    '\n' +
                    Object.entries(row)
                      .slice(3)
                      .map(([k, v]) => k + ' · ' + v)
                      .join('\n')
                )
                .join('\n\n')
  return {
    op: 'storyboardFile' as const,
    visual: true,
    format: o.format,
    text,
    images: o.format === 'ZIP' && o.originals ? distinct(images) : undefined
  }
}
