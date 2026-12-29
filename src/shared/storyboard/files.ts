import { z } from 'zod'
import { seconds, time, toMS } from '../subtitles/timing'
import { board, narration, type Board } from './model'
import { type Report } from './requirements'
import { summary } from './director'
import { formats, lists } from './catalog'
import type { Project } from '../project'
export const storyboardFile = z.strictObject({
  op: z.literal('storyboardFile'),
  format: z.enum([...formats, 'ZIP']).optional(),
  visual: z.boolean().optional(),
  images: z.array(z.string().min(1).max(255)).max(100).optional(),
  text: z.string().max(15000000).optional(),
  thumbs: z
    .array(z.tuple([z.int().nonnegative(), z.string().min(1).max(255)]))
    .max(100)
    .optional()
})
export function restore(raw: string) {
  const x = JSON.parse(raw)
  if (x.schema !== 'bara-storyboard-1') throw Error('invalid')
  return board.parse(x.board)
}
export function output(
  p: Project,
  b: Board,
  r: Report,
  format: (typeof formats)[number],
  list: (typeof lists)[number],
  chapter = '',
  thumbs = false
) {
  const from = (f: number) => time(toMS(f, b.rate), '.'),
    sources = p.ai?.research?.studies.flatMap((s) => s.sources) ?? []
  const selected = r.items.filter((v) =>
    list === 'Chapter'
      ? v.s.chapter === chapter
      : list === 'Missing'
        ? !v.ready
        : list === 'Review'
          ? v.h.review !== 'Approved'
          : list === 'Sources'
            ? v.plan.sourceIds.length || v.plan.requiresSource
            : list === 'Stock'
              ? v.h.visual === 'Stock Video'
              : list === 'Graphics'
                ? v.h.graphic !== 'None'
                : true
  )
  const header = [
    'Scene',
    'Shot',
    'Start',
    'End',
    'Duration',
    'Narration',
    'Visual',
    'Description',
    'Keywords',
    'Camera',
    'Motion',
    'Transition',
    'Audio',
    'Source',
    'Status',
    'Review',
    'Details'
  ]
  const rows = selected.map(({ s, h, start, end, i, number, plan, status }) => {
    const detail =
      list === 'Stock'
        ? plan.stock
        : list === 'Images'
          ? plan.image
          : list === 'Camera'
            ? plan.motion
            : list === 'Graphics'
              ? plan.graphic
              : list === 'Audio'
                ? plan.audio
                : list === 'Sources'
                  ? plan.evidence
                  : list === 'Production'
                    ? plan
                    : {
                        title: s.title,
                        disclosure: h.disclosure,
                        chapter: b.chapters.find((c) => c.id === s.chapter)?.title,
                        notes: s.notes
                      }
    return [
      String(number + 1),
      String(i + 1),
      from(start),
      from(end),
      seconds(h.frames, b.rate).toFixed(3),
      narration(r.map, s),
      h.visual,
      h.description,
      s.keywords.join(', '),
      h.camera + ' / ' + h.angle,
      h.motion,
      h.transition,
      h.sound,
      plan.sourceIds
        .map((id) => {
          const v = sources.find((x) => x.id === id)
          return v ? [v.title, v.url, v.reference].join(' ') : id
        })
        .join(' · '),
      status,
      h.review,
      JSON.stringify(detail)
    ]
  })
  const all = [header, ...rows],
    quote = (s: string) => '"' + s.replace(/^[\s]*[=+\-@]/, (v) => "'" + v).replaceAll('"', '""') + '"'
  const text =
    format === 'JSON'
      ? JSON.stringify({
          schema: 'bara-storyboard-1',
          list,
          ...(list === 'Storyboard' ? { board: b, analysis: summary(b.lines) } : {}),
          columns: header,
          rows,
          shots: selected.map(({ s, h, start, end, plan, status }) => ({
            sceneId: s.id,
            shotId: h.id,
            start,
            end,
            status,
            plan: list === 'Storyboard' || list === 'Production' ? plan : undefined
          }))
        })
      : format === 'XLSX'
        ? JSON.stringify(all)
        : format === 'CSV'
          ? '\uFEFF' + all.map((a) => a.map(quote).join(',')).join('\r\n')
          : format === 'Markdown'
            ? '# ' +
              b.title +
              '\n\n' +
              [header, header.map(() => '---'), ...rows]
                .map(
                  (row) =>
                    '| ' + row.map((t) => t.replaceAll('|', '\\|').replace(/\r?\n/g, ' ')).join(' | ') + ' |'
                )
                .join('\n')
            : [
                b.title,
                ...rows.map((row) =>
                  row
                    .map((v, i) => (v ? header[i] + ' · ' + v : ''))
                    .filter(Boolean)
                    .join('\n')
                )
              ].join('\n\n')
  return {
    op: 'storyboardFile' as const,
    format,
    text,
    thumbs:
      thumbs && format === 'PDF'
        ? selected.flatMap((v, i): [number, string][] => (v.ready ? [[i + 1, v.h.asset]] : [])).slice(0, 100)
        : undefined
  }
}
