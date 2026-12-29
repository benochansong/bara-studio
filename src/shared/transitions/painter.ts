import { radians } from '../camera/optics'
import { raster } from './raster'
import { progress, clamp, type Side } from './timing'
import type { Transition } from './model'
type Ctx = CanvasRenderingContext2D
type Surface = HTMLCanvasElement
const ctx = (s: Surface) => s.getContext('2d')!
export type Make = (w: number, h: number) => Surface
const draw = (
  d: Ctx,
  s: Surface,
  weight: number,
  scale = 1,
  rotation = 0,
  x = 0.5,
  y = 0.5,
  dx = 0,
  dy = 0
) => {
  if (weight <= 0) return
  d.save()
  d.globalCompositeOperation = 'lighter'
  d.globalAlpha = clamp(weight)
  d.translate(x * s.width + dx, y * s.height + dy)
  d.rotate(rotation)
  d.scale(scale, scale)
  d.drawImage(s, -s.width * x, -s.height * y)
  d.restore()
}
export function blend(d: Ctx, a: Surface, b: Surface, u: number) {
  draw(d, a, 1 - u)
  draw(d, b, u)
}
function mix(d: Ctx, a: Surface, b: Surface, t: Transition, u: number) {
  const i = t.presetId,
    o = t.parameters,
    k = o.intensity
  if (i === 1) return blend(d, a, b, u)
  if (i === 5)
    return blend(d, a, b, clamp(u + k * (Math.sin(Math.PI * 2 * u) * -0.1 + 0.05 * Math.sin(Math.PI * u))))
  if (i === 6) {
    const extra = k * Math.sin(Math.PI * u) * 0.27
    draw(d, a, 1 - u + extra)
    draw(d, b, u + extra)
    return
  }
  if (i === 8) return blend(d, a, b, u + k * (u * u * (3 - 2 * u) - u))
  if (i === 9 || i === 10) {
    if (!t.incomingClipId || !t.outgoingClipId) {
      draw(d, i === 9 ? b : a, 1 - k * (i === 9 ? 1 - u : u))
      return
    }
    blend(d, a, b, i === 9 ? Math.sqrt(u) : u * u)
    return
  }
  const dark = 1 - Math.abs(u * 2 - 1)
  d.save()
  d.fillStyle = i === 2 ? '#000000' : i === 3 ? '#ffffff' : o.color
  d.globalAlpha = k * dark
  d.fillRect(0, 0, a.width, a.height)
  d.restore()
  draw(d, a, (1 - u) * (1 - k) + k * Math.max(0, 1 - 2 * u))
  draw(d, b, u * (1 - k) + k * Math.max(0, 2 * u - 1))
}
const scratch = new WeakMap<Ctx, Surface>()
function translate(d: Ctx, a: Surface, b: Surface, t: Transition, u: number, preview: boolean, make?: Make) {
  const i = t.presetId,
    o = t.parameters,
    angle = radians(o.angle),
    w = a.width,
    h = a.height,
    c = Math.cos(angle),
    s = Math.sin(angle),
    r = Math.max(Math.abs(c), Math.abs(s))
  const dx = Math.round((w * c) / r),
    dy = Math.round((h * s) / r),
    push = i >= 15 && i !== 19
  const move = i === 20 ? u * u * (3 - 2 * u) : u,
    weight = o.intensity * o.distance
  const n = (o.blur || o.feather > 0.02) && make ? (preview ? Math.min(4, o.samples) : o.samples) : 1
  const zoom = 1 + o.overscan * Math.sin(Math.PI * u)
  let sample = scratch.get(d)
  if (make && (!sample || sample.width !== w || sample.height !== h)) {
    sample = make(w, h)
    scratch.set(d, sample)
  }
  const dest = sample ? ctx(sample) : d
  for (let j = 0; j < n; j++) {
    const q = clamp(move + ((j + 0.5) / n - 0.5) * (o.blur * 0.3 + o.feather) * Math.sin(Math.PI * u))
    const x = Math.round(dx * q),
      y = Math.round(dy * q)
    dest.clearRect(0, 0, w, h)
    if (!push || (dx && dy)) dest.drawImage(a, 0, 0)
    const at = (src: Surface, ox: number, oy: number) =>
      dest.drawImage(src, ox - ((zoom - 1) * w) / 2, oy - ((zoom - 1) * h) / 2, w * zoom, h * zoom)
    if (push) at(a, x, y)
    at(b, x - dx, y - dy)
    if (sample) draw(d, sample, weight / n)
  }
  if (sample) {
    draw(d, a, (1 - weight) * (1 - u))
    draw(d, b, (1 - weight) * u)
  }
}
function optical(d: Ctx, a: Surface, b: Surface, t: Transition, u: number, preview: boolean) {
  const o = t.parameters,
    i = t.presetId,
    k = Math.sin(Math.PI * u) * o.intensity
  const base = o.zoom * o.intensity,
    mid = Math.sin(Math.PI * u),
    x = clamp(o.x, 0.03, 0.97),
    y = clamp(o.y, 0.03, 0.97)
  const dir = radians(o.angle),
    rotation = radians(o.rotation) * k
  const blur = o.blur * k,
    w = a.width,
    h = a.height
  const count = blur ? (preview && o.quality === 'draft' ? Math.min(o.samples, 4) : o.samples) : 1
  let za = 1,
    zb = 1,
    angle = rotation,
    cross = u,
    off = 0
  if (i <= 38) {
    const pair = [
      [u, 0],
      [0, 1 - u],
      [u, 1 - u],
      [u * u * 1.8, (1 - u) * 0.23],
      [u * 0.23, (1 - u) ** 2 * 1.8],
      [u ** 3 * 3.5, (1 - u) ** 3 * 1.6],
      [mid ** 8, mid ** 8],
      [u * 1.45, 1 - u]
    ][i - 31]
    za = 1 + base * pair[0] + (o.startScale - 1) * mid
    zb = 1 + base * pair[1] + (o.endScale - 1) * mid
    if (i === 37 || i === 36) cross = clamp(u * 3 - 1)
  } else if (i === 49) {
    off = k * o.distortion * 0.6
    za = zb = 1 + off * 2
    cross = clamp(3 * u - 1)
  } else if (i === 50 || i === 53 || i === 51) {
    angle = i === 50 ? rotation * (1 - 2 * u) : rotation
    za = zb = 1 + Math.abs(angle) * 2 + k * o.distortion * (i === 50 ? 0.9 : 0.3)
    if (i === 51) cross = u * u * (3 - 2 * u)
  }
  for (let j = 0; j < count; j++) {
    const z = (j + 0.5) / count - 0.5,
      th = j * 2.399963
    let dx = 0,
      dy = 0,
      dz = 0,
      roll = 0
    const amount = (blur * o.radius * Math.min(w, h)) / 540
    if (i === 39 || i === 43) {
      const mag = amount * Math.sqrt(-Math.log((j + 0.5) / count)) * 0.55
      dx = Math.cos(th + dir) * mag
      dy = Math.sin(th + dir) * mag
      if (i === 43) dz = Math.abs(z) * blur * 0.25
    } else if (i === 41) roll = z * amount * 0.004
    else if (i >= 39) {
      dx = Math.cos(dir) * z * amount * (i === 42 ? 2 : 1)
      dy = Math.sin(dir) * z * amount * (i === 42 ? 2 : 1)
      if (i === 42) dz = blur * Math.abs(z) * 0.18
    } else dz = blur * Math.abs(z) * 0.65
    const pad =
      (Math.abs(dx) / w + Math.abs(dy) / h + Math.abs(roll + angle)) /
      Math.max(0.025, Math.min(x, y, 1 - x, 1 - y))
    dx += off * w * Math.cos(dir)
    dy += off * h * Math.sin(dir)
    draw(d, a, (1 - cross) / count, Math.max(1, za + dz + pad), angle + roll, x, y, dx, dy)
    draw(d, b, cross / count, Math.max(1, zb + dz + pad), (i === 50 ? -angle : angle) + roll, x, y, dx, dy)
  }
  if (i === 51) {
    const h0 = k * h * 0.13
    d.fillStyle = '#080a0f'
    d.fillRect(0, 0, w, h0)
    d.fillRect(0, h - h0, w, h0)
  }
}
export function paint(
  d: Ctx,
  a: Surface,
  b: Surface,
  t: Transition,
  u: number,
  preview = false,
  make?: Make
) {
  const i = t.presetId
  if (u <= 0 || u >= 1) {
    if (i === 9 || i === 10) return mix(d, a, b, t, clamp(u))
    d.drawImage(u <= 0 ? a : b, 0, 0)
    return
  }
  if (t.parameters.reverse && i < 54 && i !== 52 && t.incomingClipId && t.outgoingClipId)
    [a, b, u] = [b, a, 1 - u]
  if (i <= 10 && i !== 7) return mix(d, a, b, t, u)
  if (i >= 11 && i <= 20) return translate(d, a, b, t, u, preview, make)
  if ((i >= 31 && i <= 43) || (i >= 49 && i <= 53 && i !== 52)) return optical(d, a, b, t, u, preview)
  raster(d, a, b, t, u)
}
// The same three bounded scratch surfaces are reused for all active cuts and tracks.
export class Compositor {
  private a?: Surface
  private b?: Surface
  private result?: Surface
  private current?: Transition
  constructor(
    private make: Make,
    private preview = false
  ) {}
  route(target: Ctx, side: Side | undefined, n: number) {
    if (this.current && this.current !== side?.transition) this.flush(target, n)
    if (!side) return target
    const w = target.canvas.width,
      h = target.canvas.height
    if (!this.a || this.a.width !== w || this.a.height !== h) {
      this.a = this.make(w, h)
      this.b = this.make(w, h)
      this.result = this.make(w, h)
    }
    if (!this.current) {
      this.current = side.transition
      for (const s of [this.a, this.b!, this.result!]) ctx(s).clearRect(0, 0, w, h)
    }
    return ctx(side.incoming ? this.b! : this.a)
  }
  flush(target: Ctx, n: number) {
    const t = this.current
    if (!t) return
    this.current = undefined
    paint(ctx(this.result!), this.a!, this.b!, t, progress(t, n), this.preview, this.make)
    target.drawImage(this.result!, 0, 0)
  }
}
