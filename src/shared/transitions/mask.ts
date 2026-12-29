import { clamp } from './range'
import type { Params } from './model'
import { radians } from '../camera/optics'
export function mask(id: number, o: Params, w: number, h: number, u: number) {
  const m = Math.min(w, h),
    theta = radians(o.angle + o.rotation * u),
    cos = Math.cos(theta),
    sin = Math.sin(theta)
  const corners = [
    [-o.x * w, -o.y * h],
    [w - o.x * w, -o.y * h],
    [-o.x * w, h - o.y * h],
    [(1 - o.x) * w, (1 - o.y) * h]
  ]
  const d = corners.map(([x, y]) => x * cos + y * sin)
  const lo = Math.min(...d),
    span = Math.max(...d) - lo,
    r = Math.max(...corners.map(([x, y]) => Math.hypot(x, y)))
  const far = Math.max(
    ...corners.map(([x, y]) => Math.max(Math.abs(x * cos + y * sin), Math.abs(y * cos - x * sin)))
  )
  const sum = Math.max(...corners.map(([x, y]) => Math.abs(x * cos + y * sin) + Math.abs(y * cos - x * sin)))
  return (i: number, j: number) => {
    const x = i - w * o.x,
      y = j - h * o.y,
      a = x * cos + y * sin,
      b = y * cos - x * sin
    let v = (a - lo) / span
    switch (id) {
      case 25:
        v = 1 - Math.hypot(a, b) / r
        break
      case 26:
        v = (Math.atan2(a, -b) / Math.PI / 2 + 1) % 1
        break
      case 27:
        v = Math.hypot(a, b) / r
        break
      case 28:
        v = Math.max(Math.abs(a), Math.abs(b)) / far
        break
      case 29:
        v = (Math.abs(a) + Math.abs(b)) / sum
        break
      case 30:
        v = Math.abs(a) / Math.max(-lo, lo + span)
        break
    }
    const t = clamp(v) ** o.size
    return (o.invert ? 1 - t : t) * m
  }
}
export const smooth = (v: number) => {
  const t = clamp(v)
  return t * t * (3 - 2 * t)
}
export function noise(x: number, y: number, seed: number) {
  let v = Math.imul(x, 1664525) ^ Math.imul(y, 2246822519) ^ seed
  v = Math.imul(v ^ (v >>> 16), 0x45d9f3b)
  v = Math.imul(v ^ (v >>> 16), 0x45d9f3b)
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296
}
