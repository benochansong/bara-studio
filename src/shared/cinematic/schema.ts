import { z } from 'zod'
import { curve } from '../animation/model'
const unit = z.number().min(0).max(1),
  id = z.string().min(1).max(180),
  frame = z.int().min(0).max(1e9),
  mag = z.number().min(-50000).max(50000)
export const point = z.strictObject({ x: unit, y: unit }),
  vector = z.strictObject({ x: mag, y: mag })
export const box = z
  .strictObject({ x: unit, y: unit, w: unit, h: unit })
  .refine((r) => r.w > 0 && r.h > 0 && r.x + r.w <= 1.00001 && r.y + r.h <= 1.00001)
export type Box = z.infer<typeof box>
export const categories = [
  'Region',
  'Person',
  'Face',
  'Animal',
  'Vehicle',
  'Building',
  'Machine',
  'Product',
  'Landscape',
  'Text',
  'Graphic',
  'Custom'
] as const
export const subject = z.strictObject({
  id,
  category: z.enum(categories),
  box,
  confidence: unit,
  priority: z.int().min(0).max(100),
  selected: z.boolean(),
  locked: z.boolean(),
  visible: z.boolean(),
  samples: z
    .array(z.strictObject({ time: z.number().nonnegative(), x: unit, y: unit, confidence: unit }))
    .max(4096)
    .refine((a) => a.every((s, i) => !i || s.time > a[i - 1].time))
})
export type CameraSubject = z.infer<typeof subject>
export const tracking = z.strictObject({
  strength: unit,
  smooth: unit,
  response: unit,
  dead: unit,
  ahead: unit,
  recovery: z.number().min(0).max(10),
  speed: z.number().min(0.01).max(5)
})
export type Tracking = z.infer<typeof tracking>
export const trackDefaults: Tracking = {
  strength: 1,
  smooth: 0.5,
  response: 0.85,
  dead: 0.008,
  ahead: 0.09,
  recovery: 1,
  speed: 0.48
}
export const eases = [
  'Linear',
  'Ease In',
  'Ease Out',
  'Ease In Out',
  'Cubic',
  'Quintic',
  'Sine',
  'Smoothstep',
  'Smootherstep',
  'Bezier',
  'Spring'
] as const
export const modes = [
  'Manual',
  'Suggestion',
  'Assisted',
  'Semi Automatic',
  'Full Automatic',
  'Custom'
] as const
export const compositions = [
  'Center',
  'Thirds',
  'Golden',
  'Symmetry',
  'Left',
  'Right',
  'Headroom',
  'Lead room',
  'Negative space',
  'Group',
  'Portrait',
  'Landscape',
  'Documentary',
  'Interview',
  'Product',
  'Subtitle safe'
] as const
export const emotions = [
  'Neutral',
  'Calm',
  'Hope',
  'Sadness',
  'Tension',
  'Surprise',
  'Inspiration',
  'Nostalgia',
  'Determination',
  'Curiosity',
  'Resolution'
] as const
export const continuity = [
  'Off',
  'Maintain',
  'Match motion',
  'Match subject',
  'Match zoom',
  'Alternate',
  'Static',
  'Smooth',
  'Reset'
] as const
export const reframes = ['Center', 'Follow', 'Face', 'Group', 'Fit', 'Blur', 'Custom'] as const
export const depth = z
  .strictObject({
    kind: z.enum(['Mask', 'Map']),
    asset: id.optional(),
    data: z
      .string()
      .regex(/^[0-9a-f]{4608}$/)
      .optional(),
    zones: z.array(z.strictObject({ box, value: unit })).max(16),
    invert: z.boolean(),
    strength: unit,
    blur: z.int().min(0).max(6),
    near: unit,
    far: unit,
    x: unit,
    y: unit,
    z: unit,
    limit: unit,
    speeds: z.tuple([unit, unit, unit])
  })
  .refine((d) => d.near > d.far && (d.kind === 'Map' ? !!d.asset && !!d.data : !!d.zones.length))
export type Depth = z.infer<typeof depth>
export const depthDefaults: Depth = {
  kind: 'Mask',
  zones: [],
  invert: false,
  strength: 0.62,
  blur: 2,
  near: 1,
  far: 0,
  x: 0.85,
  y: 0.5,
  z: 0.62,
  limit: 0.65,
  speeds: [0, 0.4, 1]
}
export const preferences = z.strictObject({
  style: z.int().min(0).max(14),
  mode: z.enum(modes),
  composition: z.enum(compositions),
  intensity: z.number().min(0).max(100),
  speed: z.number().min(0.1).max(4),
  emotion: z.enum(emotions),
  gaze: z.enum(['Left', 'Right', 'Front']),
  continuity: z.enum(continuity),
  reframe: z.enum(reframes),
  tracking,
  holdIn: frame,
  holdOut: frame,
  delay: frame,
  damping: unit,
  custom: curve,
  seed: z.int().min(0).max(4294967295),
  maxAcceleration: z.number().positive().max(100),
  staticRatio: unit,
  maxZoom: z.number().min(1).max(4)
})
export type Preferences = z.infer<typeof preferences>
export const base: Preferences = {
  style: 0,
  mode: 'Semi Automatic',
  composition: 'Documentary',
  intensity: 52,
  speed: 1,
  emotion: 'Neutral',
  gaze: 'Front',
  continuity: 'Smooth',
  reframe: 'Follow',
  tracking: trackDefaults,
  holdIn: 0,
  holdOut: 0,
  delay: 0,
  damping: 0.5,
  custom: { x1: 0.35, y1: 0, x2: 0.65, y2: 1 },
  seed: 42,
  maxAcceleration: 5,
  staticRatio: 0.14,
  maxZoom: 1.25
}
export const direction = z
  .strictObject({
    schemaVersion: z.literal(1),
    projectId: id,
    sequenceId: id,
    sceneId: id,
    shotId: id,
    clipId: id,
    sourceRevision: id,
    sourceClock: id.optional(),
    startFrame: frame,
    endFrame: frame,
    route: z.int().min(0).max(49),
    settings: preferences,
    target: id.optional(),
    subjects: z.array(subject).max(12),
    confidence: unit,
    method: z.enum(['Manual', 'Contrast', 'Tracking', 'Context']),
    createdAt: z.number(),
    updatedAt: z.number(),
    depth: depth.optional(),
    manual: z.boolean(),
    customPath: z.boolean().optional()
  })
  .refine(
    (d) =>
      d.endFrame > d.startFrame &&
      new Set(d.subjects.map((s) => s.id)).size === d.subjects.length &&
      (!d.target || d.subjects.some((s) => s.id === d.target))
  )
export type Direction = z.infer<typeof direction>
export const pathFields = {
  uid: id.optional(),
  locked: z.boolean().optional(),
  anchor: point.optional(),
  incoming: vector.optional(),
  outgoing: vector.optional(),
  ease: z.enum(eases).optional()
}
export type Ease = (typeof eases)[number]
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const centerOf = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })
export function region(
  b: Box,
  category: CameraSubject['category'] = 'Custom',
  confidence = 1,
  id: string = crypto.randomUUID()
): CameraSubject {
  return subject.parse({
    id,
    category,
    box: b,
    confidence,
    priority: 80,
    selected: category !== 'Region',
    visible: true,
    locked: false,
    samples: []
  })
}
