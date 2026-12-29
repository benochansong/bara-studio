import { z } from 'zod'
import { layer, profile, element, uid, type Layer, type Point } from '../graphics/model'
import { brands } from '../graphics/catalog'
import { ink } from '../titles/model'
export { uid, type Point }
export const modes = [
  'Auto',
  'Frame',
  'Project',
  'Script',
  'Title',
  'Image',
  'AI',
  'Ranking',
  'Data',
  'Education',
  'Documentary',
  'Emotional',
  'Shorts',
  'Template',
  'Blank',
  'Batch'
] as const
export const sizes = [
  [1280, 720],
  [1920, 1080],
  [2560, 1440],
  [3840, 2160],
  [720, 1280],
  [1080, 1920],
  [2160, 3840],
  [1080, 1080],
  [2048, 2048],
  [1080, 1350]
]
export const patterns = [
  'None',
  'Linear',
  'Radial',
  'Vignette',
  'Grid',
  'Rays',
  'Dots',
  'Stripes',
  'Split',
  'Bokeh',
  'Grain',
  'Orbits',
  'Light',
  'Speed',
  'Paper',
  'Technician'
] as const
export const effects = [
  'Solid',
  'Gradient',
  'Stroke',
  'Double',
  'Triple',
  'Shadow',
  'Long shadow',
  'Inner shade',
  'Glow',
  'Highlight',
  'Extrude',
  'Bevel',
  'Emboss',
  'Perspective',
  'Isometric',
  'Depth',
  'Float',
  'Layers',
  'Metal',
  'Gold',
  'Marker',
  'Underline',
  'Box',
  'Ribbon',
  'Label',
  'Neon',
  'Fire',
  'Ice',
  'Cutout',
  'Image'
] as const
export const blends = [
  'source-over',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'soft-light',
  'hard-light',
  'difference',
  'color-dodge',
  'color-burn',
  'lighter'
] as const
const u = z.number().min(0).max(1),
  id = z.string().min(1).max(512),
  line = z.string().max(500),
  dim = z.int().min(64).max(8192),
  n = (a: number, b: number) => z.number().min(a).max(b),
  pt = z.strictObject({ x: u, y: u })
export const rect = pt.extend({ w: u, h: u })
const stroke = z.strictObject({
  tool: z.enum(['keep', 'erase', 'restore', 'rect', 'ellipse', 'polygon', 'wand', 'key']),
  points: z.array(pt).min(1).max(2048),
  size: u,
  tolerance: u,
  remove: z.boolean()
})
export type Stroke = z.infer<typeof stroke>
export const alpha = z.strictObject({
  steps: z.array(stroke).max(300).default([]),
  invert: z.boolean().default(false),
  feather: n(0, 100).default(0),
  expand: z.int().min(-32).max(32).default(0),
  holes: z.boolean().default(false)
})
export type Mask = z.infer<typeof alpha>
const adjust = n(-1, 1).default(0)
export const correction = z.strictObject({
  brightness: adjust,
  contrast: adjust,
  exposure: adjust,
  warmth: adjust,
  tint: adjust,
  saturation: adjust,
  vibrance: adjust,
  lights: adjust,
  shadows: adjust,
  white: adjust,
  black: adjust,
  gamma: adjust,
  sharp: adjust,
  clarity: adjust,
  mono: z.boolean().default(false),
  duotone: z.boolean().default(false)
})
export type Correction = z.infer<typeof correction>
export const item = layer.safeExtend({
  modified: z.boolean().default(false),
  mode: z.enum(blends).default('source-over'),
  alpha: alpha.prefault({}),
  correction: correction.prefault({}),
  pattern: z.enum(patterns).default('None'),
  seed: z.int().min(0).max(1e9).default(7),
  intensity: u.default(0.32),
  fit: z.enum(['cover', 'contain', 'stretch']).default('cover'),
  crop: rect.default({ x: 0, y: 0, w: 1, h: 1 }),
  focus: pt.default({ x: 0.5, y: 0.5 }),
  bounds: rect.optional(),
  glow: n(0, 128).default(0),
  glowColor: ink.default('#3fc3ff'),
  shade: ink.default('#050914'),
  shiftX: n(-512, 512).default(4),
  shiftY: n(-512, 512).default(9),
  outline2: n(0, 100).default(0),
  ink2: ink.default('#071523'),
  textStyle: z.enum(effects).default('Solid'),
  leading: n(0.6, 2).default(1.08),
  spacing: n(-20, 120).default(0),
  skew: n(-50, 50).default(0),
  vertical: z.enum(['top', 'middle', 'bottom']).default('middle'),
  depth: z.int().min(0).max(80).default(0),
  direction: n(-360, 360).default(70),
  side: ink.default('#76401c'),
  highlight: line.default(''),
  accent: ink.default('#ffd347'),
  wrap: z.boolean().default(true),
  autoFit: z.boolean().default(true),
  clipBelow: z.boolean().default(false)
})
export type ThumbnailLayer = z.infer<typeof item>
export type L = ThumbnailLayer
export const brand = profile.extend({
  style: z.enum(effects).default('Solid'),
  locked: z.boolean().default(false),
  layout: z.int().min(0).max(19).default(0),
  cover: line.default(''),
  badge: line.default('TOP')
})
export type Brand = z.infer<typeof brand>
export const source = z.strictObject({
  projectId: line.default(''),
  sequenceId: line.default(''),
  revision: line.default(''),
  video: line.default(''),
  title: line.default(''),
  description: z.string().max(3000).default(''),
  script: z.string().max(60000).default(''),
  channel: line.default(''),
  keywords: z.array(line).max(64).default([]),
  frames: z.array(z.number().nonnegative()).max(2000).default([]),
  numbers: z.array(line).max(500).default([]),
  ranking: z.array(line).max(500).default([]),
  references: z.array(z.string().max(4000)).max(60).default([]),
  short: z.boolean().default(false),
  sample: z.boolean().default(false),
  hideWinner: z.boolean().default(false),
  rights: z.boolean().default(false),
  series: line.default(''),
  duration: n(0, 1e8).default(0)
})
export type ThumbnailProductionContext = z.infer<typeof source>
export type Source = ThumbnailProductionContext
export const asset = z.strictObject({
  id: z.uuid(),
  name: line,
  width: z.int().positive().max(65536),
  height: z.int().positive().max(65536),
  source: line,
  revision: line,
  frame: z.int().nonnegative().optional(),
  seconds: z.number().nonnegative().optional(),
  origin: z.enum(['frame', 'image', 'timeline', 'generated', 'raster']),
  permission: z.enum(['local', 'review', 'restricted']).default('review'),
  score: n(0, 100).optional(),
  bounds: rect.optional(),
  preview: z
    .string()
    .max(400000)
    .regex(/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/)
    .optional()
})
export type Asset = z.infer<typeof asset>
export const document = z
  .strictObject({
    schemaVersion: z.literal(1),
    id: z.uuid(),
    name: id,
    width: dim,
    height: dim,
    colorSpace: z.literal('sRGB'),
    background: ink.nullable(),
    layers: z.array(item).max(300),
    brand,
    templateId: z.int().min(0).max(100),
    mode: z.enum(modes),
    source,
    sourceMediaId: line,
    sourceFrame: n(0, 1e10).optional(),
    variant: line,
    strategy: line,
    createdAt: z.int(),
    updatedAt: z.int(),
    guides: z
      .array(z.strictObject({ axis: z.enum(['x', 'y']), at: u }))
      .max(100)
      .default([]),
    weights: z.array(z.int().min(0).max(100)).length(6).default([25, 20, 15, 15, 15, 10]),
    protected: z.boolean().default(false)
  })
  .superRefine((d, ctx) => {
    const invalid = (message: string) => ctx.addIssue({ code: 'custom', message })
    if (d.width * d.height > 34000000 || !d.weights.some(Boolean)) invalid('size')
    const map = new Map(d.layers.map((l) => [l.id, l]))
    if (map.size !== d.layers.length) invalid('duplicate')
    let points = 0
    for (const l of d.layers) {
      let parent = l.parent,
        count = 0
      while (parent) {
        const g = map.get(parent)
        if (!g || g.type !== 'group' || ++count > 10) {
          invalid('group')
          break
        }
        parent = g.parent
      }
      if (
        l.crop.w < 0.001 ||
        l.crop.h < 0.001 ||
        l.crop.x + l.crop.w > 1.00001 ||
        l.crop.y + l.crop.h > 1.00001
      )
        invalid('crop')
      for (const s of l.alpha.steps) points += s.points.length
    }
    if (points > 60000) invalid('mask')
  })
export type ThumbnailDocument = z.infer<typeof document>
export type Doc = ThumbnailDocument
export const book = z
  .strictObject({
    version: z.literal(1),
    documents: z.array(document).min(1).max(120),
    active: z.uuid(),
    selected: z.array(z.uuid()).max(120),
    assets: z.array(asset).max(300),
    brands: z.array(brand).max(60),
    favorites: z.array(z.int().min(1).max(100)).max(100)
  })
  .refine(
    (b) =>
      new Set(b.documents.map((d) => d.id)).size === b.documents.length &&
      b.documents.some((d) => d.id === b.active) &&
      new Set(b.assets.map((a) => a.id)).size === b.assets.length
  )
export type Book = z.infer<typeof book>
export const current = (b: Book) => b.documents.find((v) => v.id === b.active)!
export const make = (type: Layer['type'], opts: Partial<L> = {}, b: Brand = brand.parse(brands[0])) =>
  item.parse({ ...element(b, type, { effect: 'None' }), ...opts })
export function empty(s: Source = source.parse({}), b: Brand = brand.parse(brands[0])): Doc {
  const now = Date.now()
  return document.parse({
    schemaVersion: 1,
    id: uid(),
    name: s.title || 'Thumbnail',
    width: s.short ? 1080 : 1920,
    height: s.short ? 1920 : 1080,
    colorSpace: 'sRGB',
    background: b.background,
    layers: [],
    brand: b,
    templateId: 0,
    mode: s.short ? 'Shorts' : 'Auto',
    source: s,
    sourceMediaId: '',
    variant: 'A',
    strategy: 'Auto',
    createdAt: now,
    updatedAt: now
  })
}
export const create = (d: Doc): Book => ({
  version: 1,
  documents: [d],
  active: d.id,
  selected: [d.id],
  assets: [],
  brands: [],
  favorites: []
})
export type Finding = {
  code: string
  layer?: string
  value?: number
  level: 'Warning' | 'Error' | 'Requires Review' | 'Information'
}
export type Quality = {
  status: Finding['level'] | 'Passed'
  scores: number[]
  score: number
  findings: Finding[]
  notChecked: string[]
  text: { id: string; lines: string[]; size: number; contrast: number; weak: number[] }[]
}
export type ThumbnailVariant = Pick<Doc, 'name' | 'id' | 'variant' | 'strategy' | 'source' | 'createdAt'> & {
  readabilityReport?: Quality
}
