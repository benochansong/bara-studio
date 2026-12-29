import { mosaic, raster } from './mask'
import { color, clamp, mix, y709, smooth, hsl } from './space'
import { weight } from './correction'
import type { Grade, HSL, MaskSource, RGB } from './model'
export type Pixels = Uint8ClampedArray
const box = (input: Float32Array, w: number, h: number, r: number) => {
  const a = new Float32Array(w * h),
    out = new Float32Array(w * h)
  function pass(s: Float32Array, d: Float32Array, len: number, count: number, step: number, stride: number) {
    for (let j = 0; j < count; j++) {
      const start = j * stride
      let sum = 0
      for (let i = 0; i < Math.min(len, r); i++) sum += s[start + i * step]
      for (let i = 0; i < len; i++) {
        if (i + r < len) sum += s[start + (i + r) * step]
        if (i > r) sum -= s[start + (i - r - 1) * step]
        d[start + i * step] = sum / (Math.min(len - 1, i + r) - Math.max(0, i - r) + 1)
      }
    }
  }
  pass(input, a, w, h, 1, w)
  pass(a, out, h, w, w, 1)
  return out
}
function blur(raw: Pixels, w: number, h: number, r: number) {
  const buf = new Float32Array(w * h),
    out = raw.slice()
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < w * h; i++) buf[i] = raw[4 * i + k]
    const v = box(buf, w, h, Math.max(1, Math.round(r)))
    for (let i = 0; i < w * h; i++) out[4 * i + k] = v[i]
  }
  return out
}
export function keyMasks(g: Grade, raw: Pixels, w: number, h: number) {
  const masks = new Map<HSL, Float32Array>()
  for (const v of Object.values(g.hsl)) {
    if (!v.denoise && !v.blur) continue
    const m = new Float32Array(w * h)
    for (let i = 0; i < m.length; i++)
      m[i] = weight(...hsl(raw[i * 4] / 255, raw[i * 4 + 1] / 255, raw[i * 4 + 2] / 255), v)
    if (v.denoise) {
      const avg = box(m, w, h, Math.max(1, Math.round(v.denoise * 3)))
      for (let i = 0; i < m.length; i++) m[i] = mix(m[i], smooth((avg[i] - 0.2) / 0.6), v.denoise)
    }
    masks.set(v, v.blur ? box(m, w, h, Math.max(1, Math.round((Math.min(w, h) / 1080) * 12 * v.blur))) : m)
  }
  return masks
}
function noise(x: number, y: number, n: number, seed: number) {
  let a = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(n + seed, 83492791)
  a = Math.imul(a ^ (a >>> 16), 0x7feb352d)
  a = Math.imul(a ^ (a >>> 15), 0x846ca68b)
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296 - 0.5
}
const luma = (v: Pixels, i: number) => y709(v[i], v[i + 1], v[i + 2])
export function finish(
  raw: Pixels,
  out: Pixels,
  w: number,
  h: number,
  g: Grade,
  n: number,
  history: Pixels[] = [],
  source?: MaskSource,
  draft = false
) {
  const scale = Math.min(w, h) / 1080
  const intensity = g.intensity * 0.01
  for (const [key, v] of Object.entries(g.detail)) {
    if (!v.enabled || !v.amount) continue
    const amount = v.amount * 0.01 * intensity
    if (key === 'temporal') {
      const refs = history
        .slice(-(draft || v.quality === 'draft' ? 1 : v.frames))
        .reverse()
        .filter((a) => a.length === out.length)
      if (!refs.length) continue
      for (let i = 0; i < out.length; i += 4) {
        const sum: RGB = [0, 0, 0]
        let count = 0
        for (const frame of refs) {
          if (
            Math.max(
              Math.abs(frame[i] - out[i]),
              Math.abs(frame[i + 1] - out[i + 1]),
              Math.abs(frame[i + 2] - out[i + 2])
            ) >
            v.motion * 255
          )
            break
          for (let k = 0; k < 3; k++) sum[k] += frame[i + k]
          count++
        }
        if (count)
          for (let k = 0; k < 3; k++)
            out[i + k] = mix(out[i + k], sum[k] / count, (amount * count) / (count + 1))
      }
      continue
    }
    const radius = scale * v.radius * (key === 'clarity' ? 6 : key === 'texture' ? 0.6 : 1)
    let low = blur(out, w, h, radius)
    if (v.quality === 'fine' && !draft && radius > 1) low = blur(low, w, h, radius * 0.6)
    for (let i = 0; i < out.length; i += 4) {
      const d = luma(out, i) - luma(low, i),
        a = Math.abs(d)
      const guard = 1 - v.protection * smooth(a / 64),
        gain = amount * (0.5 + v.strength) * guard
      for (let k = 0; k < 3; k++) {
        const e = out[i + k] - low[i + k]
        const residual = clamp(e, -40, 40) * smooth((Math.abs(e) - 255 * v.threshold + 4) / 8)
        const change =
          key === 'lumaNoise'
            ? -d
            : key === 'chromaNoise'
              ? d - e
              : key === 'spatial' || key === 'soften'
                ? -e
                : key === 'bilateral'
                  ? -e * Math.exp(-a / (4 + 60 * v.threshold))
                  : key === 'clarity'
                    ? clamp(d, -24, 24)
                    : key === 'detail'
                      ? residual * 0.7
                      : key === 'texture'
                        ? residual * 0.45
                        : key === 'edges'
                          ? residual * smooth(a / 20) * 1.6
                          : key === 'sharpen'
                            ? residual * 1.1
                            : residual * 1.8
        out[i + k] += clamp(gain * change, -64, 64)
      }
    }
  }
  for (const [k, v] of Object.entries(g.creative)) {
    if (!v.enabled || !v.amount) continue
    const m = intensity * v.amount * 0.01 * v.blend
    if (k === 'grain' || k === 'vignette') {
      const s = Math.max(0.1, scale * (0.5 + v.radius * 2))
      for (let y = 0, i = 0; y < h; y++)
        for (let x = 0; x < w; x++, i += 4) {
          if (k === 'grain') {
            const d = noise((x / s) | 0, (y / s) | 0, Math.floor(n), v.seed) * m * 92
            out[i] += d
            out[i + 1] += d
            out[i + 2] += d
          } else {
            const r = ((2 * x) / w - 1) ** 2 + ((2 * y) / h - 1) ** 2
            const f = 1 - m * smooth((r - v.radius * 0.9) / Math.max(0.08, 1.8 - v.threshold))
            out[i] *= f
            out[i + 1] *= f
            out[i + 2] *= f
          }
        }
    } else if (k === 'aberration') {
      const ref = out.slice(),
        dist = Math.max(1, Math.round(12 * v.radius * scale))
      for (let y = 0, i = 0; y < h; y++)
        for (let x = 0; x < w; x++, i += 4) {
          out[i] = mix(out[i], ref[i - 4 * Math.min(dist, x)], m)
          out[i + 2] = mix(out[i + 2], ref[i + 2 + 4 * Math.min(dist, w - x - 1)], m)
        }
    } else if (k === 'bloom' || k === 'glow' || k === 'halation') {
      const map = new Float32Array(w * h),
        rgb = color(v.color)
      for (let i = 0; i < map.length; i++)
        map[i] = (Math.max(0, luma(out, i * 4) - v.threshold * 255) * out[i * 4 + 3]) / 255
      const low = box(map, w, h, Math.ceil(scale * (1 + v.radius * 50)))
      for (let i = 0; i < map.length; i++)
        for (let j = 0; j < 3; j++) {
          const u =
            k === 'bloom'
              ? low[i]
              : k === 'glow'
                ? low[i] * rgb[j] * 1.4
                : Math.max(0, low[i] - map[i]) * rgb[j] * 2
          out[i * 4 + j] += m * u
        }
    }
  }
  if (g.mask) {
    const v = g.mask
    const size = Math.max(2, Math.round((2 + 96 * (v.size ?? 0.25)) * scale))
    const layer =
      v.operation === 'mosaic'
        ? mosaic(out, w, h, size)
        : v.operation === 'blur'
          ? blur(out, w, h, size)
          : out
    let shape = v.kind === 'bezier' && v.knots ? raster(v, w, h) : undefined
    if (shape && v.feather)
      shape = box(shape, w, h, Math.max(1, Math.round(Math.min(w, h) * v.feather * 0.1)))
    const key = color(v.keyColor ?? '#00ff00')
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i += 4) {
        const u = (x + 0.5) / w,
          t = (y + 0.5) / h,
          dx = (2 * (u - v.x)) / Math.max(1e-8, v.w),
          dy = (2 * (t - v.y)) / Math.max(1e-8, v.h)
        const d = v.kind === 'ellipse' ? Math.hypot(dx, dy) : Math.max(Math.abs(dx), Math.abs(dy))
        const a =
          v.kind === 'luma'
            ? luma(raw, i) / 255
            : v.kind === 'alpha'
              ? raw[i + 3] / 255
              : v.kind === 'bezier' || v.kind === 'tracking'
                ? (shape?.[i / 4] ?? source?.sample(u, t, n) ?? 0)
                : smooth((1 + (v.expansion ?? 0) - d) / Math.max(0.0001, v.feather))
        const amount = clamp(v.invert ? 1 - a : a) * v.opacity
        if (v.operation === 'key') {
          const dr = raw[i] / 255 - key[0],
            dg = raw[i + 1] / 255 - key[1],
            db = raw[i + 2] / 255 - key[2]
          const alpha = smooth(
            (Math.sqrt((dr * dr + dg * dg + db * db) / 3) - (v.tolerance ?? 0.19)) /
              Math.max(0.001, v.softness ?? 0.1)
          )
          out[i + 3] = raw[i + 3] * mix(1, alpha, amount)
        } else if (v.operation === 'cutout') out[i + 3] = raw[i + 3] * amount
        for (let j = 0; j < 3; j++)
          out[i + j] = mix(raw[i + j], v.operation === 'cover' ? 0 : layer[i + j], amount)
      }
  }
  return out
}
