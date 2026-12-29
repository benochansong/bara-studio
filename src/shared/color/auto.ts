import { freshGrade, type Grade, type Stats, type RGB } from './model'
import { clamp, mix, srgbToLinear, y709, fromHsl, hsl } from './space'
import { average } from './analysis'
import { withKey } from './curves'
export const styles = [
  'Natural',
  'Balanced',
  'Documentary',
  'Economic News',
  'Educational',
  'Cinematic',
  'Bright and Clean',
  'High Contrast',
  'Warm',
  'Cool',
  'Industrial',
  'Technology',
  'Vintage',
  'Black and White',
  'Custom'
]
export const koStyles = [
  '자연',
  '균형',
  '다큐',
  '경제 뉴스',
  '교육',
  '영화',
  '밝고 깨끗하게',
  '높은 대비',
  '따뜻하게',
  '차갑게',
  '산업',
  '기술',
  '빈티지',
  '흑백',
  '사용자'
]
export const matchModes = [
  'combined',
  'exposure',
  'contrast',
  'white',
  'saturation',
  'statistics',
  'tonal',
  'shadows',
  'highlights',
  'blacks',
  'whites'
] as const
export type Match = (typeof matchModes)[number]
export type Targets = {
  exposure: number
  contrast: number
  saturation: number
  wb: number
  protectHigh: number
  protectLow: number
  strength: number
  limit: number
  temperature: number
}
const profiles = [
  [0.46, 0.71, 0.34, 0.38, 0.85, 0.65, 0.7, 1.3, 0],
  [0.49, 0.76, 0.36, 0.55, 0.85, 0.72, 0.84, 1.6, 0],
  [0.45, 0.75, 0.32, 0.4, 0.8, 0.64, 0.76, 1.3, 2],
  [0.52, 0.8, 0.32, 0.53, 0.8, 0.8, 0.85, 1.5, -5],
  [0.54, 0.7, 0.37, 0.62, 0.88, 0.88, 0.8, 1.5, 2],
  [0.41, 0.83, 0.38, 0.25, 0.85, 0.6, 0.78, 1.25, -3],
  [0.6, 0.74, 0.35, 0.58, 0.95, 0.9, 0.91, 1.7, 0],
  [0.47, 0.88, 0.39, 0.41, 0.62, 0.5, 0.92, 1.5, 0],
  [0.5, 0.76, 0.4, 0.27, 0.7, 0.75, 0.8, 1.5, 21],
  [0.48, 0.71, 0.37, 0.32, 0.8, 0.7, 0.8, 1.5, -23],
  [0.43, 0.82, 0.25, 0.4, 0.8, 0.61, 0.82, 1.3, -11],
  [0.49, 0.81, 0.42, 0.5, 0.8, 0.8, 0.77, 1.6, -15],
  [0.48, 0.65, 0.24, 0.24, 0.89, 0.74, 0.75, 1.25, 17],
  [0.47, 0.79, 0, 0, 0.72, 0.65, 0.87, 1.4, 0],
  [0.5, 0.75, 0.34, 0.5, 0.8, 0.75, 0.8, 1.6, 0]
]
export function targets(i: number): Targets {
  const [exposure, contrast, saturation, wb, protectHigh, protectLow, strength, limit, temperature] =
    profiles[i]
  return { exposure, contrast, saturation, wb, protectHigh, protectLow, strength, limit, temperature }
}
export function automatic(
  id: string,
  s: Stats,
  style = 1,
  strength = 1,
  mode: Match = 'combined',
  ref?: Stats,
  custom?: Targets
) {
  if (!s.count || (ref && !ref.count)) throw Error('empty')
  const t = custom ?? targets(style)
  const g = freshGrade(id),
    a = g.basic
  const use = (key: Match) => mode === 'combined' || mode === key
  const w = clamp(strength, 0, 1) * s.confidence * (ref ? 1 : t.strength)
  const delta = (v: number, k = 35) => clamp(v, -k, k) * w
  const low = s.mean < 0.14 || s.mean > 0.88 ? 0.42 : 1
  const bright = (v: Stats) => Math.max(0.02, 0.55 * v.mean + 0.45 * v.median)
  const desired = ref ? bright(ref) : t.exposure
  const ev = delta(Math.log2(Math.max(0.004, srgbToLinear(desired)) / srgbToLinear(bright(s))), t.limit) * low
  if (use('exposure')) a.exposure = ev
  const shift = (v: number) => clamp(v * 2 ** (a.exposure / 2.2))
  if (use('contrast'))
    a.contrast = delta(((ref?.contrast ?? t.contrast) - s.contrast * 2 ** (a.exposure / 2.2)) * 65, 24)
  if (use('highlights'))
    a.highlights = delta(((ref?.high ?? 0.93) - shift(s.high)) * 80 - 60 * s.white, 22) * t.protectHigh
  if (use('shadows'))
    a.shadows = delta(((ref?.low ?? 0.07) - shift(s.low)) * 80 + 30 * s.black, 22) * t.protectLow
  if (use('whites')) a.whites = delta(((ref?.high ?? 0.94) - shift(s.high)) * 52, 12)
  if (use('blacks')) a.blacks = delta(((ref?.low ?? 0.045) - shift(s.low)) * 60, 12)
  if (use('saturation'))
    a.saturation =
      style === 13 && !ref
        ? 100 * (1 - clamp(strength))
        : 100 +
          delta(((ref?.saturation ?? t.saturation) - s.saturation) * 130, 42) * clamp(s.saturation / 0.16)
  if (use('white') || mode === 'statistics') {
    const channels = (rgb: RGB) => {
      const y = Math.max(1, y709(...rgb))
      return rgb.map((v) => clamp(v / y, 0.5, 1.8))
    }
    const from = channels(ref ? s.rgb : s.neutral),
      to = ref ? channels(ref.rgb) : [1, 1, 1]
    const [red, green, blue] = from.map((v, i) => 2 ** delta(Math.log2(to[i] / v) * 2.1, 0.9) * 1)
    const k = ref ? 1 : t.wb
    Object.assign(g.wb, {
      red: mix(1, red, k),
      green: mix(1, green, k),
      blue: mix(1, blue, k),
      temperature: ref ? 0 : t.temperature * w,
      preset: 'Auto'
    })
  }
  if (ref && (mode === 'statistics' || mode === 'combined')) {
    for (const [key, v] of [
      ['shadows', 'shadow'],
      ['highlights', 'light']
    ] as const) {
      const rgb = ref[v].map((a, i) => clamp(0.5 + (a - s[v][i] - (ref.mean - s.mean) * 255) / 255)) as RGB
      const [hue, sat] = hsl(...rgb)
      if (sat > 0.02) {
        const color = fromHsl(hue, 1, 0.5)
        g.wheels[key] = { hue, strength: clamp(sat * 20, 0, 10) * w * Math.max(...color), luma: 0 }
      }
    }
    if (mode === 'statistics')
      for (const [k, i] of (['red', 'green', 'blue'] as const).map((s, i) => [s, i] as const)) {
        const x = clamp(s.rgb[i] / 255, 0.15, 0.85),
          scale = clamp(ref.variance[i] / Math.max(6, s.variance[i]), 0.7, 1.3)
        g.curves[k] = {
          smooth: true,
          points: [
            { x: 0, y: 0 },
            { x: x - 0.1, y: clamp(x - 0.1 * mix(1, scale, w)) },
            { x: x + 0.1, y: clamp(x + 0.1 * mix(1, scale, w)) },
            { x: 1, y: 1 }
          ]
        }
      }
  }
  if (mode === 'tonal' && ref && s.low + 0.02 < s.median && s.median + 0.02 < s.high) {
    const keys = ['low', 'median', 'high'] as const
    g.curves.luma = {
      smooth: true,
      points: [
        { x: 0, y: 0 },
        ...keys.map((k) => ({ x: clamp(s[k], 0.001, 0.999), y: mix(s[k], ref[k], w) })),
        { x: 1, y: 1 }
      ]
    }
  }
  g.auto = { style: styles[style], mode, strength, confidence: s.confidence, samples: 1 }
  return g
}
export type Sample = { frame: number; stats: Stats }
export function stabilize(items: Sample[], build: (s: Stats) => Grade) {
  const groups: Sample[][] = []
  for (const a of items) {
    const prior = groups.at(-1)?.at(-1)?.stats
    if (
      !prior ||
      Math.abs(prior.mean - a.stats.mean) > 0.23 ||
      Math.abs(prior.contrast - a.stats.contrast) > 0.43 ||
      prior.rgb.some((x, i) => Math.abs(x - a.stats.rgb[i]) > 96)
    )
      groups.push([])
    groups.at(-1)!.push(a)
  }
  const list = groups.map((a) => ({ n: a[0].frame, g: build(average(a.map((v) => v.stats))) }))
  let out = list[0].g
  if (out.auto) out.auto.samples = items.length
  if (list.length > 1) {
    let prev = out.basic.exposure
    for (const { g, n } of list) {
      g.basic.exposure = prev = clamp(g.basic.exposure, prev - 0.85, prev + 0.85)
      for (const k of [
        'exposure',
        'contrast',
        'saturation',
        'highlights',
        'shadows',
        'whites',
        'blacks'
      ] as const)
        out = withKey(out, 'basic.' + k, n, g.basic[k], 'hold')
      for (const k of ['red', 'green', 'blue'] as const) out = withKey(out, 'wb.' + k, n, g.wb[k], 'hold')
    }
  }
  return out
}
