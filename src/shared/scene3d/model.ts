import { z } from 'zod'
export const id = z
  .string()
  .trim()
  .min(1)
  .max(240)
  .refine((v) => !['__proto__', 'prototype', 'constructor'].includes(v))
export const hash = z.string().regex(/^[a-f0-9]{64}$/)
export const f = z.int().min(0).max(1_000_000),
  n = z.number().min(-1e8).max(1e8)
export const rate = z
  .strictObject({ num: z.int().min(1).max(240000), den: z.int().min(1).max(10000) })
  .refine((r) => r.num / r.den >= 1 && r.num / r.den <= 240)
export const xyz = z.tuple([n, n, n])
export const quat = z.tuple([n, n, n, n]).refine((v) => Math.abs(Math.hypot(...v) - 1) < 0.001)
export type V = z.infer<typeof xyz>
export const color = z.string().regex(/^#[\da-f]{6}$/i)
export const sample = z.strictObject({
  frame: f,
  position: xyz,
  rotation: quat.optional(),
  scale: xyz.optional()
})
export const key = sample.extend({
  target: xyz.optional(),
  fov: z.number().min(1).max(175),
  bank: n.optional(),
  interpolation: z.enum(['smooth', 'hold', 'linear', 'easeIn', 'easeOut']).default('smooth')
})
export const camera = z.strictObject({
  id,
  world: z.boolean().optional(),
  name: id,
  keys: z.array(key).min(1).max(20000),
  target: id.optional(),
  orthographic: z.number().positive().optional(),
  near: z.number().positive().optional(),
  far: z.number().positive().optional(),
  path: z.enum(['linear', 'spline', 'bezier']).default('linear'),
  constant: z.boolean().optional(),
  loop: z.boolean().optional(),
  locked: z.boolean().optional(),
  color: color.optional()
})
export const shot = z.strictObject({
  id,
  start: f,
  cameraId: id,
  transition: f.default(0),
  name: id,
  subtitle: z.string().max(600).default(''),
  notes: z.string().max(1000).default(''),
  narration: z.string().max(1000).default('')
})
export const ref = z
  .string()
  .min(1)
  .max(300)
  .regex(/^[\p{L}\p{N}_ .-]+(?:\/[\p{L}\p{N}_ .-]+)*$/u)
  .refine((p) => !p.split('/').some((a) => !a.trim() || /[. ]$/.test(a) || a.startsWith(' ')))
export const node = z.strictObject({
  id,
  name: id,
  parentId: id.nullable().default(null),
  type: z.enum(['box', 'sphere', 'cylinder', 'torus', 'group', 'model', 'gear', 'text']),
  position: xyz,
  rotationDeg: xyz.default([0, 0, 0]),
  scale: xyz.default([1, 1, 1]),
  color: color.default('#acb9ce'),
  visible: z.boolean().default(true),
  locked: z.boolean().default(false),
  metal: z.number().min(0).max(1).default(0.12),
  rough: z.number().min(0.02).max(1).default(0.56),
  emission: color.optional(),
  model: id.optional(),
  texture: id.optional(),
  opacity: z.number().min(0).max(1).default(1),
  placement: z.object({ factor: n, offset: xyz }).optional(),
  instances: z.array(xyz).max(20000).optional()
})
const cache = z.strictObject({
  id,
  target: id,
  type: z.enum(['rigid', 'transform']),
  rate,
  sourceRevision: id,
  samples: z.array(sample).min(1).max(100000),
  complete: z.literal(true),
  checksum: hash
})
const anim = z.strictObject({
  target: id,
  spin: xyz.optional(),
  samples: z.array(sample).max(100000).optional(),
  start: f.default(0),
  end: f.optional(),
  index: f.optional(),
  loop: z.boolean().default(true)
})
const light = z.strictObject({
  type: z.enum(['point', 'directional', 'ambient']),
  color,
  position: xyz,
  intensity: z.number().min(0).max(100000)
})
export const manifest = z.strictObject({
  schemaVersion: z.literal(1),
  sceneId: id,
  sceneName: id,
  sourceApplication: id,
  sourceApplicationVersion: id,
  sourceProjectId: id,
  sourceRevision: id,
  createdAt: z.iso.datetime(),
  modifiedAt: z.iso.datetime(),
  coordinateSystem: z.literal('local'),
  handedness: z.enum(['right', 'left']),
  upAxis: z.enum(['Y', 'Z']),
  unitScale: z.number().min(0.000001).max(1e6),
  frameRateNumerator: z.int().positive(),
  frameRateDenominator: z.int().positive(),
  startFrame: z.literal(0),
  endFrame: f.min(1),
  resolution: z.strictObject({ width: z.int().min(16).max(7680), height: z.int().min(16).max(4320) }),
  colorSpace: z.literal('sRGB'),
  annotations: z
    .array(z.strictObject({ target: id, label: id, from: f, to: f }))
    .max(512)
    .default([]),
  entities: z.array(node).min(1).max(12000),
  cameras: z.array(camera).max(100),
  shots: z.array(shot).max(2000).default([]),
  lights: z.array(light).max(32),
  materials: z.array(id).max(2048),
  textures: z.record(id, ref),
  models: z.record(id, ref),
  animations: z.array(anim).max(2000),
  simulationCaches: z.array(cache).max(512),
  renderPasses: z
    .array(z.strictObject({ kind: z.enum(['beauty', 'shadow', 'overlay', 'alpha']), file: ref }))
    .max(24),
  environment: z.strictObject({ background: color }),
  dependencies: z.array(ref).max(256),
  checksums: z.record(ref, hash)
})
export type Scene = z.infer<typeof manifest>
export type Camera = z.infer<typeof camera>
export type Key = z.infer<typeof key>
export type Shot = z.infer<typeof shot>
export const local = z.strictObject({
  hidden: z.boolean().optional(),
  locked: z.boolean().optional(),
  color: color.optional(),
  opacity: z.number().min(0).max(1).optional(),
  position: xyz.optional(),
  rotationDeg: xyz.optional(),
  scale: xyz.optional(),
  texture: id.optional(),
  textureHash: hash.optional(),
  label: z.string().max(150).optional(),
  from: f.optional(),
  to: f.optional(),
  edge: z.enum(['hide', 'clamp', 'arrow']).optional()
})
export type Local = z.infer<typeof local>
export const edit = z.strictObject({
  cameras: z.array(camera).min(1).max(120),
  shots: z.array(shot).max(2500),
  overrides: z.record(id, local),
  explode: z.number().min(0).max(3),
  background: color,
  transparent: z.boolean(),
  speed: z.number().min(-8).max(8),
  animation: z.int().min(-1).max(10000),
  loop: z.boolean(),
  frozen: f.optional(),
  plan: id.optional(),
  brightness: z.number().min(0.05).max(8),
  isolate: id.optional(),
  motionStart: f.optional(),
  motionEnd: f.optional(),
  section: n.optional(),
  passes: z.array(z.number().min(0).max(1)).max(24).optional()
})
export type Edit = z.infer<typeof edit>
export const version = z.strictObject({
  digest: hash,
  handle: z.uuid().nullable(),
  stamp: z.iso.datetime(),
  name: id,
  sceneId: id,
  revision: id,
  edit
})
export type Version = z.infer<typeof version>
export const sceneLink = z.strictObject({
  id: z.uuid(),
  mode: z.enum(['ask', 'manual', 'auto', 'locked']),
  current: version,
  versions: z.array(version).max(200),
  takes: z
    .array(z.strictObject({ assetId: id, digest: hash, from: f, to: f, signature: hash, edit }))
    .max(1000)
})
export type Link = z.infer<typeof sceneLink>
export type Bundle = {
  scene: Scene
  models: Record<string, string>
  textures: Record<string, string>
  warnings: string[]
  bytes: number
}
export type Load = { bundle: Bundle; handle: string; digest: string; stamp: string }
export type Rate = z.infer<typeof rate>
export const fps = (s: Scene) => ({ num: s.frameRateNumerator, den: s.frameRateDenominator })
export const mapFrame = (i: number, from: Rate, to: Rate) => (i * to.num * from.den) / (to.den * from.num)
