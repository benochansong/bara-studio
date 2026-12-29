import { z } from 'zod'
import { dataset, reference } from '../visualization/model'
import type { RankingItem as Base, RankingDataset as Table } from '../visualization/race'
import type { Project } from '../project'
import { digest } from '../duck/model'
const id = z.string().min(1).max(320),
  str = z.string().max(4000),
  frame = z.int().min(0).max(1e8),
  idx = (max: number) => z.int().min(0).max(max),
  flag = z.boolean().default(false)
export const modes = [
  'Manual',
  'Single',
  'Multi',
  'Weighted',
  'Historical',
  'Dynamic',
  'Editorial',
  'Imported'
] as const
export const stages = [
  'Calculate',
  'Script',
  'Storyboard',
  'Media',
  'Voice',
  'Subtitles',
  'Graphics',
  'Charts',
  'Camera',
  'Mix',
  'Assembly',
  'Quality',
  'Export'
] as const
export const purposes = [
  'Intro',
  'Criteria',
  'Countdown',
  'Reveal',
  'Image',
  'Card',
  'Metric',
  'Trend',
  'Midpoint',
  'Podium',
  'Compare',
  'Summary',
  'Sources',
  'Closing',
  'Race'
] as const
export const automation = ['Manual', 'Guided', 'Assisted', 'Semi', 'Full', 'Custom'] as const
export const criterion = z.strictObject({
  id,
  name: str,
  unit: z.string().max(32).default(''),
  weight: z.number().min(0).max(100).default(100),
  ascending: flag,
  method: z.enum(['MinMax', 'Range', 'Percentile', 'Score']).default('MinMax'),
  min: z.number().default(0),
  max: z.number().default(100),
  missing: z.enum(['Error', 'Exclude']).default('Error'),
  digits: idx(6).default(2),
  enabled: z.boolean().default(true),
  source: str.default('')
})
const entry = z.strictObject({
  id,
  title: str,
  subtitle: str.default(''),
  aliases: str.default(''),
  group: str.default(''),
  rank: frame.optional(),
  previousRank: frame.optional(),
  values: z.record(id, z.number().nullable()),
  units: z.record(id, str).default({}),
  facts: z.record(id, str).default({}),
  series: z.record(id, z.number()).default({}),
  source: reference,
  claim: str.optional(),
  evidence: str.optional(),
  forecast: flag,
  media: z.array(id).max(100).default([]),
  voice: id.optional(),
  locked: flag,
  duration: z.number().min(0).max(86400).default(0),
  priority: z.number().default(0),
  chosen: flag,
  hidden: flag,
  reveal: idx(49).optional(),
  layout: idx(14).optional()
})
const rated = entry.extend({
  rank: frame,
  displayOrder: frame,
  score: z.number().optional(),
  tie: z.boolean(),
  breakdown: z.array(
    z.strictObject({ key: id, raw: z.number(), score: z.number(), weight: z.number(), points: z.number() })
  )
})
const scene = z.strictObject({
  id,
  kind: z.enum(purposes),
  heading: str,
  text: str,
  script: str,
  spoken: str,
  caption: str,
  translation: str.default(''),
  key: id.optional(),
  prompt: str,
  media: id.optional(),
  camera: z.int().min(-1).max(39),
  transition: z.enum(['Cut', 'Fade', 'Slide', 'Scale']),
  reveal: idx(49),
  sound: id.optional(),
  voice: id.optional(),
  voiceKey: str.optional(),
  locked: flag,
  edited: z.array(str).default([]),
  start: frame,
  frames: frame,
  delay: frame,
  voiceFrames: frame,
  seconds: z.number().nonnegative().max(86400).default(0)
})
const chapter = z.strictObject({
  id,
  custom: flag,
  item: id.optional(),
  rank: frame.optional(),
  revision: id,
  start: frame,
  frames: frame,
  locked: flag,
  scenes: z.array(scene).min(1).max(200)
})
export const issue = z.strictObject({
  level: z.enum(['Info', 'Warning', 'Error', 'Review', 'Passed']),
  code: id,
  item: id.optional(),
  scene: id.optional(),
  detail: str
})
export const rankingSchema = z
  .strictObject({
    schemaVersion: z.literal(1).default(1),
    id,
    projectId: id,
    sequenceId: id,
    createdAt: str,
    updatedAt: str,
    title: str.default(''),
    subtitle: str.default(''),
    description: str.default(''),
    category: idx(19).default(0),
    mode: z.enum(modes).default('Single'),
    count: idx(100).min(1).default(10),
    order: z.enum(['Countdown', 'First', 'Custom', 'Group', 'Joint']).default('Countdown'),
    custom: z.array(id).default([]),
    duration: z.number().positive().max(86400).default(900),
    pace: z.enum(['Equal', 'Weighted', 'Content', 'Custom']).default('Weighted'),
    actual: frame.default(0),
    datasetId: id,
    datasetRevision: str.default(''),
    sourceRevision: str.default(''),
    original: dataset.optional(),
    criteria: z.array(criterion).max(64),
    items: z.array(entry).max(5000),
    snapshot: z.array(rated).max(5000).default([]),
    chapters: z.array(chapter).max(5100).default([]),
    warnings: z.array(issue).default([]),
    ties: z.enum(['Competition', 'Dense', 'Ordinal', 'Priority']).default('Competition'),
    boundary: z.enum(['All', 'Priority', 'Select']).default('All'),
    year: str.default(''),
    closing: str.default(''),
    summary: z
      .enum([
        'Table',
        'Podium',
        'Top5',
        'Top10',
        'Bars',
        'Grid',
        'Dashboard',
        'Vertical',
        'Animated',
        'Closing'
      ])
      .default('Table'),
    style: idx(19).default(1),
    accent: z
      .string()
      .regex(/^#[0-9a-f]{6}$/i)
      .optional(),
    layout: idx(14).default(1),
    reveal: idx(49).default(0),
    winner: idx(9).default(4),
    format: str.default('{n}위'),
    suspense: z.number().min(0).max(20).default(0.4),
    delay: z.number().min(0).max(20).default(0.2),
    intensity: z.number().min(0).max(1).default(0.8),
    top3: z.boolean().default(true),
    special: z.boolean().default(true),
    hook: idx(9).default(0),
    tone: idx(9).default(0),
    protect: z.enum(['None', 'Winner', 'Top3', 'Upcoming', 'Custom']).default('Upcoming'),
    teaser: flag,
    skip: z.array(z.enum(purposes)).default([]),
    language: z.enum(['ko', 'en']).default('ko'),
    vertical: flag,
    width: frame,
    height: frame,
    frameRate: z.strictObject({ num: frame.min(1), den: frame.min(1) }),
    voice: z.enum(['None', 'Recorded', 'Local', 'External']).default('None'),
    speaker: str.default(''),
    speed: z.number().min(0.75).max(1.5).default(1),
    media: z.enum(['AI', 'StockImage', 'StockVideo', 'Local', 'Graphic', 'Mixed']).default('Mixed'),
    allowed: z.array(id).default([]),
    music: id.optional(),
    sound: id.optional(),
    ambience: id.optional(),
    camera: z.int().min(-1).max(39).default(0),
    automation: z.enum(automation).default('Semi'),
    auto: z.array(z.enum(stages)).default(() => stages.filter((t) => t !== 'Export')),
    status: z
      .enum(['Draft', 'Planning', 'Paused', 'Failed', 'Cancelled', 'Ready', 'Approved', 'Applied'])
      .default('Draft'),
    checkpoint: z.record(id, str).default({}),
    cost: z.literal(0).default(0),
    manifest: z.record(id, id).default({})
  })
  .refine(
    (r) =>
      new Set(r.items.map((x) => x.id)).size === r.items.length &&
      new Set(r.criteria.map((c) => c.id)).size === r.criteria.length
  )
export type RankingProject = z.infer<typeof rankingSchema>
export type Criterion = z.infer<typeof criterion>
export type Item = z.infer<typeof entry>
export type Ranked = z.infer<typeof rated>
export type RankingItem = Omit<Base, 'value'> & Ranked & { value?: number }
export type RankingDataset = Omit<Table, 'items'> & { items: RankingItem[] }
export type Chapter = z.infer<typeof chapter>
export type Scene = z.infer<typeof scene>
export type Issue = z.infer<typeof issue>
export const uid = () => crypto.randomUUID() as string
export const makeItem = (title = '', values: Item['values'] = {}, source?: Item['source']) =>
  entry.parse({
    id: uid(),
    title,
    values,
    source: source ?? {
      id: uid(),
      publisher: '',
      datasetName: '',
      unit: '',
      url: '',
      period: '',
      publication: '',
      accessed: '',
      method: '',
      notes: '',
      status: 'Missing'
    }
  })
export const metric = (name: string, weight = 100, unit = '') =>
  criterion.parse({ id: uid(), name, weight, unit })
export function blank(p: Project, ko = true): RankingProject {
  const { width, height, frameRate } =
    p.sequences.find((s) => s.id === p.activeSequenceId)?.settings ?? p.settings
  const now = new Date().toISOString()
  return rankingSchema.parse({
    id: uid(),
    projectId: p.id,
    sequenceId: p.activeSequenceId,
    createdAt: now,
    updatedAt: now,
    datasetId: uid(),
    criteria: [metric(ko ? '점수' : 'Score')],
    items: [],
    width,
    height,
    frameRate,
    vertical: height > width,
    language: ko ? 'ko' : 'en',
    format: ko ? '{n}위' : '#{n}'
  })
}
export const dataKey = (r: RankingProject) =>
  digest([
    r.items,
    r.criteria,
    r.mode,
    r.count,
    r.order,
    r.custom,
    r.ties,
    r.boundary,
    r.year,
    r.datasetId,
    r.original?.revision
  ])
export const fps = (r: RankingProject) => r.frameRate.num / r.frameRate.den
export function changed(r: RankingProject) {
  return r.datasetRevision !== dataKey(r)
}
export const on = (r: RankingProject, k: (typeof stages)[number]) => r.auto.includes(k)
export function problem(
  level: Issue['level'],
  code: string,
  detail = '',
  item?: string,
  scene?: string
): Issue {
  return { level, code, detail: detail.slice(0, 4000), item, scene }
}
