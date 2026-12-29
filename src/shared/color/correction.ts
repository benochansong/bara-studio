import {
  emptyHSL,
  freshGrade,
  type Grade,
  type RGB,
  type Lut,
  type HSL,
  type Creative,
  type curves,
  type hueGroups
} from './model'
import {
  clamp,
  mix,
  delta,
  y709,
  fromHsl,
  hsl,
  color,
  linearToSrgb,
  srgbToLinear,
  smooth,
  recToSrgb,
  srgbToRec
} from './space'
import { table, lookup } from './curves'
import { sampler, type Transform } from './lut'
const neutral = freshGrade('base')
export function resolved(input: Grade) {
  const g = { ...input, basic: { ...input.basic }, wb: { ...input.wb } }
  for (const key of input.muted) {
    const [section, field] = key.split('.')
    if (section === 'wb' || section === 'basic') {
      if (!field) Object.assign(g[section], neutral[section])
      else if (Object.hasOwn(neutral[section], field))
        Object.assign(g[section], { [field]: Reflect.get(neutral[section], field) })
    } else if (section === 'lut') g.lut = neutral.lut
    else if (['curves', 'wheels', 'hsl', 'selective', 'creative', 'detail'].includes(section))
      Object.assign(g, { [section]: {} })
  }
  return g
}
export const activeGrade = (g: Grade) =>
  g.enabled && (g.intensity > 0 || g.animationChannels.some((a) => a.path === 'intensity'))
export function weight(h: number, s: number, l: number, hue: HSL) {
  const soft = Math.max(0.0001, hue.softness * 0.25)
  const band = (x: number, min: number, max: number) =>
    smooth(1 + (x - min) / soft) * smooth(1 + (max - x) / soft)
  const dist = Math.abs(delta(h, hue.center))
  const m =
    smooth((hue.width - dist) / Math.max(0.01, hue.width * hue.feather)) *
    band(s, hue.satMin, hue.satMax) *
    band(l, hue.lumMin, hue.lumMax) *
    smooth(s / 0.05)
  return hue.invert ? 1 - m : m
}
export const matte = (v: RGB, g: Grade, group: (typeof hueGroups)[number]) =>
  weight(...hsl(...v), g.hsl[group] ?? emptyHSL(group))
const limiter = (x: number, soft: number) => {
  if (!soft) return clamp(x)
  const f = (a: number) => (a <= 1 - soft ? a : 1 - soft * Math.exp((1 - a - soft) / soft))
  return clamp(x > 0.5 ? f(x) : 1 - f(1 - x))
}
export const gainFromNeutral = ([r, g, b]: RGB) => {
  if (Math.min(r, g, b) < 12 || Math.max(r, g, b) > 248) throw Error('badNeutral')
  const rgb = [r, g, b].map((v) => srgbToLinear(v / 255)),
    avg = y709(rgb[0], rgb[1], rgb[2])
  const [red, green, blue] = rgb.map((x) => clamp(avg / x, 0.25, 4))
  return { red, green, blue, temperature: 0, tint: 0, preset: 'Custom' }
}
export function correction(
  grade: Grade,
  luts: Lut[],
  masks?: Map<HSL, Float32Array>,
  index?: () => number
): Transform {
  const g = resolved(grade),
    a = g.basic,
    wb = g.wb
  const lut = g.lut.id && g.lut.intensity ? luts.find((v) => v.id === g.lut.id) : undefined
  if (g.lut.id && g.lut.intensity && !lut) throw Error('missingLut')
  if (lut && (lut.input === 'log' || lut.input === 'hdr')) throw Error('unsupportedColor')
  const sample = lut && sampler(lut, g.lut.method)
  function apply(r: number, g1: number, b: number): RGB {
    const v = lut!.input === 'rec709' ? sample!(srgbToRec(r), srgbToRec(g1), srgbToRec(b)) : sample!(r, g1, b)
    const out = lut!.output === 'rec709' ? v.map(recToSrgb) : v
    const k = g.lut.intensity / 100
    return [mix(r, out[0], k), mix(g1, out[1], k), mix(b, out[2], k)]
  }
  const mult = 2 ** a.exposure,
    temp = wb.temperature / 100,
    tint = wb.tint / 100
  const m = [
    mult * wb.red * 2 ** (0.68 * temp + 0.24 * tint),
    mult * wb.green * 2 ** (-0.45 * tint),
    mult * wb.blue * 2 ** (-0.68 * temp + 0.24 * tint)
  ]
  const linear = m.some((v) => v !== 1)
  const gamma = 1 / a.gamma,
    contrast = 2 ** (a.contrast / 75),
    soft = a.softClip * 0.004
  const tone = (x: number, d: number) =>
    limiter(Math.max(0, (x - a.pivot) * contrast + a.pivot + d) ** gamma, soft)
  const rolls = Object.entries(g.wheels).map(([id, v]) => {
    const rgb = fromHsl(v.hue, 1, 0.5),
      gray = y709(...rgb)
    return { id, vec: rgb.map((c) => (c - gray) * v.strength * 0.006 + v.luma * 0.0035) }
  })
  const tab: Partial<Record<(typeof curves)[number], Float32Array>> = {}
  for (const [key, v] of Object.entries(g.curves))
    tab[key as keyof typeof tab] = table(v, key.startsWith('hue'))
  const groups = Object.values(g.hsl)
  const arc =
    groups.length || tab.hueHue || tab.hueSat || tab.hueLum || tab.lumSat || tab.satSat || tab.satLum
  const sets = Object.entries(g.selective)
  const looks = Object.entries(g.creative)
    .filter(([, v]) => v.enabled && v.amount && v.blend)
    .map(([k, v]) => ({ k, v, x: color(v.color), z: color(v.second), u: v.amount * 0.01 * v.blend }))
    .filter(({ k }) => !spatialKeys.includes(k))
  return (red, green, blue) => {
    let r = red,
      x = green,
      b = blue
    if (lut?.kind === 'technical') [r, x, b] = apply(r, x, b)
    if (linear) {
      r = linearToSrgb(srgbToLinear(r) * m[0])
      x = linearToSrgb(srgbToLinear(x) * m[1])
      b = linearToSrgb(srgbToLinear(b) * m[2])
    }
    let y = y709(r, x, b)
    const d =
      a.brightness * 0.005 +
      a.blacks * 0.0035 * smooth((0.26 - y) / 0.26) +
      a.whites * 0.0035 * smooth((y - 0.74) / 0.26) +
      a.shadows * 0.004 * smooth((0.64 - y) / 0.52) * smooth(y / 0.14) +
      a.highlights * 0.004 * smooth((y - 0.36) / 0.52) * smooth((1.1 - y) / 0.18)
    r = tone(r, d)
    x = tone(x, d)
    b = tone(b, d)
    if (a.saturation !== 100 || a.vibrance) {
      y = y709(r, x, b)
      const sat = a.saturation * 0.01 * (1 + a.vibrance * 0.01 * (1 - Math.max(r, x, b) + Math.min(r, x, b)))
      r = clamp(mix(y, r, sat))
      x = clamp(mix(y, x, sat))
      b = clamp(mix(y, b, sat))
    }
    if (rolls.length) {
      y = y709(r, x, b)
      for (const { id, vec } of rolls) {
        const k =
          id === 'lift'
            ? (1 - y) ** 2
            : id === 'gamma'
              ? 4 * y * (1 - y)
              : id === 'gain'
                ? y
                : id === 'shadows'
                  ? smooth((0.6 - y) / 0.5)
                  : id === 'midtones'
                    ? smooth(1 - 2 * Math.abs(y - 0.5))
                    : id === 'highlights'
                      ? smooth((y - 0.4) / 0.5)
                      : id === 'global'
                        ? 0.75
                        : 1
        r += k * vec[0]
        x += k * vec[1]
        b += k * vec[2]
      }
    }
    r = lookup(tab.red, lookup(tab.master, clamp(r)))
    x = lookup(tab.green, lookup(tab.master, clamp(x)))
    b = lookup(tab.blue, lookup(tab.master, clamp(b)))
    if (tab.luma) {
      y = y709(r, x, b)
      const o = lookup(tab.luma, y) - y
      r = clamp(r + o)
      x = clamp(x + o)
      b = clamp(b + o)
    }
    if (arc) {
      const [h, s, l] = hsl(r, x, b),
        hue = h / 360,
        protect = smooth(s / 0.08)
      let dh = (lookup(tab.hueHue, hue, 0.5) - 0.5) * 360 * protect,
        ds =
          (lookup(tab.hueSat, hue, 0.5) - 0.5) * 2 * protect +
          (lookup(tab.lumSat, l, 0.5) + lookup(tab.satSat, s, 0.5) - 1) * 2,
        dl = (lookup(tab.hueLum, hue, 0.5) - 0.5) * protect + lookup(tab.satLum, s, 0.5) - 0.5
      for (const v of groups) {
        const mask = masks?.get(v)
        const w = mask && index ? mask[index()] : weight(h, s, l, v)
        dh += v.hue * w
        ds += v.saturation * 0.01 * w
        dl += v.luminance * 0.005 * w
      }
      ;[r, x, b] = fromHsl(h + dh, clamp(s * (1 + ds)), clamp(l + dl))
    }
    if (sets.length) {
      const hi = Math.max(r, x, b),
        lo = Math.min(r, x, b),
        neutral = 1 - hi + lo
      const weights: Record<string, number> = {
        reds: r - Math.max(x, b),
        greens: x - Math.max(r, b),
        blues: b - Math.max(r, x),
        cyans: Math.min(x, b) - r,
        magentas: Math.min(r, b) - x,
        yellows: Math.min(r, x) - b,
        whites: neutral * smooth((lo - 0.5) * 2),
        blacks: neutral * smooth((0.5 - hi) * 2),
        neutrals: neutral * (1 - Math.abs(hi + lo - 1))
      }
      for (const [key, o] of sets) {
        const v = Math.max(0, weights[key]) * 0.01
        const f = (a: number, k: number) =>
          clamp(a - v * (k + o.black) * (o.relative ? (k + o.black >= 0 ? a : 1 - a) : 1))
        r = f(r, o.cyan)
        x = f(x, o.magenta)
        b = f(b, o.yellow)
      }
    }
    if (lut?.kind === 'creative') [r, x, b] = apply(r, x, b)
    for (const { k, v, x: c, z, u } of looks) {
      const l = y709(r, x, b)
      if (k === 'sepia') {
        const R = 0.393 * r + 0.769 * x + 0.189 * b,
          G = 0.349 * r + 0.686 * x + 0.168 * b,
          B = 0.272 * r + 0.534 * x + 0.131 * b
        r = mix(r, R, u)
        x = mix(x, G, u)
        b = mix(b, B, u)
      } else {
        const f = (a: number, i: number) => {
          const levels = Math.round(2 + v.radius * 30)
          const split = mix(z[i], c[i], smooth((l - v.threshold + 0.4) / 0.8))
          const next =
            k === 'mono'
              ? l
              : k === 'duotone'
                ? mix(z[i], c[i], l)
                : k === 'split'
                  ? a + (split - 0.5) * 0.35
                  : k === 'fade'
                    ? a * 0.72 + 0.18
                    : k === 'vintage'
                      ? a * 0.72 + c[i] * 0.28
                      : k === 'softContrast'
                        ? smooth(a)
                        : k === 'bleach'
                          ? a < 0.5
                            ? 2 * a * l
                            : 1 - 2 * (1 - a) * (1 - l)
                          : k === 'posterize'
                            ? Math.round(a * levels) / levels
                            : a
          return mix(a, next, u)
        }
        r = f(r, 0)
        x = f(x, 1)
        b = f(b, 2)
      }
    }
    const u = g.intensity / 100
    return [clamp(mix(red, r, u)), clamp(mix(green, x, u)), clamp(mix(blue, b, u))]
  }
}
export const spatialKeys = ['vignette', 'grain', 'bloom', 'glow', 'halation', 'aberration']
export const spatial = (g: Grade) =>
  Object.entries(g.creative).some(([k, v]) => spatialKeys.includes(k) && enabled(v)) ||
  Object.values(g.detail).some(enabled) ||
  Object.values(g.hsl).some((v) => v.blur || v.denoise) ||
  !!g.mask
function enabled(v: Pick<Creative, 'enabled' | 'amount'>) {
  return v.enabled && v.amount > 0
}
export const combine = (grades: Grade[], luts: Lut[]): Transform => {
  const f = grades.filter(activeGrade).map((g) => correction(g, luts))
  return (r, g, b) => {
    for (const v of f) [r, g, b] = v(r, g, b)
    return [r, g, b]
  }
}
