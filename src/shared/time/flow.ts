import { qualities, type Mapping } from './model'
export type Pixels = Uint8Array | Uint8ClampedArray
type Options = Mapping['interpolation']
export type Request = {
  previous: Pixels
  next: Pixels
  targetTime: number
  t: number
  width: number
  height: number
  device: 'cpu' | 'gpu' | 'auto'
  options: Options
}
export type Result = { data: Pixels; method: string; confidence: number; fallback: number; reason?: string }
export interface FrameInterpolationProvider {
  getCapabilities(): string[]
  checkAvailability(): Promise<boolean>
  interpolateFrames(input: Request): Promise<Result>
  interpolateRange(input: AsyncIterable<Request>): AsyncIterable<Result>
  getProgress(): number
  cancel(): void
  release(): void
}
const clamp = (x: number, h = 1) => Math.max(0, Math.min(h, x))
function mix(o: Uint8ClampedArray, k: number, a: Pixels, i: number, b: Pixels, j: number, t: number) {
  const u = a[i + 3] * (1 - t),
    v = b[j + 3] * t,
    w = u + v
  o[k + 3] = w
  if (w) for (let c = 0; c < 3; c++) o[k + c] = (a[i + c] * u + b[j + c] * v) / w
}
export function blend(a: Pixels, b: Pixels, t: number) {
  const out = new Uint8ClampedArray(a.length)
  for (let i = 0; i < a.length; i += 4) mix(out, i, a, i, b, i, t)
  return out
}
function difference(a: Pixels, b: Pixels) {
  let sum = 0,
    n = 0
  for (let i = 0; i < a.length; i += 4 * Math.max(1, Math.floor(a.length / 32000))) {
    sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])
    n++
  }
  return sum / (3 * n * 255)
}
type Field = { step: number; x: number; y: number; v: Float32Array }
function vector(f: Field, x: number, y: number, k: number) {
  const u = clamp(x / f.step, f.x - 1),
    v = clamp(y / f.step, f.y - 1),
    i = Math.floor(u),
    j = Math.floor(v)
  const a = (j * f.x + i) * 3 + k,
    b = i + 1 < f.x ? a + 3 : a,
    h = j + 1 < f.y ? f.x * 3 : 0
  return (
    (f.v[a] * (1 - u + i) + f.v[b] * (u - i)) * (1 - v + j) +
    (f.v[a + h] * (1 - u + i) + f.v[b + h] * (u - i)) * (v - j)
  )
}
// A sparse bidirectional block search initializes the iterative Lucas-Kanade field.
// Dense mode refines displacement from spatial and temporal derivatives on an overlapping grid.
function estimate(a: Pixels, b: Pixels, w: number, h: number, q: number, dense: boolean): Field {
  const scale = Math.max(1, Math.ceil(w / [384, 640, 960, 1440][q])),
    step = scale * (dense ? [6, 4, 3, 2][q] : [16, 12, 10, 8][q])
  const nx = Math.ceil(w / step),
    ny = Math.ceil(h / step),
    v = new Float32Array(nx * ny * 3)
  const f = { step, x: nx, y: ny, v }
  const pix = (p: Pixels, x: number, y: number) => {
    const i = (clamp(Math.round(y), h - 1) * w + clamp(Math.round(x), w - 1)) * 4
    return (p[i] + 2 * p[i + 1] + p[i + 2]) * 0.25
  }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = i * step,
        y = j * step,
        k = (j * nx + i) * 3
      let dx = 0,
        dy = 0,
        cost = Infinity
      const stride = dense ? 2 * scale : Math.ceil(step / 4)
      function test(u: number, t: number) {
        let d = (Math.abs(u) + Math.abs(t)) * 0.1
        for (let iy = -2; iy <= 2; iy++)
          for (let ix = -2; ix <= 2; ix++) {
            const px = x + ix * stride,
              py = y + iy * stride
            d += Math.abs(pix(a, px, py) - pix(b, px + u, py + t))
            if (d >= cost) return
          }
        if (d < cost) {
          cost = d
          dx = u
          dy = t
        }
      }
      test(0, 0)
      if (cost > 0) {
        if (i) test(v[k - 3], v[k - 2])
        if (j) test(v[k - 3 * nx], v[k - 3 * nx + 1])
        for (let d = (4 << q) * scale; d >= scale; d /= 2) {
          const ox = dx,
            oy = dy
          for (let r = -1; r <= 1; r++) for (let s = -1; s <= 1; s++) if (s || r) test(ox + s * d, oy + r * d)
        }
      }
      if (dense && cost > 1)
        for (let iter = 0; iter <= q + 1; iter++) {
          let xx = 8,
            xy = 0,
            yy = 8,
            xt = 0,
            yt = 0
          for (let r = -2; r <= 2; r++)
            for (let s = -2; s <= 2; s++) {
              const px = x + s * scale,
                py = y + r * scale,
                u = px + dx,
                t = py + dy
              const gx = (pix(b, u + scale, t) - pix(b, u - scale, t)) / (2 * scale),
                gy = (pix(b, u, t + scale) - pix(b, u, t - scale)) / (2 * scale)
              const dt = pix(a, px, py) - pix(b, u, t)
              xx += gx * gx
              xy += gx * gy
              yy += gy * gy
              xt += gx * dt
              yt += gy * dt
            }
          const det = xx * yy - xy * xy,
            du = (yy * xt - xy * yt) / det,
            dv = (xx * yt - xy * xt) / det
          if (Math.hypot(du, dv) < 0.1 || Math.hypot(du, dv) > 3 * scale) break
          dx += du
          dy += dv
        }
      v[k] = dx
      v[k + 1] = dy
      v[k + 2] = clamp(1 - cost / (25 * 55))
    }
  return f
}
export class Interpolator {
  private last?: { a: Pixels; b: Pixels; mode: string; f: Field; r: Field }
  release() {
    this.last = undefined
  }
  process(a: Pixels, b: Pixels, w: number, h: number, t: number, gap: number, o: Options): Result {
    const plain = (data: Pixels, method: string, reason?: string) => ({
      data,
      method,
      confidence: reason ? 0 : 1,
      fallback: reason ? 1 : 0,
      reason
    })
    const near = t >= 0.5 ? b : a
    if (o.method === 'nearest') return plain(near, 'nearest')
    if (o.method === 'sample' || t < 1e-6 || !o.strength || a === b) return plain(a, 'sample')
    if (gap > o.interval || (o.cut && difference(a, b) > 0.29))
      return plain(near, 'nearest', gap > o.interval ? 'gap' : 'cut')
    t *= o.strength
    if (o.method === 'blend') return plain(blend(a, b, t), 'blend')
    const mode = o.method + o.quality,
      dense = o.method === 'flow',
      q = qualities.indexOf(o.quality)
    if (!this.last || this.last.a !== a || this.last.b !== b || this.last.mode !== mode)
      this.last = { a, b, mode, f: estimate(a, b, w, h, q, dense), r: estimate(b, a, w, h, q, dense) }
    const { f, r } = this.last,
      out = new Uint8ClampedArray(a.length)
    let confidence = 0,
      fallback = 0
    for (let y = 0, k = 0; y < h; y++)
      for (let x = 0; x < w; x++, k += 4) {
        const dx = vector(f, x, y, 0),
          dy = vector(f, x, y, 1)
        const u = vector(r, x + dx, y + dy, 0),
          v = vector(r, x + dx, y + dy, 1)
        const ax = Math.round(x - t * dx),
          ay = Math.round(y - t * dy),
          bx = Math.round(x - (1 - t) * u),
          by = Math.round(y - (1 - t) * v)
        const occ = Math.hypot(dx + u, dy + v)
        const trust = Math.min(vector(f, x, y, 2), vector(r, x + dx, y + dy, 2)) / (1 + occ * 0.35)
        if (
          trust < 0.48 ||
          ax < 0 ||
          ax >= w ||
          ay < 0 ||
          ay >= h ||
          bx < 0 ||
          bx >= w ||
          by < 0 ||
          by >= h ||
          a[k + 3] < 250 ||
          b[k + 3] < 250
        ) {
          fallback++
          mix(out, k, a, k, b, k, o.fallback === 'sample' ? 0 : t)
        } else {
          confidence += trust
          mix(out, k, a, (ay * w + ax) * 4, b, (by * w + bx) * 4, t)
        }
      }
    return {
      data: out,
      confidence: confidence / w / h,
      fallback: fallback / w / h,
      method: o.method,
      reason: fallback ? 'occlusion/confidence' : undefined
    }
  }
}
