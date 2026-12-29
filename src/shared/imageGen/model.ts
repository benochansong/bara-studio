import { z } from 'zod'
import type { MediaAsset } from '../project'
const id = z.string().min(1).max(255),
  optional = z.string().max(255),
  text = z.string().max(16000),
  natural = z.int().nonnegative(),
  dim = z.int().min(64).max(8192),
  fraction = z.number().min(0).max(1)
export const tools = [
  'Generate',
  'Variation',
  'Inpaint',
  'Outpaint',
  'Upscale',
  'Resize',
  'Character'
] as const
export const providers = ['ComfyUI', 'OpenAI', 'Gemini', 'Resize'] as const
export const families = ['SD', 'SDXL', 'FLUX'] as const
export const modes = ['Local First', 'Local Only', 'Cloud Allowed', 'Manual', 'Custom Workflow'] as const
export const presets = [
  'Preview Draft',
  'Balanced',
  'High Quality',
  'Maximum Quality',
  'Low VRAM',
  'Custom'
] as const
export const sizes = {
  HD: [1280, 720],
  'Full HD': [1920, 1080],
  QHD: [2560, 1440],
  '4K': [3840, 2160],
  Shorts: [1080, 1920],
  Square: [1080, 1080],
  Portrait: [1080, 1350]
} as const
export const phases = [
  'Queued',
  'Preparing',
  'Uploading',
  'Generating',
  'Processing',
  'Downloading',
  'Saving',
  'Review',
  'Failed',
  'Unknown',
  'Cancelled',
  'Missing'
] as const
export const brushes = ['Brush', 'Rectangle', 'Polygon', 'Eraser'] as const
export const stroke = z.strictObject({
  kind: z.enum(brushes),
  radius: z.number().min(0.2).max(2048),
  points: z
    .array(z.tuple([natural.max(16384), natural.max(16384)]))
    .min(1)
    .max(5000)
})
export const mask = z
  .strictObject({
    width: dim,
    height: dim,
    invert: z.boolean(),
    feather: natural.max(96),
    expand: z.int().min(-64).max(64),
    protect: z.boolean(),
    paths: z.array(stroke).max(300)
  })
  .refine(
    (m) =>
      m.paths.reduce((n, p) => n + p.points.length, 0) <= 30000 &&
      m.paths.every((p) => p.points.every(([x, y]) => x <= m.width && y <= m.height))
  )
export type Mask = z.infer<typeof mask>
export type Stroke = z.infer<typeof stroke>
export const blank = (width: number, height: number): Mask => ({
  width,
  height,
  feather: 4,
  expand: 0,
  protect: true,
  invert: false,
  paths: []
})
export const server = z.strictObject({
  host: z.enum(['127.0.0.1', 'localhost', '[::1]']),
  port: z.int().min(1024).max(65535)
})
export type Server = z.infer<typeof server>
const lora = z.strictObject({
  name: id,
  strength: z.number().min(-2).max(2),
  family: z.enum(families),
  trigger: optional,
  license: optional
})
export const fits = ['Fit', 'Fill', 'Crop', 'Extend', 'Original'] as const
const params = z.strictObject({
  provider: z.enum(providers),
  family: z.enum(families),
  tool: z.enum(tools),
  model: optional,
  server,
  width: dim,
  height: dim,
  seed: z.int().min(-1).max(4294967295),
  steps: z.int().min(1).max(150),
  cfg: z.number().min(0).max(30),
  sampler: id,
  scheduler: id,
  denoise: fraction,
  clipSkip: natural.max(12),
  format: z.enum(['png', 'jpeg', 'webp']),
  quality: z.enum(['low', 'medium', 'high', 'auto']),
  fit: z.enum(fits),
  x: fraction,
  y: fraction,
  method: z.enum(['lanczos', 'bicubic']),
  sharp: fraction,
  smooth: fraction,
  loras: z.array(lora).max(6),
  control: optional,
  strength: z.number().min(0).max(2),
  from: fraction,
  to: fraction,
  mode: z.enum(modes),
  workflow: z.string().max(150000),
  unit: z.number().nonnegative().max(500),
  ceiling: z.number().nonnegative().max(500),
  budget: z.number().nonnegative().max(100000)
})
export type Params = z.infer<typeof params>
export const defaults = (): Params => ({
  provider: 'ComfyUI',
  server: { host: '127.0.0.1', port: 8188 },
  family: 'SD',
  model: '',
  tool: 'Generate',
  width: 768,
  height: 432,
  seed: -1,
  steps: 20,
  cfg: 7,
  sampler: 'euler',
  scheduler: 'normal',
  denoise: 0.62,
  clipSkip: 0,
  format: 'png',
  quality: 'medium',
  fit: 'Fit',
  x: 0.5,
  y: 0.5,
  method: 'lanczos',
  sharp: 0,
  smooth: 0,
  loras: [],
  control: '',
  strength: 0.7,
  from: 0,
  to: 1,
  mode: 'Local First',
  workflow: '',
  unit: 0,
  ceiling: 0,
  budget: 0
})
export function quality(family: Params['family'], i: number, portrait = false) {
  const [width, height] =
    family === 'SD'
      ? i === 0 || i === 4
        ? [512, 288]
        : [768, 432]
      : i === 0 || i === 4
        ? [768, 432]
        : [1280, 720]
  return {
    width: portrait ? height : width,
    height: portrait ? width : height,
    steps: ([10, 20, 28, 36, 14][i] ?? 20) + (family === 'SDXL' ? 4 : 0),
    cfg: family === 'FLUX' ? 1 : family === 'SDXL' ? 5 : 7
  }
}
export const job = z.strictObject({
  id: z.uuid(),
  project: id,
  board: optional,
  chapter: optional,
  scene: optional,
  shot: optional,
  chapterNo: natural,
  sceneNo: natural,
  shotNo: natural,
  doc: optional,
  version: optional,
  revision: natural,
  digest: optional,
  prompt: text,
  negative: text,
  profiles: z.array(id).max(100),
  style: optional,
  ref: optional,
  parent: optional,
  mask: mask.optional(),
  settings: params,
  at: natural,
  updated: natural,
  phase: z.enum(phases),
  remote: optional,
  reason: z.string().max(512),
  attempt: natural,
  retryOf: z.uuid().optional()
})
export type Job = z.infer<typeof job>
export const result = z.strictObject({
  id: z.uuid(),
  job: z.uuid(),
  media: id,
  width: dim,
  height: dim,
  originalWidth: dim,
  originalHeight: dim,
  bytes: natural,
  at: natural,
  ms: natural,
  hash: id,
  visual: id,
  flags: z.array(id).max(40),
  serverVersion: optional,
  reportedCost: z.number().nonnegative().nullable(),
  peak: natural.nullable(),
  frame: z.enum(['fit', 'fill']).optional(),
  status: z.enum(['Review', 'Approved', 'Rejected', 'Regenerate']),
  locked: z.boolean(),
  repeat: z.boolean(),
  star: z.boolean(),
  rating: natural.max(5),
  tags: z.array(id.max(100)).max(30),
  notes: z.string().max(2048),
  checks: z.array(id).max(32)
})
export type Result = z.infer<typeof result>
export const library = z
  .strictObject({
    v: z.literal(1),
    settings: params,
    favorites: z.array(id).max(500),
    jobs: z.array(job).max(4000),
    results: z.array(result).max(4000),
    templates: z.array(z.strictObject({ name: id, value: params })).max(64)
  })
  .refine((data) => {
    const ids = new Set(data.jobs.map((j) => j.id))
    return (
      ids.size === data.jobs.length &&
      data.results.every((x) => ids.has(x.job)) &&
      new Set(data.results.map((x) => x.job)).size === data.results.length &&
      new Set(data.results.map((x) => x.id)).size === data.results.length
    )
  })
export type Library = z.infer<typeof library>
export const empty = (): Library => ({
  v: 1,
  settings: defaults(),
  jobs: [],
  results: [],
  favorites: [],
  templates: []
})
export type Tool = Job['settings']['tool']
export type Status = {
  version: string
  device: string
  backend: string
  ram: number
  free: number
  total: number
  available: number
  running: number
  pending: number
  nodes: string[]
  models: Record<string, string[]>
  samplers: string[]
  schedulers: string[]
}
export type Progress = {
  id: string
  phase: Job['phase']
  step?: number
  total?: number
  remote?: string
  preview?: string
  available?: number
}
export type Output = { result: Result; asset: MediaAsset }
export type Answer = {
  error?: string
  status?: Status
  output?: Output
  remote?: string
  remaining?: number
  project?: number
  ticket?: string
  workflow?: string
  found?: Job[]
}
export const command = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('inspect'), server }),
  z.strictObject({
    action: z.enum(['estimate', 'reserve']),
    jobs: z.array(job).min(1).max(600),
    ko: z.boolean()
  }),
  z.strictObject({ action: z.literal('process'), job, ticket: optional }),
  z.strictObject({ action: z.literal('release'), ticket: z.uuid() }),
  z.strictObject({ action: z.literal('cancel'), id: z.uuid() }),
  z.strictObject({ action: z.literal('restore'), project: id }),
  z.strictObject({ action: z.literal('workflow') }),
  z.strictObject({
    action: z.enum(['reveal', 'export']),
    asset: id,
    metadata: z.boolean(),
    job: job.optional()
  })
])
export const imageQuery = z.strictObject({ op: z.literal('imageGen'), value: command })
export type Command = z.infer<typeof command>
