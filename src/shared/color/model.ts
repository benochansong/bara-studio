import { z } from 'zod'
import { mark } from '../animation/model'
const id = z.string().min(1).max(255),
  name = z.string().max(255),
  number = (min: number, max: number) => z.number().min(min).max(max)
const frame = z.int().min(0).max(1e9),
  unit = number(0, 1),
  byte = number(0, 255),
  pct = number(0, 100),
  bi = number(-100, 100),
  angle = number(0, 360),
  ink = z.string().regex(/^#[a-f0-9]{6}$/i)
export const spaces = ['srgb', 'rec709'] as const
export const inputs = ['auto', ...spaces, 'log', 'hdr'] as const
export const ranges = ['auto', 'full', 'limited'] as const
export const info = z.object({
  primaries: name,
  transfer: name,
  matrix: name,
  range: name,
  format: name,
  depth: z.int().min(0).max(128),
  icc: name,
  assumed: z.boolean()
})
export type Info = z.infer<typeof info>
export const wheels = [
  'lift',
  'gamma',
  'gain',
  'offset',
  'shadows',
  'midtones',
  'highlights',
  'global'
] as const
export const curves = [
  'master',
  'red',
  'green',
  'blue',
  'luma',
  'hueHue',
  'hueSat',
  'hueLum',
  'lumSat',
  'satSat',
  'satLum'
] as const
export const hueGroups = [
  'red',
  'orange',
  'yellow',
  'green',
  'cyan',
  'blue',
  'purple',
  'magenta',
  'custom'
] as const
export const selectiveGroups = [
  'reds',
  'yellows',
  'greens',
  'cyans',
  'blues',
  'magentas',
  'whites',
  'neutrals',
  'blacks'
] as const
export const effects = [
  'vignette',
  'grain',
  'fade',
  'bloom',
  'glow',
  'halation',
  'aberration',
  'vintage',
  'sepia',
  'mono',
  'duotone',
  'split',
  'softContrast',
  'bleach',
  'posterize'
] as const
export const details = [
  'sharpen',
  'unsharp',
  'clarity',
  'texture',
  'detail',
  'soften',
  'edges',
  'lumaNoise',
  'chromaNoise',
  'spatial',
  'bilateral',
  'temporal'
] as const
export const sections = [
  'basic',
  'wb',
  'wheels',
  'curves',
  'hsl',
  'selective',
  'lut',
  'creative',
  'detail'
] as const
const basic = z.object({
  exposure: number(-5, 5),
  brightness: bi,
  contrast: bi,
  highlights: bi,
  shadows: bi,
  whites: bi,
  blacks: bi,
  saturation: number(0, 200),
  vibrance: bi,
  gamma: number(0.1, 3),
  pivot: number(0.01, 0.99),
  softClip: pct
})
const wb = z.object({
  temperature: bi,
  tint: bi,
  red: number(0.1, 4),
  green: number(0.1, 4),
  blue: number(0.1, 4),
  preset: name
})
const wheel = z.object({ hue: angle, strength: pct, luma: bi })
const point = z.object({ x: unit, y: unit })
export const curve = z
  .object({ smooth: z.boolean(), points: z.array(point).min(2).max(128) })
  .refine(
    (c) =>
      c.points[0].x === 0 && c.points.at(-1)!.x === 1 && c.points.every((v, i, a) => !i || v.x > a[i - 1].x)
  )
const hsl = z.object({
  center: angle,
  width: number(0, 180),
  satMin: unit,
  satMax: unit,
  lumMin: unit,
  lumMax: unit,
  softness: unit,
  feather: unit,
  invert: z.boolean(),
  denoise: unit,
  blur: unit,
  hue: number(-180, 180),
  saturation: bi,
  luminance: bi
})
const selective = z.object({ cyan: bi, magenta: bi, yellow: bi, black: bi, relative: z.boolean() })
const creative = z.object({
  enabled: z.boolean(),
  amount: pct,
  radius: unit,
  threshold: unit,
  color: ink,
  second: ink,
  blend: unit,
  seed: z.int().min(0).max(1e9)
})
const detail = z.object({
  enabled: z.boolean(),
  amount: pct,
  radius: number(0.1, 40),
  threshold: unit,
  strength: unit,
  protection: unit,
  motion: unit,
  frames: z.int().min(1).max(4),
  quality: z.enum(['draft', 'fine'])
})
export const lut = z
  .object({
    id,
    name,
    category: name,
    kind: z.enum(['technical', 'creative']),
    input: z.enum(inputs),
    output: z.enum(spaces),
    favorite: z.boolean(),
    size: z.int().min(2).max(65536),
    dim: z.union([z.literal(1), z.literal(3)]),
    min: z.tuple([z.number(), z.number(), z.number()]),
    max: z.tuple([z.number(), z.number(), z.number()]),
    data: z
      .string()
      .max(4500000)
      .regex(/^[a-zA-Z0-9+/]+={0,2}$/)
  })
  .refine(
    (v) =>
      (v.dim === 1 || v.size <= 65) &&
      v.min.every((x, i) => x < v.max[i]) &&
      v.data.length === 16 * v.size ** v.dim
  )
export const paths = [
  ...Object.keys(basic.shape).map((x) => 'basic.' + x),
  ...Object.keys(wb.shape)
    .filter((x) => x !== 'preset')
    .map((x) => 'wb.' + x),
  ...wheels.flatMap((x) => ['hue', 'strength', 'luma'].map((k) => 'wheels.' + x + '.' + k)),
  ...effects.map((x) => 'creative.' + x + '.amount'),
  ...details.map((x) => 'detail.' + x + '.amount'),
  ...hueGroups.flatMap((g) => ['hue', 'saturation', 'luminance'].map((k) => 'hsl.' + g + '.' + k)),
  'intensity',
  'lut.intensity'
]
function limit(path: string, v: number) {
  const [a, b, c] = path.split('.')
  const source = a === 'basic' ? basic : a === 'wb' ? wb : a === 'wheels' ? wheel : a === 'hsl' ? hsl : null
  return (source ? Reflect.get(source.shape, c ?? b) : pct)?.safeParse(v).success === true
}
const channel = z
  .object({ path: id.refine((v) => paths.includes(v)), keys: z.array(mark).min(1).max(20000) })
  .refine((v) => v.keys.every((k, i, a) => limit(v.path, k.value) && (i === 0 || a[i - 1].frame < k.frame)))
const tangent = number(-1, 1)
export const mask = z.object({
  operation: z.enum(['grade', 'blur', 'mosaic', 'cover', 'key', 'cutout']).optional(),
  expansion: number(-1, 1).optional(),
  size: unit.optional(),
  keyColor: ink.optional(),
  tolerance: unit.optional(),
  softness: unit.optional(),
  // Coordinates and symmetric cubic tangents in the mask's bounding box.
  knots: z
    .array(z.object({ x: unit, y: unit, tx: tangent, ty: tangent }))
    .min(3)
    .max(64)
    .optional(),
  reviewed: z.boolean().optional(),
  positions: z
    .array(z.object({ time: z.number().min(0).max(1e6), x: unit, y: unit, w: unit, h: unit }))
    .max(4096)
    .refine((a) => a.every((k, i) => !i || k.time > a[i - 1].time))
    .optional(),
  kind: z.enum(['rectangle', 'ellipse', 'bezier', 'tracking', 'alpha', 'luma']),
  invert: z.boolean(),
  feather: unit,
  opacity: unit,
  x: unit,
  y: unit,
  w: unit,
  h: unit,
  source: id.optional()
})
export interface MaskSource {
  sample: (x: number, y: number, frame: number) => number
}
export const grade = z.object({
  schemaVersion: z.literal(1),
  id,
  clipId: id,
  enabled: z.boolean(),
  inputColorSpace: z.enum(inputs),
  range: z.enum(ranges),
  workingColorSpace: z.literal('srgb'),
  outputColorSpace: z.literal('rec709'),
  intensity: pct,
  basic,
  wb,
  wheels: z.partialRecord(z.enum(wheels), wheel),
  curves: z.partialRecord(z.enum(curves), curve),
  hsl: z.partialRecord(z.enum(hueGroups), hsl),
  selective: z.partialRecord(z.enum(selectiveGroups), selective),
  creative: z.partialRecord(z.enum(effects), creative),
  detail: z.partialRecord(z.enum(details), detail),
  lut: z.object({ id: name, intensity: pct, method: z.enum(['trilinear', 'tetrahedral']) }),
  muted: z.array(id).max(200),
  animationChannels: z.array(channel).max(200),
  presetId: name.optional(),
  mask: mask.optional(),
  auto: z
    .object({
      style: name,
      mode: name,
      strength: unit,
      confidence: unit,
      ref: name.optional(),
      samples: z.int().nonnegative()
    })
    .optional()
})
export const adjustment = z
  .object({
    id,
    name,
    enabled: z.boolean(),
    opacity: pct,
    tracks: z.array(id).max(256),
    start: frame,
    end: frame,
    grades: z.array(grade).max(32)
  })
  .refine((a) => a.end > a.start)
const thumb = z
  .string()
  .max(512000)
  .regex(/^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/)
export const custom = z.object({
  id,
  name,
  description: z.string().max(2000),
  category: name,
  version: z.literal(1),
  created: name,
  preview: thumb,
  grades: z.array(grade).min(1).max(32),
  favorite: z.boolean()
})
export const rgb = z.tuple([byte, byte, byte])
export const stats = z.object({
  rgb,
  variance: rgb,
  shadow: rgb,
  light: rgb,
  neutral: rgb,
  low: unit,
  median: unit,
  high: unit,
  mean: unit,
  saturation: unit,
  contrast: unit,
  black: unit,
  white: unit,
  count: z.int().nonnegative(),
  confidence: unit
})
export const reference = z.object({
  id,
  name,
  favorite: z.boolean(),
  preview: thumb,
  stats,
  assetId: id.optional(),
  frame: frame.optional()
})
export const library = z.object({
  luts: z.array(lut).max(128),
  looks: z.array(custom).max(300),
  favorites: z.array(name).max(300),
  recent: z.array(name).max(40),
  refs: z.array(reference).max(100),
  samples: z.array(ink).max(128)
})
export type Library = z.infer<typeof library>
export type Grade = z.infer<typeof grade>
export type Adjustment = z.infer<typeof adjustment>
export type Stats = z.infer<typeof stats>
export type Reference = z.infer<typeof reference>
export type Lut = z.infer<typeof lut>
export type Curve = z.infer<typeof curve>
export type Point = z.infer<typeof point>
export type HSL = z.infer<typeof hsl>
export type Wheel = z.infer<typeof wheel>
export type Selective = z.infer<typeof selective>
export type Creative = z.infer<typeof creative>
export type Detail = z.infer<typeof detail>
export type Custom = z.infer<typeof custom>
export type RGB = [number, number, number]
export const uid = () => crypto.randomUUID()
export const emptyLibrary = (): Library => ({
  luts: [],
  looks: [],
  favorites: [],
  recent: [],
  refs: [],
  samples: []
})
export const emptyWheel = (): Wheel => ({ hue: 0, strength: 0, luma: 0 })
export const emptySelective = (): Selective => ({ cyan: 0, magenta: 0, yellow: 0, black: 0, relative: true })
export const emptyHSL = (g: (typeof hueGroups)[number]): HSL => ({
  center: [0, 30, 60, 120, 180, 230, 273, 315, 0][hueGroups.indexOf(g)],
  width: 25,
  satMin: 0.06,
  satMax: 1,
  lumMin: 0,
  lumMax: 1,
  softness: 0.25,
  feather: 0.15,
  invert: false,
  denoise: 0,
  blur: 0,
  hue: 0,
  saturation: 0,
  luminance: 0
})
export const emptyCreative = (): Creative => ({
  enabled: true,
  amount: 0,
  radius: 0.5,
  threshold: 0.7,
  color: '#ffaf69',
  second: '#193662',
  blend: 1,
  seed: 42
})
export const emptyDetail = (): Detail => ({
  enabled: true,
  amount: 0,
  radius: 2,
  threshold: 0.02,
  strength: 0.75,
  protection: 0.65,
  motion: 0.045,
  frames: 2,
  quality: 'fine'
})
export const emptyCurve = (key: string): Curve => ({
  smooth: true,
  points: [
    { x: 0, y: ['master', 'red', 'green', 'blue', 'luma'].includes(key) ? 0 : 0.5 },
    { x: 1, y: ['master', 'red', 'green', 'blue', 'luma'].includes(key) ? 1 : 0.5 }
  ]
})
export function freshGrade(clipId: string): Grade {
  return {
    schemaVersion: 1,
    id: uid(),
    clipId,
    enabled: true,
    inputColorSpace: 'auto',
    range: 'auto',
    workingColorSpace: 'srgb',
    outputColorSpace: 'rec709',
    intensity: 100,
    basic: {
      exposure: 0,
      brightness: 0,
      contrast: 0,
      highlights: 0,
      shadows: 0,
      whites: 0,
      blacks: 0,
      saturation: 100,
      vibrance: 0,
      gamma: 1,
      pivot: 0.5,
      softClip: 0
    },
    wb: { temperature: 0, tint: 0, red: 1, green: 1, blue: 1, preset: 'Custom' },
    wheels: {},
    curves: {},
    hsl: {},
    selective: {},
    creative: {},
    detail: {},
    lut: { id: '', intensity: 100, method: 'trilinear' },
    muted: [],
    animationChannels: []
  }
}
export type Packet = {
  clip?: import('../project').TimelineClip
  fps?: number
  grades?: Grade[]
  adjustments?: Adjustment[]
  luts?: Lut[]
  track: string
  video: boolean
  id: string
  info?: Info
}
