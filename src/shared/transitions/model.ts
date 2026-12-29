import { z } from 'zod'
import { curve } from '../animation/model'
const id = z.string().min(1).max(320),
  uint = z.int().min(0).max(4294967295),
  unit = z.number().min(0).max(1),
  color = z.string().regex(/^#[0-9a-f]{6}$/i)
export const easings = [
  'linear',
  'ease-in',
  'ease-out',
  'ease-in-out',
  'smooth',
  'cubic-bezier',
  'custom'
] as const
export const alignments = ['center', 'start', 'end'] as const
export const styles = [
  'documentary',
  'educational',
  'economic',
  'ranking',
  'cinematic',
  'emotional',
  'dynamic',
  'shorts',
  'minimal',
  'custom'
] as const
export const params = z.strictObject({
  intensity: unit,
  reverse: z.boolean(),
  speed: z.number().min(0.1).max(4),
  angle: z.number().min(-360).max(360),
  distance: unit,
  feather: unit,
  blur: unit,
  overscan: unit,
  x: unit,
  y: unit,
  border: unit,
  color,
  background: color,
  invert: z.boolean(),
  size: z.number().min(0.1).max(5),
  rotation: z.number().min(-360).max(360),
  zoom: z.number().min(0).max(5),
  startScale: z.number().min(0.1).max(4),
  endScale: z.number().min(0.1).max(4),
  focus: z.boolean(),
  radius: z.number().min(0).max(200),
  samples: z.int().min(2).max(32),
  quality: z.enum(['draft', 'full']),
  exposure: z.number().min(0).max(4),
  glow: unit,
  spread: unit,
  distortion: unit,
  noise: unit,
  rgb: unit,
  pixel: z.int().min(1).max(512),
  block: z.int().min(1).max(512),
  frequency: z.number().min(0.1).max(60),
  axis: z.enum(['x', 'y']),
  perspective: unit,
  fov: z.number().min(10).max(130),
  depth: unit,
  shadow: unit
})
export type Params = z.infer<typeof params>
export const presetId = z.int().min(1).max(60)
export const recipe = z.strictObject({
  presetId,
  parameters: params,
  durationFrames: uint.positive(),
  alignment: z.enum(alignments),
  easing: z.enum(easings),
  curve,
  seed: uint,
  hold: z.boolean()
})
export const transition = recipe.extend({
  schemaVersion: z.literal(1),
  id,
  sequenceId: id,
  trackId: id,
  outgoingClipId: id.nullable(),
  incomingClipId: id.nullable(),
  cutFrame: uint,
  startFrame: uint,
  endFrame: uint,
  enabled: z.boolean(),
  locked: z.boolean(),
  createdBy: z.enum(['manual', 'auto', 'director'])
})
export type Recipe = z.infer<typeof recipe>
export type Transition = z.infer<typeof transition>
export const custom = z.array(z.strictObject({ name: id, recipe })).max(100)
export const auto = z
  .strictObject({
    style: z.enum(styles),
    seed: uint,
    avoid: z.boolean(),
    aware: z.boolean(),
    policy: z.enum(['preserve', 'replace', 'empty', 'auto']),
    ratio: unit,
    intensity: unit,
    min: z.number().min(0.01).max(120),
    max: z.number().min(0.01).max(120),
    easing: z.enum(easings),
    weights: z.array(z.number().min(0).max(100)).length(60)
  })
  .refine((a) => a.max >= a.min)
export type Auto = z.infer<typeof auto>
export type Style = Auto['style']
export interface AudioTransitionExtension {
  kind: 'constant-power' | 'constant-gain' | 'fade-in' | 'fade-out' | 'j-cut' | 'l-cut' | 'sfx' | 'crossfade'
  trackId: string
  startFrame: number
  durationFrames: number
}
