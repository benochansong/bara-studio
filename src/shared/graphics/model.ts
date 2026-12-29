import { visualization } from '../visualization/model'
import { z } from 'zod'
import { mark } from '../animation/model'
import { ink, fontName } from '../titles/model'
const id = z.string().min(1).max(320),
  num = (a: number, b: number) => z.number().min(a).max(b),
  u = num(0, 1),
  px = num(0, 1024),
  frame = z.int().min(0).max(1e8)
export const shapes = [
  'Rectangle',
  'Rounded Rectangle',
  'Circle',
  'Ellipse',
  'Triangle',
  'Polygon',
  'Star',
  'Line',
  'Arrow',
  'Double Arrow',
  'Arc',
  'Ring',
  'Pie',
  'Diamond',
  'Speech Bubble',
  'Custom Path',
  'Bracket',
  'Corner Marker',
  'Target Marker',
  'Focus Box',
  'Highlight Box',
  'Ribbon',
  'Badge',
  'Banner',
  'Label',
  'Progress Bar',
  'Divider',
  'Connector',
  'Pointer',
  'Callout Line',
  'Dotted Line',
  'Dashed Line'
] as const
export const fx = [
  'None',
  'Fade In',
  'Slide Up',
  'Slide Down',
  'Slide Left',
  'Slide Right',
  'Pop In',
  'Bounce',
  'Elastic',
  'Typewriter',
  'Word Reveal',
  'Character Reveal',
  'Mask Reveal',
  'Scale Up',
  'Scale Down',
  'Rotation Reveal',
  'Blur Reveal',
  'Tracking Expansion',
  'Outline Reveal',
  'Gradient Sweep',
  'Highlight Sweep',
  'Drop In',
  'Impact Text',
  'Staggered Words',
  'Wave Text',
  'Focus Text',
  'Trim Paths',
  'Stroke Reveal',
  'Shape Morph',
  'Path Follow',
  'Outline Pulse',
  'Elastic Expansion',
  'Ticker',
  'Color Transition'
] as const
export const units = ['Character', 'Grapheme', 'Word', 'Phrase', 'Sentence', 'Line', 'Paragraph'] as const
export const properties = [
  'x',
  'y',
  'w',
  'h',
  'scale',
  'rotation',
  'opacity',
  'strokeWidth',
  'radius',
  'blur',
  'shadow',
  'sweep',
  'progress',
  'dashOffset',
  'fill',
  'stroke'
] as const
export const types = ['shape', 'text', 'icon', 'image', 'line', 'lens', 'group', 'spotlight'] as const
export const categories = [
  'Lower Third',
  'Information',
  'Callout',
  'Title',
  'Highlight',
  'Comparison',
  'Process',
  'Quote',
  'Broadcast',
  'YouTube'
] as const
const point = z.strictObject({ x: num(-5, 5), y: num(-5, 5) })
const knot = point.extend({ in: point.optional(), out: point.optional() })
export type Point = z.infer<typeof point>
export type Knot = z.infer<typeof knot>
export const binding = z.strictObject({
  id,
  datasetId: id.optional(),
  sourceReferenceId: id.optional(),
  field: id,
  value: z.union([z.string().max(2000), z.number(), z.array(z.number()).max(1000)]).optional(),
  valueType: z.enum([
    'Integer',
    'Decimal',
    'Percentage',
    'Currency',
    'Date',
    'Duration',
    'Category',
    'Series',
    'Comparison',
    'Ranking',
    'Time Series'
  ]),
  displayFormat: z.string().max(128),
  unit: z.string().max(32),
  precision: z.int().min(0).max(10),
  locale: z.enum(['ko-KR', 'en-US']),
  animationMode: z.enum(['None', 'Count', 'Reveal']),
  missingValuePolicy: z.enum(['Hide', 'Review', 'Dash'])
})
export type GraphicDataBinding = z.infer<typeof binding>
export const profile = z.strictObject({
  id,
  name: id,
  channelName: z.string().max(160),
  logo: id.optional(),
  primary: ink,
  secondary: ink,
  accent: ink,
  background: ink,
  text: ink,
  font: fontName,
  secondaryFont: fontName,
  numberFont: fontName,
  radius: px,
  strokeWidth: px,
  shadow: px,
  iconStyle: z.enum(['Outline', 'Solid']),
  animation: z.enum(fx),
  intensity: u,
  lower: id,
  card: id,
  callout: id
})
export type BrandGraphicProfile = z.infer<typeof profile>
const animation = z
  .strictObject({
    id,
    property: z.enum(properties),
    keys: z.array(mark.extend({ frame })).min(1).max(2048),
    enabled: z.boolean(),
    reverse: z.boolean(),
    loop: z.boolean(),
    delay: frame,
    stretch: num(0.01, 100)
  })
  .refine((a) => a.keys.every((v, i) => !i || v.frame > a.keys[i - 1].frame))
export type GraphicAnimation = z.infer<typeof animation>
export const layer = z
  .strictObject({
    id,
    name: id,
    type: z.enum(types),
    parent: id.optional(),
    role: id,
    visible: z.boolean(),
    locked: z.boolean(),
    start: frame,
    end: frame,
    space: z.enum(['screen', 'source', 'subject']),
    x: num(-5, 5),
    y: num(-5, 5),
    w: num(0.00001, 10),
    h: num(0.00001, 10),
    scale: num(0.001, 20),
    rotation: num(-3600, 3600),
    anchor: point,
    opacity: u,
    blend: z.enum(['source-over', 'multiply', 'screen', 'overlay', 'lighter', 'difference']),
    mask: z.enum(['None', 'Ellipse', 'Rectangle', 'Left', 'Top']),
    fill: ink,
    gradient: ink.optional(),
    stroke: ink,
    strokeWidth: px,
    alignStroke: z.enum(['Inside', 'Center', 'Outside']),
    cap: z.enum(['round', 'square', 'butt']),
    join: z.enum(['bevel', 'round', 'miter']),
    dash: z.array(px).max(16),
    dashOffset: num(-10000, 10000),
    radius: px,
    shadow: px,
    blur: num(0, 64),
    sweep: u,
    progress: u,
    outline: z.boolean(),
    shape: z.enum(shapes),
    points: z.array(knot).max(512),
    morph: z.array(knot).max(512),
    closed: z.boolean(),
    asset: id.optional(),
    icon: z.int().min(0).max(19),
    text: z.string().max(4000),
    font: fontName,
    fontSize: num(4, 512),
    weight: z.int().min(100).max(900),
    align: z.enum(['left', 'center', 'right']),
    unit: z.enum(units),
    effect: z.enum(fx),
    delay: frame,
    repeat: z.int().min(1).max(40),
    dx: num(-2, 2),
    dy: num(-2, 2),
    stagger: frame,
    zoom: num(1, 12),
    channels: z.array(animation).max(properties.length),
    binding: id.optional(),
    overrides: z.array(id).max(100)
  })
  .refine((v) => v.start < v.end && new Set(v.channels.map((c) => c.property)).size === v.channels.length)
export type Layer = z.infer<typeof layer>
export const documentSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    id,
    projectId: id,
    sequenceId: id,
    sceneId: id,
    clipId: id,
    name: id,
    width: z.int().positive().max(32768),
    height: z.int().positive().max(32768),
    fps: num(0.01, 500),
    startFrame: frame,
    endFrame: frame,
    offset: frame,
    originalDuration: z.int().min(1).max(1e8).optional(),
    visualization: visualization.optional(),
    layers: z.array(layer).min(1).max(256),
    brand: profile,
    templateId: id,
    templateVersion: z.literal(1),
    dataBindings: z.array(binding).max(128),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    entry: frame,
    exit: frame,
    reduce: z.boolean(),
    target: point,
    subject: id.optional(),
    loss: z.enum(['Hold', 'Fade', 'Hide', 'Reacquire', 'Manual']),
    route: z.enum(['Straight', 'Elbow', 'Curve', 'Double']),
    padding: num(0, 200),
    locked: z.boolean(),
    timeLocked: z.boolean(),
    sourceRevision: id,
    sourceReferenceId: id.optional(),
    sync: id,
    estimated: z.boolean()
  })
  .refine((d) => {
    const map = new Map(d.layers.map((l) => [l.id, l]))
    if (
      d.startFrame >= d.endFrame ||
      map.size !== d.layers.length ||
      d.visualization?.panels.some((c) => !map.has(c.id)) ||
      d.layers.reduce((t, l) => t + l.repeat, 0) > 1024 ||
      new Set(d.dataBindings.map((b) => b.id)).size !== d.dataBindings.length
    )
      return false
    return d.layers.every((l) => {
      if (l.binding && !d.dataBindings.some((b) => b.id === l.binding)) return false
      let p = l.parent,
        depth = 0
      while (p) {
        const g = map.get(p)
        if (!g || g.type !== 'group' || ++depth > 16) return false
        p = g.parent
      }
      return true
    })
  })
export type GraphicDocument = z.infer<typeof documentSchema>
export type MotionGraphicDocument = GraphicDocument
export const planSchema = z.strictObject({
  document: documentSchema,
  confidence: u,
  warnings: z.array(id).max(200),
  reason: id,
  source: z.enum(['Manual', 'Script', 'Subtitle', 'Verified', 'Review']),
  status: z.enum(['Pending', 'Approved', 'Rejected']),
  replace: id.optional()
})
export type MotionGraphicPlan = z.infer<typeof planSchema>
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const uid = () => crypto.randomUUID() as string
export function element(b: BrandGraphicProfile, type: Layer['type'], opts: Partial<Layer> = {}): Layer {
  return {
    id: uid(),
    name: type,
    role: type,
    type,
    visible: true,
    locked: false,
    start: 0,
    end: 1e8,
    space: 'screen',
    x: 0.5,
    y: 0.5,
    w: 0.2,
    h: 0.12,
    scale: 1,
    rotation: 0,
    anchor: { x: 0.5, y: 0.5 },
    opacity: 1,
    blend: 'source-over',
    mask: 'None',
    fill: type === 'text' ? b.text : b.accent,
    stroke: b.accent,
    strokeWidth: type === 'line' || type === 'icon' ? Math.max(2, b.strokeWidth) : 0,
    alignStroke: 'Center',
    cap: 'round',
    join: 'round',
    dash: [],
    dashOffset: 0,
    radius: b.radius,
    shadow: 0,
    blur: 0,
    sweep: 0.5,
    progress: 1,
    outline: type === 'line' || (type === 'icon' && b.iconStyle === 'Outline'),
    shape: 'Rounded Rectangle',
    points: [],
    morph: [],
    closed: false,
    icon: 0,
    text: '',
    font: b.font,
    fontSize: 50,
    weight: 700,
    align: 'center',
    unit: 'Line',
    effect: b.animation,
    delay: 0,
    repeat: 1,
    dx: 0.05,
    dy: 0,
    stagger: 2,
    zoom: 2,
    channels: [],
    overrides: [],
    ...opts
  }
}
export function formatValue(b: GraphicDataBinding, t = 1) {
  const v = b.value
  if (v === undefined || v === '') return b.missingValuePolicy === 'Dash' ? '—' : ''
  const n = typeof v === 'number' ? v * (b.animationMode === 'Count' ? clamp(t) : 1) : v
  return (
    (typeof n === 'number'
      ? new Intl.NumberFormat(b.locale, {
          minimumFractionDigits: b.precision,
          maximumFractionDigits: b.precision
        }).format(n)
      : String(n)) + b.unit
  )
}
