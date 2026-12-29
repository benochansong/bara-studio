import { config, reading } from '../korean/model'
import { z } from 'zod'
const id = z.string().min(1).max(255),
  ms = z.int().min(0).max(10000),
  line = z.string().min(1).max(2000)
export const profiles = [
  'Original',
  'Natural',
  'Clean',
  'Broadcast',
  'Documentary',
  'YouTube',
  'Podcast',
  'Custom'
] as const
export const settings = z.object({
  provider: z.enum(['windows', 'azure', 'piper']).default('windows'),
  voice: id,
  locale: id,
  model: id.default('SAPI'),
  rate: z.number().min(0.7).max(2).default(1),
  native: z.boolean().default(false),
  pitch: z.number().min(-4).max(4).default(0),
  gain: z.number().min(-24).max(12).default(0),
  profile: z.enum(profiles).default('Original'),
  comma: ms.default(150),
  pause: ms.default(350),
  paragraph: ms.default(700),
  chapter: ms.default(1200),
  style: id.default('Neutral')
})
export type Settings = z.infer<typeof settings>
export type Voice = Pick<Settings, 'provider' | 'voice' | 'locale' | 'model'> & {
  gender: string
  age: string
  sampleRate: number
}
export const input = z.object({
  text: line,
  spoken: line,
  settings,
  cacheSalt: z.string().max(256).optional()
})
export type Input = z.infer<typeof input>
export const quality = z.object({
  samples: z
    .int()
    .positive()
    .max(48000 * 600),
  peak: z.number(),
  rms: z.number(),
  clipped: z.int(),
  leading: z.int(),
  trailing: z.int(),
  longest: z.int(),
  peaks: z.array(z.number()).max(128),
  warnings: z.array(id)
})
export type Quality = z.infer<typeof quality>
const take = input.extend({
  reading: reading.optional(),
  id,
  hz: z.int().positive(),
  asset: id,
  raw: id,
  quality,
  rawQuality: quality,
  created: z.iso.datetime(),
  cost: z.number().nonnegative().nullable(),
  ms: z.number().nonnegative(),
  cache: z.boolean(),
  locked: z.boolean().optional()
})
export type Take = z.infer<typeof take>
const segment = z.object({
  reading: reading.optional(),
  id,
  text: line,
  spoken: line.optional(),
  speaker: id,
  paragraph: z.int().nonnegative(),
  chapter: z.int().nonnegative(),
  before: ms.default(0),
  after: ms.optional(),
  locked: z.boolean().default(false),
  reviewed: z.boolean().default(false),
  active: id.optional(),
  takes: z.array(take).max(200),
  failed: z.boolean().optional()
})
export type Segment = z.infer<typeof segment>
const speaker = z.object({ id, name: id, settings, track: id.optional() })
export type Speaker = z.infer<typeof speaker>
const stamp = z
  .object({
    id,
    speaker: id,
    start: z.int().nonnegative(),
    end: z.int().positive(),
    gap: z.int().nonnegative(),
    take: id,
    clip: id.optional(),
    cue: id.optional(),
    generatedText: z.string().max(10000).optional(),
    track: id.optional()
  })
  .refine((t) => t.start < t.end)
export type Stamp = z.infer<typeof stamp>
export const narration = z
  .object({
    version: z.literal(1),
    original: z.string().max(500000),
    pendingSplit: z.boolean().optional(),
    korean: config.optional(),
    englishTerms: z
      .array(
        z.object({
          source: z.string().regex(/^[a-zA-Z][a-zA-Z'-]{0,63}$/),
          spoken: z.string().trim().min(1).max(128)
        })
      )
      .max(100)
      .optional(),
    speakers: z.array(speaker).min(1).max(128),
    segments: z.array(segment).max(5000),
    favorites: z.array(id),
    placed: z
      .object({
        planId: id,
        sourceRevision: id,
        scriptRevision: id,
        origin: z.int().nonnegative(),
        captions: z.enum(['original', 'spoken', 'off']),
        strategy: id,
        duck: z.boolean(),
        timing: z.array(stamp)
      })
      .optional()
  })
  .refine(
    (d) =>
      new Set(d.speakers.map((a) => a.id)).size === d.speakers.length &&
      new Set(d.segments.map((s) => s.id)).size === d.segments.length &&
      d.segments.every((s) => d.speakers.some((x) => x.id === s.speaker))
  )
export type Draft = z.infer<typeof narration>
export function empty(v: Voice): Draft {
  return {
    version: 1,
    original: '',
    speakers: [{ id: crypto.randomUUID(), name: '01', settings: settings.parse(v) }],
    segments: [],
    favorites: []
  }
}
export const current = (s: Segment) => s.takes.find((v) => v.id === s.active)
export const getSpeaker = (d: Draft, s: Segment) => d.speakers.find((f) => f.id === s.speaker)!
