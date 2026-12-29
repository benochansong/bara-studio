import { z } from 'zod'
export const inputs = [
  'Topic',
  'Script',
  'Document',
  'Data',
  'Image',
  'Audio',
  'Article',
  'Ranking',
  'Presentation',
  'Story',
  'Existing',
  'Mixed'
] as const
export const modes = ['Planning', 'Guided', 'Assisted', 'Semi', 'Full', 'Batch', 'Custom'] as const
export const switches = ['Camera', 'Graphics', 'Editing', 'Subtitles', 'Mix', 'Match', 'Prompts'] as const
export const rates = ['23.976', '24', '25', '29.97', '30', '50', '59.94', '60'] as const
export type Rate = (typeof rates)[number]
export function rational(f: Rate) {
  return f.includes('.') ? { num: Math.round(Number(f)) * 1000, den: 1001 } : { num: Number(f), den: 1 }
}
const uid = () => crypto.randomUUID() as string,
  small = z.string().max(500),
  body = z.string().max(160000)
const dimension = z.int().min(240).max(4096).multipleOf(2)
export const request = z.strictObject({
  id: z.uuid().default(uid),
  schemaVersion: z.literal(1).default(1),
  projectId: z.uuid().default(uid),
  sourceId: small.default(''),
  createdAt: z.int().nonnegative().default(Date.now),
  title: small.default(''),
  topic: small.trim().min(1),
  description: z.string().max(4000).default(''),
  productionMode: z.enum(modes).default('Semi'),
  contentType: z.int().min(0).max(12).default(0),
  inputType: z.enum(inputs).default('Topic'),
  targetAudience: small.default(''),
  channel: small.default(''),
  language: z.enum(['ko', 'en']).default('ko'),
  targetDuration: z.int().min(15).max(3600).default(900),
  durationTolerance: z.int().min(0).max(600).default(5),
  durationMode: z.enum(['Strict', 'Flexible', 'Content']).default('Strict'),
  width: dimension.default(1920),
  height: dimension.default(1080),
  frameRate: z.enum(rates).default('30'),
  visualStyle: z.int().min(0).max(10).default(0),
  editingStyle: z.int().min(0).max(19).default(3),
  cameraStyle: z.int().min(0).max(9).default(1),
  graphicStyle: z.int().min(0).max(9).default(0),
  narration: z.enum(['None', 'Local', 'Recorded']).default('None'),
  voice: small.default(''),
  speed: z.number().min(0.7).max(2).default(1),
  recording: small.default(''),
  subtitles: z.enum(['Auto', 'Bilingual', 'Off']).default('Auto'),
  translation: body.default(''),
  music: small.default(''),
  sound: small.default(''),
  ambience: small.default(''),
  mediaStrategy: z.enum(['Mixed', 'Library', 'Graphics', 'Images', 'Videos', 'Charts']).default('Mixed'),
  assets: z.array(small).max(2000).default([]),
  source: z.string().max(4000).default(''),
  sample: z.boolean().default(false),
  script: body.default(''),
  original: body.default(''),
  data: z.string().max(1000000).default(''),
  template: z.int().min(0).max(40).default(0),
  auto: z.array(z.enum(switches)).default(() => [...switches]),
  approved: z.boolean().default(false),
  rights: z.boolean().default(false),
  copyMedia: z.boolean().default(false),
  localOnly: z.literal(true).default(true),
  budget: z.number().min(0).max(1e6).default(0),
  quality: z.int().min(14).max(32).default(18),
  encoder: z.enum(['cpu', 'auto', 'nvenc', 'amf', 'qsv']).default('cpu'),
  overrides: z
    .array(
      z.strictObject({
        index: z.int().nonnegative(),
        image: small,
        locked: z.boolean(),
        caption: z.string().max(4000)
      })
    )
    .max(1000)
    .default([])
})
export type VideoProductionRequest = z.infer<typeof request>
export type Request = VideoProductionRequest
export const buildRequest = (x: z.input<typeof request>) => request.parse(x)
export function frames(r: Request) {
  const { num, den } = rational(r.frameRate)
  return Math.round((r.targetDuration * num) / den)
}
export const shot = z.strictObject({
  id: small,
  chapter: small,
  heading: small,
  script: z.string().max(4000),
  caption: z.string().max(4000),
  spoken: z.string().max(4000),
  prompt: z.string().max(4000),
  media: small,
  choices: z.array(small).max(10),
  voice: small,
  start: z.int().nonnegative(),
  frames: z.int().positive(),
  locked: z.boolean()
})
export type Shot = z.infer<typeof shot>
export const creator = z.strictObject({
  request,
  scenes: z.array(shot).max(2000),
  sourceRevision: small,
  revision: small,
  started: z.int().nonnegative(),
  elapsed: z.number().nonnegative(),
  skips: z.array(z.int()),
  reviewed: small,
  notices: z.array(small).max(1000)
})
export type Context = z.infer<typeof creator>
export function estimate(r: Request) {
  return Math.round(
    (((((r.width * r.height) / 2073600) * Number(r.frameRate)) / 30) * 12 + 0.192) * 125000 * r.targetDuration
  )
}
export function order(graph: readonly (readonly number[])[]) {
  const seen = new Set<number>(),
    path = new Set<number>(),
    out: number[] = []
  function visit(i: number) {
    if (!graph[i - 1] || path.has(i)) throw Error('dependency')
    if (seen.has(i)) return
    path.add(i)
    graph[i - 1].forEach(visit)
    path.delete(i)
    seen.add(i)
    out.push(i)
  }
  graph.forEach((_, i) => visit(i + 1))
  return out
}
