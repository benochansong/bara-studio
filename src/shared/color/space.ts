import type { RGB, Info } from './model'
export const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : Number.isFinite(v) ? v : lo)
export const mix = (a: number, b: number, w: number) => a + w * (b - a)
export const smooth = (v: number) => {
  const t = clamp(v)
  return t * t * (3 - 2 * t)
}
export const wrap = (h: number) => ((h % 360) + 360) % 360
export const delta = (a: number, b: number) => wrap(b - a + 180) - 180
export const y709 = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b
export const srgbToLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
export const linearToSrgb = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)
export const recToLinear = (v: number) => (v < 0.081 ? v / 4.5 : ((v + 0.099) / 1.099) ** (1 / 0.45))
export const linearToRec = (v: number) => (v < 0.018 ? 4.5 * v : 1.099 * v ** 0.45 - 0.099)
export const recToSrgb = (v: number) => linearToSrgb(recToLinear(v))
export const srgbToRec = (v: number) => linearToRec(srgbToLinear(v))
export const toCode = (v: number, limited = false) => (limited ? 16 + 219 * clamp(v) : 255 * clamp(v))
export const fromCode = (v: number, limited = false) => clamp(limited ? (v - 16) / 219 : v / 255)
export const hex = (v: RGB) =>
  '#' +
  v
    .map((n) =>
      Math.round(clamp(n, 0, 255))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')
export const color = (v: string) => [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16) / 255) as RGB
export function yuv([r, g, b]: RGB, limited = false): RGB {
  const y = y709(r, g, b),
    k = limited ? 224 : 255
  return [toCode(y, limited), 128 + ((b - y) / 1.8556) * k, 128 + ((r - y) / 1.5748) * k]
}
export function fromYuv([a, u, v]: RGB, limited = false): RGB {
  const y = fromCode(a, limited),
    k = limited ? 224 : 255
  const r = y + ((v - 128) / k) * 1.5748,
    b = y + ((u - 128) / k) * 1.8556
  return [clamp(r), clamp((y - 0.2126 * r - 0.0722 * b) / 0.7152), clamp(b)]
}
export function hsl(r: number, g: number, b: number, hsv = false): RGB {
  const hi = Math.max(r, g, b),
    lo = Math.min(r, g, b),
    diff = hi - lo,
    l = (hi + lo) / 2
  if (diff < 1e-8) return [0, 0, l]
  const h = 60 * (hi === r ? (g - b) / diff : hi === g ? 2 + (b - r) / diff : 4 + (r - g) / diff)
  return [wrap(h), hsv ? diff / hi : diff / Math.max(1e-8, 1 - Math.abs(2 * l - 1)), hsv ? hi : l]
}
export function fromHsl(h: number, s: number, l: number): RGB {
  const a = s * Math.min(l, 1 - l)
  function f(n: number) {
    const k = (n + wrap(h) / 30) % 12
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  return [f(0), f(8), f(4)]
}
export function describe(raw: Record<string, unknown>, video: boolean): Info {
  const str = (k: string, f: string) =>
    !raw[k] || raw[k] === 'unknown' || raw[k] === 'unspecified' ? f : String(raw[k]).slice(0, 255)
  const format = str('pix_fmt', video ? 'yuv420p' : 'rgb24')
  const rgb = /rgb|bgr|gbr|^gray|pal8/.test(format)
  const depth =
    Number(raw.bits_per_raw_sample) ||
    Number(format.match(/(?:p|gray)(9|10|12|14|16)/)?.[1]) ||
    (/48|64/.test(format) ? 16 : 8)
  return {
    primaries: str('color_primaries', 'bt709'),
    transfer: str('color_transfer', video ? 'bt709' : 'iec61966-2-1'),
    matrix: str('color_space', rgb ? 'rgb' : 'bt709'),
    range: str('color_range', video && !rgb && !format.startsWith('yuvj') ? 'tv' : 'pc'),
    depth,
    format,
    icc: str('icc', 'unknown'),
    assumed: ['color_primaries', 'color_transfer', 'color_space', 'color_range'].some((k) => !str(k, ''))
  }
}
export const unsupported = (v: Info) =>
  /smpte2084|arib|log|bt2020|smpte43|pq|hlg|display.?p3/i.test(
    [v.transfer, v.primaries, v.matrix, v.icc].join(' ')
  )
