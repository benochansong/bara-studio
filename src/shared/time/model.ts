import { z } from 'zod'
import { mark } from '../animation/model'
const frame = z.int().min(0).max(1e9),
  positive = z.number().min(0.01).max(100),
  pct = z.number().min(0).max(1)
export const sampling = ['sample', 'nearest', 'blend', 'motion', 'flow'] as const
export const audioModes = ['pitch', 'varispeed', 'mute', 'original', 'detach'] as const
export const policies = ['source', 'timeline', 'ripple', 'gap', 'target'] as const
export const timeModes = ['constant', 'speed', 'time', 'freeze', 'loop', 'ping', 'lapse'] as const
export const qualities = ['draft', 'standard', 'high', 'maximum'] as const
export const interpolation = z.object({
  method: z.enum(sampling),
  quality: z.enum(qualities),
  strength: pct,
  cut: z.boolean(),
  interval: z.number().min(0.001).max(60),
  fallback: z.enum(['sample', 'blend']),
  samples: z.int().min(1).max(16),
  flicker: pct
})
export const keyList = z
  .array(mark)
  .max(4096)
  .refine(
    (a) =>
      new Set(a.map((k) => k.id)).size === a.length &&
      a.every(
        (k, i) =>
          k.frame >= 0 &&
          (!i || k.frame > a[i - 1].frame) &&
          (!k.easing ||
            (k.easing.y1 >= 0 &&
              k.easing.y1 <= 1 &&
              k.easing.y2 >= k.easing.y1 &&
              k.easing.y2 <= 1 &&
              k.easing.x2 >= k.easing.x1))
      )
  )
// Clip owns absolute source range, start and length. Mapping values are relative to the source In.
export const mapping = z
  .strictObject({
    schemaVersion: z.literal(1),
    id: z.string().min(1).max(128),
    mode: z.enum(timeModes),
    rate: positive,
    reverse: z.boolean(),
    back: positive,
    offset: frame,
    anchor: z.number().min(0).max(1e6),
    keys: keyList,
    hold: frame,
    turn: pct,
    crossfade: frame,
    policy: z.enum(policies),
    end: z.enum(['cancel', 'hold', 'loop', 'reduce', 'shorten']),
    audio: z.enum(audioModes),
    reverseAudio: z.boolean(),
    animation: z.enum(['timeline', 'source']),
    camera: z.enum(['inherit', 'source', 'timeline', 'reverse', 'fit']),
    originalFrames: frame.min(1),
    interpolation,
    captureInterval: z.number().positive().optional(),
    inserts: z
      .array(
        z.strictObject({ at: frame, length: frame.min(1), source: z.number().min(0), replace: z.boolean() })
      )
      .max(1000)
      .optional(),
    preset: z.int().min(1).max(40).optional()
  })
  .refine(
    (m) =>
      (!['speed', 'time'].includes(m.mode) ||
        (m.keys.length >= 2 &&
          m.keys[0].frame === 0 &&
          m.keys.every((k) => (m.mode === 'time' ? k.value >= 0 : Math.abs(k.value) <= 100)))) &&
      (!m.inserts || m.inserts.every((x, i, a) => !i || a[i - 1].at + a[i - 1].length <= x.at))
  )
export const methods = ['speed', 'trim', 'hold', 'loop', 'image', 'balanced', 'custom'] as const
export const allocations = ['equal', 'proportional', 'weighted', 'ratio', 'minimum', 'custom'] as const
export const matchOptions = z.object({
  min: positive,
  max: positive,
  minimum: frame.min(1),
  maximum: frame.min(1),
  strategy: z.enum(methods),
  allocation: z.enum(allocations),
  priority: z.array(z.enum(['image', 'speed', 'trim', 'hold', 'loop'])).max(5),
  style: z.int().min(0).max(9)
})
export const library = z.object({
  presets: z.array(z.object({ name: z.string().min(1).max(80), mapping })).max(128),
  match: matchOptions.optional()
})
export type Mapping = z.infer<typeof mapping>
export type Match = z.infer<typeof matchOptions>
export type Method = Mapping['interpolation']['method']
export const defaults = (duration: number): Mapping => ({
  schemaVersion: 1,
  id: crypto.randomUUID(),
  mode: 'constant',
  rate: 1,
  back: 1,
  reverse: false,
  offset: 0,
  anchor: 0,
  keys: [],
  hold: 0,
  turn: 0,
  crossfade: 0,
  policy: 'source',
  end: 'cancel',
  audio: 'pitch',
  reverseAudio: true,
  animation: 'timeline',
  camera: 'inherit',
  originalFrames: duration,
  interpolation: {
    method: 'sample',
    quality: 'standard',
    strength: 1,
    cut: true,
    interval: 0.12,
    fallback: 'blend',
    samples: 1,
    flicker: 0
  }
})
