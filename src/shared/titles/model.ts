import { z } from 'zod'
import { mark } from '../animation/model'
const num = (lo: number, hi: number) => z.number().min(lo).max(hi)
const u = num(0, 1),
  px = num(0, 2048),
  deg = num(-360, 360),
  int = z.int().min(0).max(100000000)
export const ink = z.string().regex(/^#[0-9a-f]{6}$/i)
const id = z.string().min(1).max(320)
export const fontName = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[^\x00-\x1f"\\;,{}]+$/)
export const templateId = z.int().min(1).max(80)
const animId = z.int().min(1).max(40)
export const fill = z.object({
  mode: z.enum(['solid', 'linear', 'radial', 'multi', 'image', 'transparent']),
  alpha: u,
  angle: deg,
  x: u,
  y: u,
  scale: num(0.01, 8),
  reverse: z.boolean(),
  individual: z.boolean(),
  image: id.optional(),
  stops: z
    .array(z.object({ color: ink, at: u, alpha: u }))
    .min(2)
    .max(12)
})
export const stroke = z.object({
  color: ink,
  width: px,
  alpha: u,
  side: z.enum(['outer', 'center', 'inner']),
  join: z.enum(['round', 'bevel', 'miter'])
})
export const shade = z.object({
  kind: z.enum(['drop', 'inner', 'long', 'soft', 'glow', 'innerGlow', 'neon']),
  color: ink,
  alpha: u,
  x: num(-500, 500),
  y: num(-500, 500),
  distance: px,
  angle: deg,
  blur: num(0, 128),
  spread: num(0, 50),
  intensity: num(0, 4)
})
export const boxStyle = z.object({
  kind: z.enum([
    'none',
    'solid',
    'gradient',
    'round',
    'capsule',
    'marker',
    'underline',
    'accent',
    'badge',
    'panel',
    'bubble'
  ]),
  color: ink,
  end: ink,
  alpha: u,
  pad: px,
  radius: px,
  border: ink,
  width: px,
  shadow: z.boolean(),
  auto: z.boolean()
})
const depth = z.object({
  material: z.enum(['flat', 'metal', 'gold', 'silver']),
  depth: num(0, 80),
  bevel: num(0, 24),
  emboss: z.boolean(),
  rx: deg,
  ry: deg,
  rz: deg,
  light: deg,
  power: num(0, 2),
  side: ink,
  highlight: ink,
  perspective: u
})
export const runStyle = z
  .object({
    font: fontName,
    size: num(1, 2048),
    weight: z.int().min(100).max(1000),
    color: ink,
    italic: z.boolean(),
    underline: z.boolean(),
    strike: z.boolean(),
    shift: num(-500, 500),
    highlight: ink,
    fill,
    strokes: z.array(stroke).max(6),
    shadows: z.array(shade).max(6),
    back: boxStyle
  })
  .partial()
const rich = z.object({ start: int, end: int, style: runStyle }).refine((v) => v.end > v.start)
const easing = z.enum(['linear', 'ease-in', 'ease-out', 'ease-in-out', 'smooth'])
export const action = z.object({
  id: animId,
  unit: z.enum(['text', 'paragraph', 'line', 'word', 'character', 'selection']),
  start: int,
  end: int,
  duration: int,
  delay: int,
  stagger: num(0, 10000),
  easing,
  direction: deg,
  intensity: num(0, 3),
  loop: z.boolean(),
  reverse: z.boolean(),
  seed: int,
  typingSpeed: num(0, 300),
  cursor: z.enum(['off', 'bar', 'block', 'line']),
  blink: z.boolean(),
  pause: num(0, 600),
  punctuation: num(0, 600)
})
export const animationFields = [
  'red',
  'green',
  'blue',
  'angle',
  'centerX',
  'centerY',
  'stop',
  'tracking',
  'blur',
  'reveal',
  'stroke',
  'shadow',
  'glow',
  'z',
  'number'
] as const
const channel = z.object({ field: z.enum(animationFields), keys: z.array(mark).max(10000) })
export const decimal = z.string().regex(/^[+-]?\d{1,30}(?:\.\d{1,12})?$/)
export const counter = z.object({
  mode: z.enum(['count', 'rolling', 'odometer', 'percent', 'currency', 'progress', 'date']),
  from: decimal,
  to: decimal,
  duration: int,
  places: z.int().min(0).max(12),
  prefix: z.string().max(80),
  suffix: z.string().max(80),
  symbol: z.string().max(10),
  group: z.boolean(),
  plus: z.boolean(),
  format: z.enum(['plain', 'won', 'thousand', 'man', 'eok', 'jo', 'korean', 'year']),
  rounding: z.enum(['round', 'floor', 'ceil', 'truncate']),
  easing
})
export const graphic = z.object({
  chart: z
    .object({
      type: z.enum(['bar', 'line', 'pie']),
      values: z.array(z.number().nonnegative().max(1e12)).min(1).max(100),
      frames: z.int().positive()
    })
    .optional(),
  kind: z.enum(['title', 'ranking', 'lower', 'callout', 'card', 'number']),
  style: z.int().min(0).max(9),
  rank: z.int().min(0).max(10000),
  previous: int,
  medals: z.boolean(),
  subtitle: z.string().max(500),
  description: z.string().max(2000),
  company: z.string().max(300),
  location: z.string().max(300),
  date: z.string().max(100),
  icon: z.string().max(60),
  value: z.string().max(120),
  unit: z.string().max(80),
  image: id.optional(),
  accent: ink,
  secondary: ink,
  secondaryFont: fontName,
  numberFont: fontName,
  bar: z.boolean(),
  divider: z.boolean(),
  marker: z.enum(['arrow', 'pointer', 'line', 'circle', 'rectangle', 'badge', 'highlight']),
  tx: u,
  ty: u,
  follow: z.enum(['screen', 'camera', 'focus', 'target']),
  linkId: id.optional()
})
export const design = z.object({
  version: z.literal(1),
  template: templateId,
  brand: id.optional(),
  linked: z.boolean(),
  edited: z.boolean(),
  locked: z.boolean(),
  group: id.optional(),
  weight: z.int().min(100).max(1000),
  italic: z.boolean(),
  underline: z.boolean(),
  strike: z.boolean(),
  caps: z.enum(['none', 'upper', 'small']),
  shift: num(-500, 500),
  tracking: num(-100, 500),
  spacing: num(-100, 500),
  leading: num(0.5, 5),
  sx: num(0.1, 5),
  sy: num(0.1, 5),
  align: z.enum(['left', 'center', 'right', 'justify']),
  vertical: z.enum(['top', 'middle', 'bottom']),
  direction: z.enum(['auto', 'ltr', 'rtl']),
  writing: z.enum(['horizontal', 'vertical']),
  indent: px,
  paragraph: px,
  box: z.object({
    mode: z.enum(['autoWidth', 'autoHeight', 'fixed']),
    w: num(0.02, 1),
    h: num(0.01, 1),
    wrap: z.boolean(),
    fit: z.boolean(),
    maxLines: z.int().min(1).max(1000),
    min: num(1, 500),
    max: num(1, 2048),
    pad: px,
    margin: num(0, 0.4),
    portraitMargin: num(0, 0.4),
    x: u,
    y: u,
    responsive: z.boolean()
  }),
  fill,
  back: boxStyle,
  strokes: z.array(stroke).max(6),
  shadows: z.array(shade).max(6),
  depth,
  runs: z.array(rich).max(10000),
  entrance: action.optional(),
  emphasis: action.optional(),
  exit: action.optional(),
  channels: z.array(channel).max(30),
  retime: z.boolean(),
  offset: int.optional(),
  length: int.optional(),
  counter: counter.optional(),
  graphic
})
export const styled = z.object({
  value: z.string().max(20000),
  font: fontName,
  size: num(1, 2048),
  color: ink,
  design
})
export const brand = z.object({
  caption: styled.optional(),
  id,
  name: id,
  logo: id.optional(),
  primary: ink,
  secondary: ink,
  accent: ink,
  background: ink,
  font: fontName,
  secondaryFont: fontName,
  numberFont: fontName,
  title: templateId,
  subtitle: templateId,
  lower: templateId,
  animation: animId,
  transition: z.int().min(1).max(60),
  margin: num(0, 0.4),
  portraitMargin: num(0, 0.4)
})
export const kits = z.object({
  defaultId: id.optional(),
  brands: z.array(brand).max(100),
  saved: z.array(z.object({ name: id, text: styled })).max(100),
  colors: z.array(ink).max(100)
})
export type Face = z.infer<typeof styled>
export type Design = z.infer<typeof design>
export type Action = z.infer<typeof action>
export type Graphic = Design['graphic']
export type Counter = z.infer<typeof counter>
export type RunStyle = z.infer<typeof runStyle>
export type Brand = z.infer<typeof brand>
export type Kit = z.infer<typeof kits>
export type Title = Extract<import('../project').TimelineClip, { type: 'text' }>
export const baseStroke: Design['strokes'][number] = {
  color: '#070b17',
  width: 6,
  alpha: 1,
  side: 'outer',
  join: 'round'
}
export const baseShade: Design['shadows'][number] = {
  kind: 'drop',
  color: '#050919',
  alpha: 0.8,
  x: 0,
  y: 0,
  distance: 5,
  angle: 75,
  blur: 10,
  spread: 0,
  intensity: 1
}
export const baseCounter: Counter = {
  mode: 'count',
  from: '0',
  to: '100',
  duration: 90,
  places: 0,
  group: true,
  plus: false,
  format: 'plain',
  rounding: 'round',
  symbol: '',
  prefix: '',
  suffix: '',
  easing: 'linear'
}
export const defaultFont = 'Malgun Gothic'
export function basics(): Design {
  return {
    version: 1,
    template: 1,
    linked: false,
    edited: false,
    locked: false,
    weight: 700,
    italic: false,
    underline: false,
    strike: false,
    caps: 'none',
    shift: 0,
    tracking: 0,
    spacing: 0,
    leading: 1.25,
    sx: 1,
    sy: 1,
    align: 'center',
    vertical: 'middle',
    direction: 'auto',
    writing: 'horizontal',
    indent: 0,
    paragraph: 0,
    box: {
      mode: 'autoHeight',
      w: 0.84,
      h: 0.42,
      wrap: true,
      fit: true,
      maxLines: 5,
      min: 20,
      max: 420,
      pad: 18,
      margin: 0.06,
      portraitMargin: 0.085,
      x: 0.5,
      y: 0.5,
      responsive: true
    },
    fill: {
      mode: 'solid',
      alpha: 1,
      angle: 90,
      x: 0.5,
      y: 0.5,
      scale: 1,
      reverse: false,
      individual: false,
      stops: [
        { at: 0, color: '#ffffff', alpha: 1 },
        { at: 1, color: '#57b7ff', alpha: 1 }
      ]
    },
    back: {
      kind: 'none',
      color: '#101928',
      end: '#213255',
      alpha: 0.96,
      pad: 22,
      radius: 18,
      border: '#4285ff',
      width: 0,
      shadow: false,
      auto: true
    },
    strokes: [],
    shadows: [],
    depth: {
      material: 'flat',
      depth: 0,
      bevel: 0,
      emboss: false,
      rx: 0,
      ry: 0,
      rz: 0,
      light: -60,
      power: 1,
      side: '#614127',
      highlight: '#fff6c4',
      perspective: 0.35
    },
    runs: [],
    channels: [],
    retime: true,
    graphic: {
      kind: 'title',
      style: 0,
      rank: 0,
      previous: 0,
      medals: true,
      subtitle: '',
      description: '',
      company: '',
      location: '',
      date: '',
      icon: '',
      value: '',
      unit: '',
      accent: '#4dbff7',
      secondary: '#ffffff',
      secondaryFont: defaultFont,
      numberFont: defaultFont,
      bar: true,
      divider: true,
      marker: 'circle',
      tx: 0.7,
      ty: 0.35,
      follow: 'screen'
    }
  }
}
export function face(text: Title['text']): Face {
  return text.design
    ? (text as Face)
    : {
        ...text,
        font: fontName.safeParse(text.font).success ? text.font : defaultFont,
        color: ink.safeParse(text.color).success ? text.color : '#ffffff',
        size: Math.max(1, Math.min(2048, text.size)),
        design: basics()
      }
}
