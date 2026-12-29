import { clamp, hex, hsl, y709, yuv } from './space'
import type { Stats, RGB } from './model'
import type { Pixels } from './spatial'
export interface Frame {
  data: Pixels
  width: number
  height: number
}
export interface Area {
  x: number
  y: number
  w: number
  h: number
}
const all = { x: 0, y: 0, w: 1, h: 1 }
export function analyze({ data, width: w, height: h }: Frame, skipBars = true, area: Area = all, step = 1) {
  const rgb = new Float64Array(3),
    square = new Float64Array(3),
    dark = new Float64Array(3),
    light = new Float64Array(3),
    neutral = new Float64Array(3)
  const hist = Array.from({ length: 4 }, () => new Uint32Array(256))
  let count = 0,
    avg = 0,
    sat = 0,
    nd = 0,
    nl = 0,
    ng = 0,
    black = 0,
    white = 0
  const start = Math.floor(clamp(area.y) * h),
    end = Math.ceil(clamp(area.y + area.h) * h),
    left = Math.floor(clamp(area.x) * w),
    right = Math.ceil(clamp(area.x + area.w) * w)
  if (data.length !== w * h * 4) throw Error('dimensions')
  const jump = Math.max(1, Math.round(step))
  for (let y = start; y < end; y += jump)
    for (let x = left; x < right; x += jump) {
      const i = 4 * (w * y + x)
      if (!data[i + 3]) continue
      const r = data[i],
        g = data[i + 1],
        b = data[i + 2],
        hi = Math.max(r, g, b),
        lo = Math.min(r, g, b)
      if (skipBars && hi < 5) continue
      const l = y709(r, g, b),
        d = hi - lo
      const gray = l >= 24 && l < 236 && d < Math.max(14, l * 0.19)
      count++
      avg += l
      sat += d / Math.max(1, hi)
      if (l < 70) nd++
      if (l >= 185) nl++
      if (gray) ng++
      if (l < 2) black++
      if (l >= 253) white++
      for (let k = 0; k < 3; k++) {
        const a = data[i + k]
        hist[k][a]++
        rgb[k] += a
        square[k] += a * a
        if (l < 70) dark[k] += a
        if (l >= 185) light[k] += a
        if (gray) neutral[k] += a
      }
      hist[3][Math.round(l)]++
    }
  const div = Math.max(1, count)
  const quantile = (f: number) => {
    let sum = 0
    for (let i = 0; i < 256; i++) if ((sum += hist[3][i]) >= f * count) return i / 255
    return 1
  }
  const triple = (fn: (k: number) => number) => [0, 1, 2].map(fn) as RGB
  const mean = triple((k) => rgb[k] / div)
  const low = quantile(0.025),
    high = quantile(0.975)
  const stats: Stats = {
    rgb: mean,
    variance: triple((k) => Math.sqrt(Math.max(0, square[k] / div - mean[k] ** 2))),
    shadow: triple((k) => (nd ? dark[k] / nd : mean[k])),
    light: triple((k) => (nl ? light[k] / nl : mean[k])),
    neutral: triple((k) => (ng > count * 0.01 ? neutral[k] / ng : mean[k])),
    low,
    high,
    median: quantile(0.5),
    mean: avg / (255 * div),
    saturation: sat / div,
    contrast: high - low,
    black: black / div,
    white: white / div,
    count,
    confidence: count ? clamp((high - low) * 1.8, 0.12, 1) * clamp(1.2 - (black + white) / div, 0.2, 1) : 0
  }
  return { stats, hist }
}
export function sample(f: Frame, x: number, y: number, size: number) {
  const half = Math.max(0, Math.min(5, Math.floor(size / 2))),
    sum = [0, 0, 0, 0]
  let n = 0
  for (let j = Math.max(0, y - half); j <= Math.min(f.height - 1, y + half); j++)
    for (let i = Math.max(0, x - half); i <= Math.min(f.width - 1, x + half); i++) {
      const p = 4 * (j * f.width + i)
      for (let c = 0; c < 4; c++) sum[c] += f.data[p + c]
      n++
    }
  const rgb = sum.slice(0, 3).map((v) => v / Math.max(1, n)) as RGB
  const u = rgb.map((v) => v / 255) as RGB
  return {
    x,
    y,
    rgb,
    alpha: sum[3] / Math.max(1, n) / 255,
    hex: hex(rgb),
    hsl: hsl(...u),
    hsv: hsl(...u, true),
    luma: y709(...u)
  }
}
export type Scope = 'luma' | 'rgb' | 'parade' | 'yuv' | 'vector'
export function scopes(f: Frame, kind: Scope, res = 256, step = 2, zoom = 1, area: Area = all) {
  const width = res,
    height = 256,
    channels = Array.from({ length: 3 }, () => new Uint32Array(width * height))
  const point = (c: number, x: number, y: number) => {
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1)
      channels[c][(255 - Math.round(y * 255)) * width + Math.round(x * (width - 1))]++
  }
  for (let y = 0; y < f.height; y += Math.max(1, step))
    for (let x = 0; x < f.width; x += Math.max(1, step)) {
      const i = 4 * (y * f.width + x),
        u = x / Math.max(1, f.width - 1),
        v = y / Math.max(1, f.height - 1)
      if (!f.data[i + 3] || u < area.x || u > area.x + area.w || v < area.y || v > area.y + area.h) continue
      const rgb: RGB = [f.data[i] / 255, f.data[i + 1] / 255, f.data[i + 2] / 255]
      if (kind === 'luma') point(0, u, y709(...rgb))
      else if (kind === 'vector') {
        const [, cb, cr] = yuv(rgb)
        point(0, 0.5 + ((cb - 128) / 255) * zoom, 0.5 + ((cr - 128) / 255) * zoom)
      } else {
        const a = kind === 'yuv' ? yuv(rgb).map((v) => clamp(v / 255)) : rgb
        for (let c = 0; c < 3; c++) point(c, kind === 'rgb' ? u : (c + u) / 3, a[c])
      }
    }
  return { width, height, channels }
}
export function average(items: Stats[]): Stats {
  if (!items.length) throw Error('empty')
  const out = structuredClone(items[0])
  const mean = (f: (s: Stats) => number) => items.reduce((v, s) => v + f(s), 0) / items.length
  for (const k of ['rgb', 'neutral', 'light', 'shadow', 'variance'] as const)
    out[k] = out[k].map((_, i) => mean((s) => s[k][i])) as RGB
  for (const k of [
    'low',
    'median',
    'high',
    'mean',
    'saturation',
    'contrast',
    'black',
    'white',
    'confidence'
  ] as const)
    out[k] = mean((s) => s[k])
  out.count = items.reduce((n, s) => n + s.count, 0)
  return out
}
