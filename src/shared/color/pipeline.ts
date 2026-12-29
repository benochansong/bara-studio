import { rectangularGrade } from './rectangle'
import { atSource } from '../time/tracking'
import { type Grade, type Packet, type Lut, type MaskSource } from './model'
import { at } from './curves'
import { resolved, activeGrade, correction, spatial } from './correction'
import { finish, keyMasks, type Pixels } from './spatial'
import { clamp, fromCode, recToSrgb, srgbToRec } from './space'
import type { Transform } from './lut'
// Keep the working space stable when exporting a sub-range with no local correction.
export function sequenceManaged(
  s: import('../project').Sequence,
  projectSettings?: import('../project').ProjectSettings
) {
  if ((s.settings?.colorSpace ?? projectSettings?.colorSpace) === 'rec709') return true
  return (
    !!s.adjustments?.some((a) => a.enabled && a.opacity && a.grades.some(activeGrade)) ||
    s.tracks.some(
      (t) =>
        t.kind === 'video' &&
        t.enabled !== false &&
        t.visible &&
        t.clips.some((c) => c.enabled && c.type !== 'text' && c.grades?.some(activeGrade))
    )
  )
}
export const managed = (p: Packet) =>
  p.grades?.some(activeGrade) ||
  p.adjustments?.some(
    (a) => a.enabled && a.grades.some(activeGrade) && (!a.tracks.length || a.tracks.includes(p.track))
  )
export function stack(p: Packet, local: number, n: number) {
  const grades = (p.grades ?? [])
    .filter(activeGrade)
    .map((g) => (p.clip && p.fps ? atSource(at(g, local), p.clip, p.fps, n) : at(g, local)))
  for (const a of p.adjustments ?? [])
    if (
      a.enabled &&
      a.opacity &&
      n >= a.start &&
      n < a.end &&
      (!a.tracks.length || a.tracks.includes(p.track))
    )
      for (const g of a.grades.filter(activeGrade)) {
        const v = at(g, n - a.start)
        grades.push({ ...v, intensity: (v.intensity * a.opacity) / 100 })
      }
  return grades
}
export const changing = (grades: Grade[]) =>
  grades.some(
    (g) =>
      g.animationChannels.length ||
      (g.creative.grain?.enabled && g.creative.grain.amount) ||
      (g.detail.temporal?.enabled && g.detail.temporal.amount)
  )
export interface Options {
  previous?: Pixels[]
  histories?: TemporalHistory
  mask?: MaskSource
  draft?: boolean
  input709?: boolean
  limited?: boolean
}
const rec = Uint8Array.from({ length: 256 }, (_, i) => Math.round(255 * srgbToRec(i / 255)))
export function output709(buf: Pixels) {
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = rec[buf[i]]
    buf[i + 1] = rec[buf[i + 1]]
    buf[i + 2] = rec[buf[i + 2]]
  }
}
export function conversion(g: Grade | undefined, options: Options) {
  const bt =
    g?.inputColorSpace === 'rec709' || ((g?.inputColorSpace ?? 'auto') === 'auto' && options.input709)
  const tv = g?.range === 'limited' || ((g?.range ?? 'auto') === 'auto' && options.limited)
  return Float64Array.from({ length: 256 }, (_, i) => (bt ? recToSrgb(fromCode(i, tv)) : fromCode(i, tv)))
}
export function mapPixels(raw: Pixels, f: Transform, decode: Float64Array, cached = true) {
  const out = new Uint8ClampedArray(raw.length)
  const len = cached ? 65536 : 0,
    keys = new Int32Array(len),
    values = new Uint8ClampedArray(len * 3)
  for (let i = 0; i < raw.length; i += 4) {
    const r = raw[i],
      g = raw[i + 1],
      b = raw[i + 2],
      code = 1 + (r << 16) + (g << 8) + b
    out[i + 3] = raw[i + 3]
    if (!raw[i + 3]) {
      if (!cached) f(0, 0, 0)
      out[i] = r
      out[i + 1] = g
      out[i + 2] = b
      continue
    }
    const idx = Math.imul(code, 0x9e3779b1) >>> 16,
      j = idx * 3
    if (cached && keys[idx] === code) {
      out[i] = values[j]
      out[i + 1] = values[j + 1]
      out[i + 2] = values[j + 2]
      continue
    }
    const v = f(decode[r], decode[g], decode[b])
    out[i] = clamp(v[0]) * 255
    out[i + 1] = clamp(v[1]) * 255
    out[i + 2] = clamp(v[2]) * 255
    if (cached) {
      keys[idx] = code
      values[j] = out[i]
      values[j + 1] = out[i + 1]
      values[j + 2] = out[i + 2]
    }
  }
  return out
}
// The input transfer function is channel-independent. Reuse the same rounding
// as the general RGB transform without building a color hash for every frame.
function transferOnly(data: Pixels, decode: Float64Array) {
  const lut = Uint8ClampedArray.from(decode, (x) => clamp(x) * 255)
  const out = new Uint8ClampedArray(data.length)
  for (let j = 0; j < data.length; j += 4) {
    const alpha = data[j + 3]
    out[j + 3] = alpha
    out[j] = alpha ? lut[data[j]] : data[j]
    out[j + 1] = alpha ? lut[data[j + 1]] : data[j + 1]
    out[j + 2] = alpha ? lut[data[j + 2]] : data[j + 2]
  }
  return out
}
export function processPixels(
  raw: Pixels,
  w: number,
  h: number,
  grades: Grade[],
  luts: Lut[],
  n: number,
  opt: Options = {}
): Pixels {
  if (raw.length !== w * h * 4) throw Error('dimensions')
  let data = raw
  const list = grades.filter(activeGrade)
  if (!list.length && opt.input709) return transferOnly(data, conversion(undefined, opt))
  opt.histories?.prepare(list)
  for (const [i, item] of list.entries()) {
    const g = resolved(item)
    if (g.inputColorSpace === 'log' || g.inputColorSpace === 'hdr') throw Error('unsupportedColor')
    let decode = conversion(i ? undefined : g, i ? {} : opt)
    if (g.mask && decode[128] !== 128 / 255) {
      data = transferOnly(data, decode)
      decode = conversion(undefined, {})
    }
    const masks = keyMasks(g, data, w, h)
    // Only pointwise grades may discard the area outside a mask. Never crop
    // a privacy operation, temporal history, spatial kernel, key or matte.
    if (
      !masks.size &&
      g.mask?.kind === 'rectangle' &&
      !g.mask.invert &&
      (!g.mask.operation || g.mask.operation === 'grade') &&
      !spatial({ ...g, mask: undefined })
    ) {
      const transform = correction(g, luts)
      data = rectangularGrade(data, w, h, g.mask, (a) => mapPixels(a, transform, decode))
      continue
    }
    let result: Pixels
    if (masks.size) {
      let pixel = 0
      const fn = correction(g, luts, masks, () => pixel)
      result = mapPixels(
        data,
        (r, x, b) => {
          const v = fn(r, x, b)
          pixel++
          return v
        },
        decode,
        false
      )
    } else result = mapPixels(data, correction(g, luts), decode)
    if (spatial(g)) {
      // Compare each stage in its own working space. Never blend YUV-derived source codes
      // into a corrected frame, especially after desaturation.
      const history = opt.histories?.sample(g, result, n) ?? opt.previous
      finish(data, result, w, h, g, n, history, opt.mask, opt.draft)
    }
    data = result
  }
  return data
}
export class TemporalHistory {
  private layers = new Map<string, Temporal>()
  prepare(list: Grade[]) {
    const ids = new Set(
      list
        .filter((g) => g.detail.temporal?.enabled && g.detail.temporal.amount && !g.muted.includes('detail'))
        .map((g) => g.id)
    )
    for (const key of this.layers.keys()) if (!ids.has(key)) this.layers.delete(key)
    for (const id of ids) if (!this.layers.has(id)) this.layers.set(id, new Temporal())
  }
  sample(g: Grade, data: Pixels, n: number) {
    return this.layers.get(g.id)?.previous(data, n, g.id, [g], (96 * 1024 * 1024) / this.layers.size)
  }
}
export class Temporal {
  private frames: Pixels[] = []
  private last = -Infinity
  private source = ''
  reset() {
    this.frames = []
    this.last = -Infinity
  }
  previous(raw: Pixels, n: number, id: string, grades: Grade[], budget = 96 * 1024 * 1024) {
    const count = grades.reduce(
      (a, g) => Math.max(a, g.detail.temporal?.enabled ? g.detail.temporal.frames : 0),
      0
    )
    if (!count || raw.length * 2 > budget) {
      this.reset()
      return []
    }
    if (this.source !== id || n < this.last || n - this.last > 3 || this.frames[0]?.length !== raw.length)
      this.reset()
    this.source = id
    if (n === this.last) return this.frames.slice(0, -1)
    const last = this.frames.at(-1)
    if (last) {
      let error = 0,
        k = 0
      for (let i = 0; i < raw.length; i += Math.max(4, 4 * Math.floor(raw.length / 8192))) {
        error +=
          Math.abs(raw[i] - last[i]) + Math.abs(raw[i + 1] - last[i + 1]) + Math.abs(raw[i + 2] - last[i + 2])
        k++
      }
      if (error > k * 120) this.reset()
    }
    this.frames.push(raw.slice())
    this.last = n
    while (
      this.frames.length > 1 &&
      (this.frames.length > count + 1 || this.frames.length * raw.length > budget)
    )
      this.frames.shift()
    return this.frames.slice(0, -1)
  }
}
