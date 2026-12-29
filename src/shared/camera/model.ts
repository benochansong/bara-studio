import { direction, pathFields } from '../cinematic/schema'
import { z } from 'zod'
import { animation, curve, modes } from '../animation/model'
const id = z.string().min(1).max(160),
  unit = z.number().min(0).max(1),
  n = z.number().min(-100000).max(100000)
const frame = z.int().min(0).max(1e9),
  seed = z.int().min(0).max(4294967295)
export const intensities = ['minimal', 'subtle', 'normal', 'dynamic', 'extreme'] as const
export const styles = [
  'documentary',
  'educational',
  'economic',
  'ranking',
  'cinematic',
  'emotional',
  'dynamic',
  'minimal',
  'random',
  'custom'
] as const
export type Style = (typeof styles)[number]
export const pose = z.strictObject({
  ...pathFields,
  frame,
  x: n,
  y: n,
  z: z.number().min(-5).max(5),
  zoom: z.number().min(0.05).max(20),
  rotation: n,
  mode: z.enum(modes),
  easing: curve.optional()
})
export type Pose = z.infer<typeof pose>
export const focus = z.strictObject({ frame, x: unit, y: unit })
export type Focus = z.infer<typeof focus>
export const plane = z.strictObject({
  id,
  name: id,
  assetId: id,
  depth: z.number().min(0.15).max(20),
  x: n,
  y: n,
  scale: z.number().min(0.01).max(20),
  rotation: n,
  opacity: unit,
  locked: z.boolean(),
  visible: z.boolean(),
  multiplier: z.number().min(0).max(10),
  anchorX: unit,
  anchorY: unit,
  animation: animation.optional()
})
export type Plane = z.infer<typeof plane>
export const auto = z.strictObject({
  style: z.enum(styles),
  seed,
  intensity: z.enum(intensities),
  avoid: z.boolean(),
  policy: z.enum(['preserve', 'empty', 'replace', 'merge']),
  pool: z.array(z.int().min(0).max(39)).max(40),
  still: unit,
  speed: z.number().min(0.1).max(4),
  roll: z.number().min(0).max(90),
  easing: z.enum(modes)
})
export type Auto = z.infer<typeof auto>
export const defaults: Auto = {
  style: 'documentary',
  seed: 1234,
  intensity: 'normal',
  avoid: true,
  policy: 'preserve',
  pool: [0, 1, 2, 3, 16, 10],
  still: 0.08,
  speed: 1,
  roll: 3,
  easing: 'ease-in-out'
}
export const camera = z
  .strictObject({
    id,
    version: z.literal(1),
    direction: direction.optional(),
    enabled: z.boolean(),
    locked: z.boolean(),
    excluded: z.boolean(),
    preset: z.int().min(-1).max(39),
    intensity: z.enum(intensities),
    style: z.enum(styles).optional(),
    seed,
    duration: z.int().min(1).max(1e9),
    offset: z.number().min(-1e10).max(1e10),
    step: z.number().min(0).max(1e6),
    reverse: z.boolean(),
    speed: z.number().min(0.1).max(5),
    smooth: unit,
    minZoom: z.number().min(0.05).max(20),
    maxZoom: z.number().min(0.05).max(20),
    maxPan: n.nonnegative(),
    maxRotation: n.nonnegative(),
    quality: z.boolean(),
    fit: z.enum(['fit', 'fill']),
    safe: z.enum(['increase', 'reduce', 'keep', 'allow']),
    overscan: z.number().min(0).max(0.5),
    targetX: n,
    targetY: n,
    targetZ: z.number().min(0.1).max(20),
    fov: z.number().min(10).max(140),
    near: z.number().positive().max(5),
    far: z.number().positive().max(100),
    poses: z.array(pose).min(1).max(10000),
    focus: z.array(focus).max(10000),
    layers: z.array(plane).max(20),
    blur: z.strictObject({
      enabled: z.boolean(),
      shutter: z.number().min(0).max(720),
      samples: z.int().min(2).max(24),
      strength: unit,
      preview: z.enum(['draft', 'full', 'off'])
    }),
    shake: z.strictObject({
      enabled: z.boolean(),
      frequency: z.number().min(0.1).max(100),
      amplitude: z.number().min(0).max(2000),
      rotation: z.number().min(0).max(90),
      smooth: unit,
      seed,
      fadeIn: frame,
      fadeOut: frame
    })
  })
  .refine(
    (c) =>
      c.far > c.near &&
      c.maxZoom >= c.minZoom &&
      new Set(c.layers.map((l) => l.id)).size === c.layers.length &&
      [c.poses, c.focus].every((rows) =>
        rows.every((r, i) => r.frame < c.duration && (!i || rows[i - 1].frame < r.frame))
      )
  )
export type Camera = z.infer<typeof camera>
export const presetStore = z.array(z.strictObject({ name: id, camera })).max(80)
export const origin = (frame = 0): Pose => ({
  x: 0,
  y: 0,
  z: 0,
  rotation: 0,
  zoom: 1,
  frame,
  mode: 'ease-in-out'
})
export function createCamera(id: string, duration: number): Camera {
  return {
    id,
    version: 1,
    enabled: true,
    locked: false,
    excluded: false,
    preset: -1,
    seed: 1234,
    intensity: 'normal',
    duration,
    offset: 0,
    step: 1,
    reverse: false,
    speed: 1,
    smooth: 1,
    minZoom: 1,
    maxZoom: 3,
    maxPan: 1500,
    maxRotation: 30,
    quality: true,
    fit: 'fill',
    safe: 'increase',
    overscan: 0.002,
    targetX: 0,
    targetY: 0,
    targetZ: 1,
    fov: 55,
    near: 0.03,
    far: 30,
    poses: duration === 1 ? [origin()] : [origin(), origin(duration - 1)],
    focus: [],
    layers: [],
    blur: { enabled: false, shutter: 180, samples: 6, strength: 1, preview: 'draft' },
    shake: {
      enabled: false,
      frequency: 3,
      amplitude: 16,
      rotation: 1,
      smooth: 0.9,
      seed: 1234,
      fadeIn: 6,
      fadeOut: 6
    }
  }
}
export const makePlane = (
  assetId: string,
  name: string,
  depth: number,
  id: string = crypto.randomUUID()
): Plane => ({
  id,
  name: name.slice(0, 160),
  assetId,
  depth,
  x: 0,
  y: 0,
  scale: 1,
  opacity: 1,
  rotation: 0,
  locked: false,
  visible: true,
  multiplier: 1,
  anchorX: 0.5,
  anchorY: 0.5
})
export const validateCameraMotion = (input: unknown) => camera.parse(input)
export interface FocusDetector {
  detect(assetId: string): Promise<Focus[]>
}
export interface LayerSeparator {
  separate(assetId: string): Promise<Plane[]>
}
