import { cameraFrame } from '../camera/optics'
import type { Camera } from '../camera/model'
import { clamp, type Depth } from './schema'
import type { ProxyFrame } from './vision'
const W = 64,
  H = 36
export function mapPixels(p: ProxyFrame) {
  let hex = ''
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = 4 * (Math.floor(((y + 0.5) * p.height) / H) * p.width + Math.floor(((x + 0.5) * p.width) / W))
      hex += Math.round((p.data[i] + p.data[i + 1] + p.data[i + 2]) / 3)
        .toString(16)
        .padStart(2, '0')
    }
  return hex
}
const cache = new WeakMap<Depth, Float32Array>()
export function grid(d: Depth) {
  const old = cache.get(d)
  if (old) return old
  let a = new Float32Array(W * H)
  for (let i = 0; i < a.length; i++) {
    const u = ((i % W) + 0.5) / W,
      v = (Math.floor(i / W) + 0.5) / H
    let z = d.kind === 'Map' ? parseInt(d.data!.slice(i * 2, i * 2 + 2), 16) / 255 : 0
    for (const { box: b, value } of d.zones)
      if (u >= b.x && v >= b.y && u <= b.x + b.w && v <= b.y + b.h) z = value
    z = clamp((z - d.far) / (d.near - d.far))
    a[i] = d.invert ? 1 - z : z
  }
  for (let step = 0; step < d.blur; step++) {
    const b = a.slice()
    for (let i = 0; i < a.length; i++) {
      const x = i % W
      b[i] =
        (a[i] * 4 +
          a[x ? i - 1 : i] +
          a[x < W - 1 ? i + 1 : i] +
          a[i >= W ? i - W : i] +
          a[i < a.length - W ? i + W : i]) /
        8
    }
    a = b
  }
  cache.set(d, a)
  return a
}
export function grayMap(d: Depth) {
  return Array.from(grid(d), (n) =>
    Math.round(n * 255)
      .toString(16)
      .padStart(2, '0')
  ).join('')
}
// Bounded backward projection. Constrain the gradient to keep UV cells ordered even along hard masks.
export function displace(src: ProxyFrame, out: Uint8ClampedArray, d: Depth, t: number) {
  const { width: w, height: h, data } = src,
    a = grid(d),
    dx = new Float32Array(a.length),
    dy = dx.slice()
  const amount = Math.sin((clamp(t) - 0.5) * Math.PI) * d.strength * d.limit
  for (let i = 0; i < a.length; i++) {
    const u = (i % W) / (W - 1),
      v = Math.floor(i / W) / (H - 1),
      z = a[i] * 2,
      j = z >= 1 ? 1 : 0
    const gain = (d.speeds[j] + (d.speeds[j + 1] - d.speeds[j]) * (z - j)) * amount
    dx[i] = ((d.x - 0.5) * 0.09 + (d.z - 0.5) * 0.12 * (u - 0.5)) * gain * w
    dy[i] = ((d.y - 0.5) * 0.09 + (d.z - 0.5) * 0.12 * (v - 0.5)) * gain * h
  }
  let stretch = 1
  for (let i = 0; i < a.length; i++)
    for (const j of [i % W ? i - 1 : i, i >= W ? i - W : i]) {
      stretch = Math.max(stretch, Math.hypot(((dx[i] - dx[j]) * W) / w, ((dy[i] - dy[j]) * H) / h) / 0.56)
    }
  for (let y = 0; y < h; y++) {
    const gy = (y * (H - 1)) / h,
      row = Math.floor(gy),
      v = gy - row
    for (let x = 0; x < w; x++) {
      const gx = (x * (W - 1)) / w,
        col = Math.floor(gx),
        u = gx - col,
        i = row * W + col
      const f = (1 - v) * (1 - u),
        g = (1 - v) * u,
        j = v * (1 - u),
        k = v * u
      const sx = clamp(
        x + (f * dx[i] + g * dx[i + 1] + j * dx[i + W] + k * dx[i + W + 1]) / stretch,
        0,
        w - 1
      )
      const sy = clamp(
        y + (f * dy[i] + g * dy[i + 1] + j * dy[i + W] + k * dy[i + W + 1]) / stretch,
        0,
        h - 1
      )
      const ix = sx | 0,
        iy = sy | 0,
        tx = sx - ix,
        ty = sy - iy,
        p = 4 * (iy * w + ix),
        r = p + (ix < w - 1 ? 4 : 0),
        b = iy < h - 1 ? w * 4 : 0
      for (let c = 0; c < 4; c++)
        out[4 * (y * w + x) + c] =
          (1 - ty) * ((1 - tx) * data[p + c] + tx * data[r + c]) +
          ty * ((1 - tx) * data[p + b + c] + tx * data[r + b + c])
    }
  }
  return stretch
}
export class DepthSurface {
  private surface?: HTMLCanvasElement
  private output?: ImageData
  constructor(private make: (w: number, h: number) => HTMLCanvasElement) {}
  image(src: CanvasImageSource, w: number, h: number, c: Camera | undefined, n: number) {
    if (!c?.enabled || !c.direction?.depth) return src
    if (!this.surface || this.surface.width !== w || this.surface.height !== h) {
      this.surface = this.make(w, h)
      this.output = this.surface.getContext('2d')!.createImageData(w, h)
    }
    const ctx = this.surface.getContext('2d')!
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(src, 0, 0, w, h)
    displace(
      ctx.getImageData(0, 0, w, h),
      this.output!.data,
      c.direction.depth,
      cameraFrame(c, n) / Math.max(1, c.duration - 1)
    )
    ctx.putImageData(this.output!, 0, 0)
    return this.surface
  }
}
export function background(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  w: number,
  h: number,
  sw: number,
  sh: number,
  c?: Camera
) {
  if (!c?.enabled || c.direction?.settings.reframe !== 'Blur') return
  const scale = 1.2 * Math.max(w / sw, h / sh)
  ctx.save()
  ctx.filter = 'blur(' + Math.max(2, Math.round(h * 0.02)) + 'px) brightness(68%)'
  ctx.drawImage(img, (w - sw * scale) / 2, (h - sh * scale) / 2, sw * scale, sh * scale)
  ctx.restore()
}
