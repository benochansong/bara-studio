import { z } from 'zod'
import { uid } from '../script/model'
export const kinds = [
  'Government',
  'Statistics',
  'Company',
  'Announcement',
  'Paper',
  'News',
  'Technical',
  'Legal',
  'Disclosure',
  'Website',
  'Book',
  'Document',
  'Note',
  'Other'
] as const
export const depths = ['Quick', 'Standard', 'Deep', 'Local', 'Official', 'Custom'] as const
export const relations = [
  'Supports',
  'Partial',
  'Contradicts',
  'Background',
  'Insufficient',
  'Unrelated'
] as const
export const roles = ['Primary', 'Secondary', 'Provided', 'Unverified'] as const
export const styles = [
  'Lower left',
  'Lower right',
  'Bottom center',
  'Card',
  'Documentary',
  'Chart footer',
  'Credits',
  'Custom'
] as const
export const formats = [
  'txt',
  'md',
  'html',
  'csv',
  'json',
  'pdf',
  'docx',
  'hwpx',
  'xlsx',
  'png',
  'jpg'
] as const
const id = z.uuid(),
  short = z.string().max(500).default(''),
  text = z.string().max(8000).default(''),
  stamp = z.int().nonnegative(),
  flag = z.boolean().default(false)
export const asset = z.strictObject({
  key: id,
  hash: z.string().regex(/^[a-f0-9]{64}$/),
  format: z.enum(formats),
  name: short,
  at: stamp
})
export type Asset = z.infer<typeof asset>
const meta = z.strictObject({
  title: short,
  author: short,
  publisher: short,
  published: short,
  modified: short,
  reference: short,
  language: short,
  country: short,
  description: short,
  url: text,
  canonical: text,
  final: text,
  origin: text,
  access: short,
  extraction: short,
  effective: short,
  expires: short,
  reviewed: short,
  days: z.int().min(1).max(36500).default(365),
  historical: flag,
  sample: short,
  population: short,
  method: short,
  unit: short,
  interest: short,
  references: text,
  owner: short,
  copyright: short,
  license: short,
  terms: text,
  licenseDate: short,
  commercial: short,
  credit: short,
  adapt: short,
  rights: z
    .enum(['Unknown', 'Public domain', 'Licensed', 'Attribution', 'Permission', 'Restricted'])
    .default('Unknown'),
  tags: short,
  folder: short,
  keywords: short,
  memo: text,
  public: flag,
  favorite: flag,
  kind: z.enum(kinds).default('Document'),
  role: z.enum(roles).default('Unverified')
})
export const source = meta.extend({
  id,
  asset,
  previous: z.array(asset).max(100).default([]),
  merged: id.optional(),
  created: stamp,
  updated: stamp
})
export type Source = z.infer<typeof source>
export type Metadata = z.input<typeof meta>
const range = z.strictObject({
  source: id,
  key: id,
  page: stamp,
  start: stamp,
  end: stamp,
  quote: z.string().max(500),
  table: z.int().optional(),
  row: z.int().optional(),
  column: z.int().optional()
})
const evidence = range.extend({
  id,
  doc: id,
  sentence: id,
  revision: stamp,
  claim: short,
  original: z.string().max(10000),
  relation: z.enum(relations),
  notes: short,
  reviewed: flag,
  checked: flag
})
export type Evidence = z.infer<typeof evidence>
const note = range.extend({ id, kind: short, color: short, tags: short, body: text, sentence: id.optional() })
export const dataMeta = z.strictObject({
  title: short,
  unit: short,
  currency: short,
  period: short,
  region: short,
  population: short,
  method: short,
  footnotes: text
})
export const grid = z.strictObject({
  page: stamp,
  rows: z.array(z.array(z.string().max(5000)).max(512)).max(50000),
  meta: dataMeta
})
export type Grid = z.infer<typeof grid>
export const page = z.strictObject({
  label: short,
  title: short,
  text: z.string().max(3000000),
  scan: flag,
  columns: flag
})
export const parsed = z.strictObject({
  pages: z.array(page).min(1).max(500),
  tables: z.array(grid).max(500),
  toc: z.array(z.object({ title: short, page: stamp })).max(1000),
  links: z.array(z.string().max(2048)).max(500),
  meta: meta.partial()
})
export type Parsed = z.infer<typeof parsed>
export const result = z.strictObject({
  title: short,
  url: text,
  snippet: text,
  publisher: short,
  published: short,
  provider: short,
  time: stamp
})
export type Result = z.infer<typeof result>
export const citation = z.strictObject({
  style: z.enum(styles).default('Lower left'),
  size: z.number().min(8).max(180).default(32),
  font: short,
  fg: short,
  bg: short,
  opacity: z.number().min(0).max(1).default(0.78),
  length: z.number().min(0.2).max(600).default(5),
  fade: z.number().min(0).max(10).default(0.3),
  x: z.number().min(0.05).max(0.95).default(0.5),
  y: z.number().min(0.05).max(0.95).default(0.8)
})
export type Citation = z.infer<typeof citation>
const point = range.extend({
  id,
  kind: short,
  value: text,
  model: short,
  warnings: z.array(short).max(50),
  at: stamp
})
export type Point = z.infer<typeof point>
export const study = z
  .strictObject({
    id,
    projectId: z.string().max(256),
    title: short,
    topic: short,
    description: short,
    keywords: short,
    exclude: short,
    domains: short,
    omit: short,
    country: short,
    language: z.enum(['ko', 'en']).default('ko'),
    from: short,
    to: short,
    types: short,
    depth: z.enum(depths).default('Standard'),
    step: z.int().min(0).max(13).default(0),
    limit: z.int().min(1).max(20).default(6),
    seconds: z.int().min(5).max(120).default(35),
    queries: text,
    searches: z
      .array(z.strictObject({ q: short, provider: short, at: stamp, count: stamp }))
      .max(200)
      .default([]),
    sources: z.array(source).max(1500).default([]),
    notes: z.array(note).max(5000).default([]),
    evidence: z.array(evidence).max(6000).default([]),
    answers: z.array(point).max(1000).default([]),
    datasets: z
      .array(
        z.strictObject({
          key: id,
          table: stamp,
          meta: dataMeta,
          edits: z.record(z.string().regex(/^\d+:\d+$/), z.string().max(5000)),
          approved: flag
        })
      )
      .max(1000)
      .default([]),
    ocr: z
      .array(z.strictObject({ key: id, page: stamp, raw: text, edited: text, lang: short }))
      .max(500)
      .default([]),
    citation: citation.prefault({}),
    created: stamp,
    updated: stamp
  })
  .refine((s) =>
    [s.sources, s.evidence, s.notes, s.answers].every((a) => new Set(a.map((x) => x.id)).size === a.length)
  )
export type Study = z.infer<typeof study>
export const library = z
  .strictObject({ v: z.literal(1), studies: z.array(study).max(50) })
  .refine((b) => new Set(b.studies.map((s) => s.id)).size === b.studies.length)
export const createStudy = (projectId: string, topic = '') =>
  study.parse({ projectId, id: uid(), topic, created: Date.now(), updated: Date.now() })
export function addSource(asset: Asset, info: Metadata, old?: Source): Source {
  const date = Date.now()
  if (old?.asset.hash === asset.hash) return old
  return source.parse({
    ...old,
    ...info,
    id: old?.id ?? uid(),
    asset,
    previous: old ? [...old.previous, old.asset] : [],
    created: old?.created ?? date,
    updated: date,
    reviewed: '',
    public: false,
    licenseDate: '',
    rights: 'Unknown'
  })
}
export function material(s: Study, key: string, data: Parsed): Parsed {
  const pages = data.pages.map((p, i) => {
    const scan = s.ocr.find((x) => x.key === key && x.page === i)
    return scan ? { ...p, text: scan.edited || scan.raw, scan: true } : p
  })
  return { ...data, pages }
}
export type Library = Map<string, Parsed>
export function dataset(s: Study, key: string, i: number, g: Grid) {
  const v = s.datasets.find((x) => x.key === key && x.table === i)
  if (!v) return { ...g, approved: false }
  return {
    ...g,
    approved: v.approved,
    meta: v.meta,
    rows: g.rows.map((r, y) => r.map((c, x) => v.edits[y + ':' + x] ?? c))
  }
}
