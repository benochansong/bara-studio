import { z } from 'zod'
import { rates, rational } from '../oneclick/model'
export const modes = [
  'Highlights',
  'Chapter',
  'Ranking',
  'Top3',
  'Summary',
  'Sentence',
  'Quote',
  'Data',
  'Learning',
  'QA',
  'Interview',
  'Story',
  'Compare',
  'Trailer',
  'Manual',
  'Script',
  'Images',
  'Table',
  'Audio',
  'Custom',
  'Top5',
  'Top10',
  'Winner',
  'Versus',
  'Quiz'
] as const
export const layouts = [
  'Auto',
  'Fit',
  'Center',
  'Subject',
  'Face',
  'Speaker',
  'Group',
  'Pan',
  'Detail',
  'Split',
  'Inset',
  'Manual',
  'Graphic'
] as const
export const platforms = [
  'YouTube Shorts',
  'Instagram Reels',
  'TikTok',
  'Vertical HD',
  'Vertical 4K',
  'Square',
  'Portrait',
  'Custom'
] as const
export const uid = () => crypto.randomUUID() as string
const id = z.string().max(512),
  body = z.string().max(4000),
  n = z.int().nonnegative().max(1e9),
  u = z.number().min(0).max(1),
  idx = (k: number) => z.int().min(0).max(k)
export const region = z.strictObject({
  kind: z.enum(['Person', 'Face', 'Speaker', 'Object', 'Text', 'Graphic', 'Custom']),
  x: u,
  y: u,
  w: u,
  h: u,
  locked: z.boolean(),
  priority: idx(10)
})
export const point = z.strictObject({ frame: n, x: u, y: u, confidence: u })
export type Point = z.infer<typeof point>
export const settings = z.strictObject({
  mode: z.enum(modes).default('Highlights'),
  platform: z.enum(platforms).default('YouTube Shorts'),
  width: z.int().min(240).max(4096).multipleOf(2).default(1080),
  height: z.int().min(240).max(4096).multipleOf(2).default(1920),
  fps: z.enum(rates).default('30'),
  duration: z.int().min(15).max(180).default(30),
  min: z.int().min(1).max(180).default(15),
  max: z.int().min(15).max(180).default(180),
  count: idx(60).default(3),
  threshold: idx(100).default(35),
  overlap: u.default(0.15),
  weights: z
    .array(idx(100))
    .length(8)
    .default(() => [20, 20, 15, 10, 10, 10, 10, 5]),
  intro: z.boolean().default(true),
  ending: z.boolean().default(true),
  combine: z.boolean().default(true),
  language: z.enum(['ko', 'en']).default('ko'),
  style: idx(10).default(0),
  caption: idx(20).default(4),
  hook: idx(14).default(0),
  end: idx(9).default(1),
  pace: idx(5).default(1),
  camera: idx(13).default(0),
  template: idx(60).default(0),
  layout: z.enum(layouts).default('Auto'),
  layoutVariant: idx(11).default(0),
  ratio: u.default(0.5),
  zoom: z.number().min(1).max(3).default(1),
  focusX: u.default(0.5),
  focusY: u.default(0.5),
  strength: u.default(0.85),
  smooth: u.default(0.75),
  dead: u.default(0.025),
  speed: u.default(0.4),
  ahead: idx(60).default(3),
  hold: idx(120).default(6),
  regions: z.array(region).max(12).default([]),
  safe: z.tuple([u, u, u, u]).default([0.075, 0.09, 0.145, 0.18]),
  fontSize: z.int().min(22).max(120).default(58),
  captionY: u.default(0.73),
  graphicY: u.default(0.4),
  accent: z
    .string()
    .regex(/^#[a-f0-9]{6}$/i)
    .default('#52e5cd'),
  audio: z.enum(['Original', 'Silent', 'Local']).default('Original'),
  gain: z.number().min(-60).max(12).default(-1),
  music: id.default(''),
  copy: z.boolean().default(false),
  prefix: id.default('Short'),
  suffix: id.default(''),
  quality: z.int().min(14).max(32).default(19),
  rights: z.boolean().default(false),
  sample: z.boolean().default(false),
  from: n.default(0),
  to: n.default(0),
  source: id.default(''),
  asset: id.default(''),
  voice: id.default(''),
  suspectBurn: z.boolean().default(false),
  script: z.string().max(50000).default(''),
  data: z.string().max(500000).default(''),
  title: id.default(''),
  quiz: z
    .strictObject({
      question: id,
      options: z.array(id).min(2).max(6),
      answer: idx(5),
      explanation: body,
      verified: z.boolean()
    })
    .optional()
})
export type Options = z.infer<typeof settings>
export const input = z.strictObject({
  schemaVersion: z.literal(1),
  id: z.uuid(),
  sourceProjectId: id,
  sourceSequenceId: id,
  sourceRevision: id,
  sourceRate: z.strictObject({ num: n.positive(), den: n.positive() }),
  sourceFrames: n,
  createdAt: z.int().nonnegative(),
  options: settings
})
export type ShortsProductionRequest = z.infer<typeof input>
export const segment = z.strictObject({
  from: n,
  to: n,
  kind: z.enum(['Source', 'Graphic', 'Generated', 'Chart', 'Still']),
  title: id,
  text: body,
  caption: body,
  visual: id,
  voice: id,
  chapter: id,
  rank: idx(10000),
  item: id,
  score: z.number().nullable(),
  reference: body,
  locked: z.boolean(),
  sourceId: id,
  minimum: n,
  offset: n,
  span: n,
  topic: id
})
export type Segment = z.infer<typeof segment>
export const section = (v: Partial<Segment>): Segment => ({
  from: 0,
  to: 0,
  kind: 'Generated',
  title: '',
  text: '',
  caption: v.text ?? '',
  visual: '',
  voice: '',
  chapter: '',
  rank: 0,
  item: '',
  score: null,
  reference: '',
  locked: false,
  sourceId: '',
  minimum: 1,
  offset: 0,
  span: 0,
  topic: '',
  ...v
})
export const candidate = z.strictObject({
  id: z.uuid(),
  title: id,
  mode: z.enum(modes),
  description: body,
  keywords: z.array(id).max(32),
  hook: id,
  closing: id,
  duration: n.positive(),
  segments: z.array(segment).min(1).max(400),
  scores: z.array(idx(100)).length(8),
  score: idx(100),
  warnings: z.array(id).max(80),
  reasons: z.array(id).max(40),
  status: z.enum(['Pending', 'Approved', 'Rejected']),
  locked: z.boolean(),
  selected: z.boolean(),
  options: settings.optional(),
  created: z.int().nonnegative()
})
export type ShortsCandidate = z.infer<typeof candidate>
export type Candidate = ShortsCandidate
export const mapping = z.strictObject({
  start: n,
  end: n,
  from: n.nullable(),
  to: n.nullable(),
  kind: z.enum(['Source', 'Graphic', 'Generated', 'Chart', 'Still', 'Hold']),
  sourceId: id,
  media: id,
  rate: z.number().nonnegative()
})
export const plan = z.strictObject({
  id: z.uuid(),
  request: input,
  candidate,
  sequence: id,
  mapping: z.array(mapping).max(1200),
  tracking: z.array(point).max(5000),
  revision: id,
  stage: id,
  criteria: body,
  diagnostics: z.array(id).max(120),
  elapsed: n
})
export type ShortsSequencePlan = z.infer<typeof plan>
export const result = z.strictObject({
  id: id,
  projectId: id,
  sequenceId: id,
  title: id,
  durationFrames: n,
  files: z.array(z.string().max(4096)),
  warnings: z.array(id),
  quality: id,
  createdAt: z.int()
})
export type ShortsResult = z.infer<typeof result>
export const rate = (o: Options) => {
  const f = rational(o.fps)
  return f.num / f.den
}
export const frameCount = (o: Options) => Math.round(o.duration * rate(o))
export const clock = (p: ShortsSequencePlan, n: number, reverse = false) => {
  const hit = p.mapping.find((m) =>
    reverse ? m.from !== null && m.to !== null && n >= m.from && n < m.to : n >= m.start && n < m.end
  )
  if (!hit || hit.from === null || hit.to === null) return null
  const { start, end, from, to } = hit
  return reverse
    ? start + Math.floor(((n - from) * (end - start)) / (to - from))
    : from + Math.floor(((n - start) * (to - from)) / (end - start))
}
