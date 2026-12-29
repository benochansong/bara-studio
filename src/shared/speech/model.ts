import { z } from 'zod'
import { speaker, highlight } from '../subtitles/model'
import { highlightDefaults } from '../subtitles/styles'
import { config, defaults } from '../subtitles/options'
export const names = ['tiny', 'base', 'small', 'medium', 'large-v3', 'large-v3-turbo'] as const
export const model = z.enum(names)
export type Model = z.infer<typeof model>
export const id = z.string().min(1).max(255)
const time = z.number().min(0).max(3600000),
  prob = z.number().min(0).max(1)
export const sources = [
  'sequence',
  'range',
  'clip',
  'track',
  'narration',
  'media',
  'voice',
  'recording',
  'master'
] as const
export const source = z
  .object({ kind: z.enum(sources), id, from: time, to: time, offset: time })
  .refine((x) => x.to > x.from)
export type Source = z.infer<typeof source>
export const options = z
  .strictObject({
    model,
    device: z.enum(['cpu', 'cuda', 'auto']),
    precision: z.enum(['auto', 'float16', 'float32', 'int8', 'int8_float16']),
    language: z.string().regex(/^([a-z]{2,3})?$/),
    words: z.boolean(),
    vad: z.boolean(),
    beam: z.int().min(1).max(10),
    temperature: prob,
    prompt: z.string().max(512),
    previous: z.boolean(),
    threshold: prob,
    silence: z.int().min(100).max(5000),
    pad: z.int().min(0).max(2000),
    chunk: z.int().min(15).max(300),
    overlap: z.int().min(0).max(10)
  })
  .refine((o) => o.chunk > 2 * o.overlap)
export type Options = z.infer<typeof options>
export const balanced: Options = {
  model: 'small',
  device: 'auto',
  precision: 'auto',
  language: '',
  words: true,
  chunk: 60,
  overlap: 2,
  threshold: 0.45,
  silence: 450,
  pad: 250,
  beam: 3,
  prompt: '',
  vad: true,
  temperature: 0,
  previous: false
}
const body = { text: z.string().min(1).max(10000), start: time, end: time }
const word = z.object({ ...body, confidence: prob.optional() }).refine((x) => x.end > x.start)
export type Word = z.infer<typeof word>
const part = z
  .object({ ...body, words: z.array(word).max(5000), log: z.number().nullable(), silence: prob.nullable() })
  .refine((x) => x.start < x.end)
export const states = [
  'pending',
  'matched',
  'review',
  'omission',
  'insertion',
  'repeat',
  'number',
  'low',
  'approved',
  'ignored',
  'order',
  'terms',
  'pause'
] as const
export const segment = part.safeExtend({
  id,
  edited: z.string().max(10000).optional(),
  speaker: id.optional(),
  locked: z.boolean(),
  status: z.enum(states),
  script: id.optional(),
  linked: z
    .array(z.object({ id, take: id.optional() }))
    .max(128)
    .optional(),
  rawStart: time,
  rawEnd: time
})
export type Segment = z.infer<typeof segment>
export const workerResult = z.object({
  parts: z.array(part).max(50000),
  spans: z.array(z.tuple([time, time])).max(100000),
  language: z.string().max(16),
  probability: prob.nullable(),
  duration: time,
  identity: id,
  version: id,
  metrics: z.object({
    seconds: time,
    load: time,
    cpu: z.number(),
    peak: z.number(),
    hits: z.int(),
    total: z.int(),
    device: id,
    precision: id,
    wall: time.optional(),
    extraction: time.optional()
  })
})
export type Result = z.infer<typeof workerResult>
export const modes = ['sentence', 'meaning', 'word', 'fixed', 'pause', 'custom'] as const
export const caption = z.object({
  config,
  mode: z.enum(modes),
  highlight,
  labels: z.boolean(),
  target: id.optional(),
  track: id.optional(),
  style: z.int().min(1).max(50)
})
export const preset = (lang: string): z.infer<typeof caption> => {
  const cfg = defaults()
  cfg.policy = 'new'
  cfg.mode = 'timed'
  cfg.options = {
    ...cfg.options,
    chars: lang === 'en' ? 38 : 20,
    min: 1,
    cps: lang === 'en' ? 20 : 12,
    pause: 0.55
  }
  return {
    config: cfg,
    mode: 'sentence',
    highlight: { ...highlightDefaults, mode: 'off' },
    labels: false,
    style: 1
  }
}
export const transcript = workerResult
  .omit({ parts: true })
  .extend({
    id,
    versionTag: z.literal(1),
    projectId: id,
    sequenceId: id,
    provider: z.literal('faster-whisper'),
    source,
    sourceRevision: id,
    options,
    segments: z.array(segment).max(50000),
    speakers: z.array(speaker).max(2000),
    created: z.iso.datetime(),
    updated: z.iso.datetime(),
    caption,
    script: z.string().max(500000).optional(),
    scriptRevision: id.optional(),
    warnings: z.array(id).max(5000)
  })
  .refine(
    (x) =>
      new Set(x.segments.map((s) => s.id)).size === x.segments.length &&
      x.segments.every(
        (s) => s.end <= x.source.offset + x.duration + 0.01 && s.start >= x.source.offset - 0.01
      )
  )
export type Transcript = z.infer<typeof transcript>
export const shown = (s: Segment) => s.edited ?? s.text
export function confidence(s: Segment) {
  return s.words.length && s.words.every((w) => w.confidence != null)
    ? s.words.reduce((n, w) => n + w.confidence!, 0) / s.words.length
    : undefined
}
