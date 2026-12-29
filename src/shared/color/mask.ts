import type { Grade } from './model'
import type { Pixels } from './spatial'
export type Region = NonNullable<Grade['mask']>
export const knots: NonNullable<Region['knots']> = [
  { x: 0.5, y: 0.03, tx: 0.25, ty: 0 },
  { x: 0.97, y: 0.5, tx: 0, ty: 0.31 },
  { x: 0.5, y: 0.97, tx: -0.22, ty: 0 },
  { x: 0.03, y: 0.5, tx: 0, ty: -0.15 }
]
// Flatten only once per frame, then fill even-odd intersections at pixel centers.
export function raster(v: Region, w: number, h: number) {
  const scale = 1 + (v.expansion ?? 0)
  const a = v.knots ?? knots
  const rows = Array.from({ length: h }, () => [] as number[])
  for (let i = 0; i < a.length; i++) {
    const p = a[i],
      q = a[(i + 1) % a.length]
    const steps = Math.min(256, Math.max(16, Math.ceil(Math.max(w, h) / 24)))
    let x = 0,
      y = 0
    for (let j = 0; j <= steps; j++) {
      const u = j / steps,
        t = 1 - u
      function curve(k: 'x' | 'y', d: 'tx' | 'ty') {
        return (
          t * t * t * p[k] + 3 * t * t * u * (p[k] + p[d]) + 3 * t * u * u * (q[k] - q[d]) + u * u * u * q[k]
        )
      }
      const xx = (v.x + (curve('x', 'tx') - 0.5) * scale * v.w) * w,
        yy = (v.y + (curve('y', 'ty') - 0.5) * scale * v.h) * h
      if (j && yy !== y) {
        const first = Math.max(0, Math.ceil(Math.min(y, yy) - 0.5)),
          end = Math.min(h, Math.ceil(Math.max(y, yy) - 0.5))
        for (let k = first; k < end; k++) rows[k].push(x + (xx - x) * ((k + 0.5 - y) / (yy - y)))
      }
      x = xx
      y = yy
    }
  }
  const img = new Float32Array(w * h)
  rows.forEach((row, y) => {
    row.sort((a, b) => a - b)
    for (let i = 0; i + 1 < row.length; i += 2) {
      const left = Math.max(0, Math.ceil(row[i] - 0.5)),
        right = Math.min(w, Math.ceil(row[i + 1] - 0.5))
      if (left < right) img.fill(1, y * w + left, y * w + right)
    }
  })
  return img
}
export function mosaic(data: Pixels, w: number, h: number, size: number) {
  const out = data.slice()
  for (let top = 0; top < h; top += size)
    for (let left = 0; left < w; left += size) {
      const bottom = Math.min(top + size, h),
        right = Math.min(left + size, w)
      let r = 0,
        g = 0,
        b = 0,
        s = 0
      for (let y = top; y < bottom; y++)
        for (let x = left; x < right; x++) {
          const i = (y * w + x) * 4,
            a = data[i + 3]
          r += data[i] * a
          g += data[i + 1] * a
          b += data[i + 2] * a
          s += a
        }
      if (s)
        for (let y = top; y < bottom; y++)
          for (let x = left; x < right; x++) {
            const i = (y * w + x) * 4
            out[i] = r / s
            out[i + 1] = g / s
            out[i + 2] = b / s
          }
    }
  return out
}
export function protection(v: Region) {
  return v.operation === 'cover' || v.operation === 'mosaic' || v.operation === 'blur'
}
export function maskValid(g: Grade) {
  const v = g.mask
  if (!v) return true
  if (v.kind === 'bezier' && !v.knots) return false
  if (!protection(v)) return true
  if (!v.reviewed || !g.enabled || !g.intensity || !v.opacity || v.expansion === -1) return false
  if (!['luma', 'alpha'].includes(v.kind) && (!v.w || !v.h)) return false
  if (v.kind === 'tracking' && (!v.positions?.length || v.positions.some((p) => !p.w || !p.h))) return false
  return (
    v.operation !== 'cover' ||
    (v.opacity === 1 && v.feather === 0 && !v.invert && ['rectangle', 'tracking'].includes(v.kind))
  )
}
