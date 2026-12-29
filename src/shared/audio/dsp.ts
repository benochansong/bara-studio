import type { Curve, Point, Clip, Track } from './model'
import { convert } from './clock'

export const dbToGain = (x: number) => (Number.isFinite(x) ? Math.pow(10, Math.min(x, 48) / 20) : 0)
export const gainToDb = (v: number) => (v > 0 && Number.isFinite(v) ? 20 * Math.log10(v) : -Infinity)
export const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x))
const bezier = (x: number, a = 0.25, b = 0.75) => x * (3 * (1 - x) * ((1 - x) * a + x * b) + x * x)
export function fadeCurve(x: number, c?: Curve) {
  x = clamp(x)
  if (!c) return x
  if (c.reverse) x = 1 - x
  const v =
    c.type === 'power'
      ? Math.sin((Math.PI * x) / 2)
      : c.type === 'exp'
        ? x * x * x
        : c.type === 'log'
          ? Math.log10(1 + 9 * x)
          : c.type === 's'
            ? x * x * (3 - 2 * x)
            : c.type === 'bezier'
              ? bezier(x, c.a, c.b)
              : x
  return (c.reverse ? 1 - v : v) * dbToGain(c.level ?? 0)
}
// dB interpolation. Handle ordinates are relative to the adjacent segment, at 1/3 and 2/3 of its duration.
export function envelope(points: Point[] | undefined, n: number) {
  if (!points?.length) return 0
  if (n <= points[0].sample) return points[0].valueDb
  let lo = 0,
    hi = points.length
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (points[mid].sample <= n) lo = mid
    else hi = mid
  }
  const p = points[lo],
    q = points[hi]
  if (!q || p.mode === 'hold') return p.valueDb
  const x = (n - p.sample) / (q.sample - p.sample)
  const v =
    p.mode === 'linear'
      ? x
      : p.mode === 'in'
        ? x * x
        : p.mode === 'out'
          ? 1 - (1 - x) ** 2
          : p.mode === 'smooth'
            ? x * x * (3 - 2 * x)
            : bezier(x, p.handleOut, q.handleIn)
  return p.valueDb + (q.valueDb - p.valueDb) * v
}
export type Options = {
  raw?: boolean
  clipGain?: boolean
  trackGain?: boolean
  clipEffects?: boolean
  preFader?: boolean
  trackAutomation?: boolean
}
export function amplitude(c: Clip, t: Track, hz: number, start: number, total: number, o: Options = {}) {
  const a = c.audio,
    e = a.edit,
    fx = !o.raw && o.clipEffects !== false,
    bus = !o.raw && !o.preFader
  const first = fx ? Math.min(total, Math.round((a.fadeIn ?? 0) * hz)) : 0,
    last = fx ? Math.min(total, Math.round((a.fadeOut ?? 0) * hz)) : 0
  const base = dbToGain(
    (fx && o.clipGain !== false ? a.gainDb : 0) + (bus && o.trackGain !== false ? (t.volume ?? 0) : 0)
  )
  const points = fx && !e?.bypass ? e?.points : undefined,
    auto = bus && o.trackAutomation !== false ? t.automation : undefined
  const scale = (e?.hz ?? hz) / hz,
    ratio = (t.automationHz ?? hz) / hz
  return (n: number) => {
    let v = base
    if (first && n < first) v *= fadeCurve(n / first, e?.inCurve)
    if (last && n >= total - last) v *= fadeCurve((total - 1 - n) / last, e?.outCurve)
    if (points?.length) v *= dbToGain(envelope(points, n * scale))
    if (auto?.length) v *= dbToGain(envelope(auto, (start + n) * ratio))
    return v
  }
}
export function panGains(value: number, mono = false) {
  const p = clamp(value / 100, -1, 1)
  // FFmpeg expands mono to two -3 dB channels. Compensate before equal-power panning.
  return mono
    ? [Math.SQRT2 * Math.cos(((p + 1) * Math.PI) / 4), Math.SQRT2 * Math.sin(((p + 1) * Math.PI) / 4)]
    : [1 - Math.max(0, p), 1 + Math.min(0, p)]
}
export function processor(
  c: Clip,
  t: Track,
  hz: number,
  start: number,
  total: number,
  mono: boolean,
  o: Options = {}
) {
  const gain = amplitude(c, t, hz, start, total, o),
    fx = !o.raw && o.clipEffects !== false,
    e = fx ? c.audio.edit : undefined,
    mode = e?.mode
  const [l, r] = panGains(fx ? c.audio.pan : 0, mono),
    [bl, br] = panGains(e?.balance ?? 0),
    [tl, tr] = panGains(o.raw || o.preFader ? 0 : (t.pan ?? 0))
  const left = l * tl * bl * (e?.invert ? -1 : 1),
    right = r * tr * br * (e?.invert ? -1 : 1)
  return (src: Float32Array, dst: Float32Array, first: number, index = 0) => {
    let peak = 0
    for (let i = 0, j = index * 2; i < src.length; i += 2, j += 2) {
      const a = src[i],
        b = src[i + 1],
        v = gain(first + i / 2)
      if (!Number.isFinite(a + b + v)) throw Error('nonfinite PCM')
      const x = mode === 'mono' ? (a + b) / 2 : mode === 'right' || mode === 'swap' ? b : a
      const y = mode === 'mono' ? (a + b) / 2 : mode === 'left' || mode === 'swap' ? a : b
      dst[j] += x * left * v
      dst[j + 1] += y * right * v
      if (!Number.isFinite(dst[j] + dst[j + 1])) throw Error('overflow')
      peak = Math.max(peak, Math.abs(dst[j]), Math.abs(dst[j + 1]))
    }
    return peak
  }
}
export function zeroCrossing(x: Float32Array, at: number, radius: number, direction = 0) {
  let best = at,
    score = Infinity
  for (let i = Math.max(1, at - radius); i < Math.min(x.length / 2, at + radius + 1); i++) {
    if (direction && direction * (i - at) <= 0) continue
    const j = i * 2,
      l = x[j],
      r = x[j + 1],
      prev = x[j - 2],
      other = x[j - 1]
    if ((l * prev > 0 || r * other > 0) && Math.max(Math.abs(l), Math.abs(r)) > 0.003) continue
    const cost =
      Math.abs(l) +
      Math.abs(r) +
      0.25 * (Math.abs(prev) + Math.abs(other)) +
      (0.02 * Math.abs(i - at)) / Math.max(1, radius)
    if (cost < score) {
      score = cost
      best = i
    }
  }
  return best
}
export function normalized(
  _method: 'peak' | 'rms' | 'lufs',
  level: number | null,
  peak: number | null,
  target: number,
  maxGain = 12,
  ceiling = -1
) {
  if (level === null || !Number.isFinite(level) || level < -75 || peak === null || !Number.isFinite(peak))
    return null
  return clamp(Math.min(target - level, ceiling - peak), -60, clamp(maxGain, 0, 24))
}
export const pointAt = (p: Point, from: number, to: number) => ({ ...p, sample: convert(p.sample, from, to) })
