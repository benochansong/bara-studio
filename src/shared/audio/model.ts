import { z } from 'zod'
import type { TimelineClip, TimelineTrack } from '../project'

export const roles = [
  'narration',
  'music',
  'soundEffects',
  'ambience',
  'dialogue',
  'interview',
  'voiceOver',
  'foley',
  'design',
  'effects',
  'custom'
] as const
export type Role = (typeof roles)[number]
export const palette = [
  '#4285FF',
  '#22C55E',
  '#F59E0B',
  '#A855F7',
  '#06B6D4',
  '#2DD4BF',
  '#60A5FA',
  '#FB7185',
  '#818CF8',
  '#F97316',
  '#94A3B8'
]
export const roleOf = (t: Pick<TimelineTrack, 'id' | 'role' | 'name'>): Role =>
  t.role ??
  roles.find((r) => r === t.name) ??
  roles.slice(0, 4)[Number(t.id.match(/^A([1-4])$/)?.[1]) - 1] ??
  'custom'
const id = z.string().min(1).max(255),
  sample = z.int().min(0).max(2e12),
  db = z.number().min(-120).max(24)
export const hzSchema = z.union([z.literal(44100), z.literal(48000), z.literal(96000)])
export const interpolations = ['linear', 'hold', 'smooth', 'in', 'out', 'bezier'] as const
export const fades = ['linear', 'power', 'exp', 'log', 's', 'bezier'] as const
const unit = z.number().min(0).max(1)
const point = z.strictObject({
  id,
  sample,
  valueDb: db,
  mode: z.enum(interpolations),
  handleIn: unit.optional(),
  handleOut: unit.optional()
})
export const points = z
  .array(point)
  .max(100000)
  .refine(
    (a) =>
      a.every((x, i) => !i || x.sample > a[i - 1].sample) && new Set(a.map((x) => x.id)).size === a.length
  )
export type Point = z.infer<typeof point>
export const curve = z.strictObject({
  type: z.enum(fades),
  a: unit.optional(),
  b: unit.optional(),
  reverse: z.boolean().optional(),
  level: db.optional()
})
export type Curve = z.infer<typeof curve>
export const channels = ['stereo', 'mono', 'left', 'right', 'swap'] as const
export const settings = z.strictObject({
  version: z.literal(1),
  hz: hzSchema,
  head: sample.optional(),
  tail: sample.optional(),
  sync: z.int().optional(),
  locked: z.boolean().optional(),
  mode: z.enum(channels).optional(),
  invert: z.boolean().optional(),
  balance: z.number().min(-100).max(100).optional(),
  points: points.optional(),
  bypass: z.boolean().optional(),
  inCurve: curve.optional(),
  outCurve: curve.optional(),
  crossIn: id.optional(),
  inHandle: sample.optional(),
  outHandle: sample.optional(),
  crossOut: id.optional(),
  group: id.optional(),
  normalization: z
    .strictObject({
      method: z.enum(['peak', 'rms', 'lufs']),
      target: z.number().min(-120).max(0),
      maxGain: db,
      ceiling: db
    })
    .optional(),
  silences: z
    .array(z.tuple([sample, sample]))
    .max(50000)
    .optional()
})
export const trackFields = {
  role: z.enum(roles).optional(),
  route: z.literal('master').optional(),
  automation: points.optional(),
  automationHz: hzSchema.optional()
}
export const markerKinds = [
  'general',
  'narrationStart',
  'narrationEnd',
  'musicStart',
  'musicEnd',
  'fx',
  'silence',
  'beat',
  'chapter',
  'custom'
] as const
export const marker = z.strictObject({
  id,
  name: id,
  kind: z.enum(markerKinds),
  scope: z.enum(['sequence', 'clip', 'source']),
  target: id.optional(),
  sample,
  hz: hzSchema,
  color: z.string().regex(/^#[a-f0-9]{6}$/i)
})
export const markers = z
  .array(marker)
  .max(50000)
  .refine((a) => new Set(a.map((x) => x.id)).size === a.length)
export type AudioMarker = z.infer<typeof marker>
export const outputPrefs = z.strictObject({
  sample: hzSchema,
  depth: z.enum(['pcm_s16le', 'pcm_s24le', 'pcm_f32le']),
  channels: z.enum(['mono', 'stereo', 'source']),
  pre: z.boolean(),
  effects: z.boolean(),
  automation: z.boolean(),
  template: z.string().max(120)
})
export type Preferences = z.infer<typeof outputPrefs>
export const stream = z.object({
  index: z.int().nonnegative(),
  sample: z.number().positive(),
  channels: z.int().positive(),
  layout: z.string().max(256),
  codec: z.string().max(128),
  bits: z.number().nonnegative().nullable(),
  language: z.string().max(128),
  duration: z.number().nonnegative(),
  count: sample
})
export type AudioStream = z.infer<typeof stream>
export type Clip = Extract<TimelineClip, { type: 'audio' }>
export type Settings = z.infer<typeof settings>
export type Hz = z.infer<typeof hzSchema>
export type Track = Omit<TimelineTrack, 'clips'>
export const isSound = (c: TimelineClip): c is Clip => c.type === 'audio'
export const baseSettings = (c: Clip, hz: Hz): Settings => c.audio.edit ?? { version: 1, hz }
