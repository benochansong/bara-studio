import { mix, smooth } from './space'
import type { Grade } from './model'
import type { Pixels } from './spatial'
// For a rectangular grade min(axis X weight, axis Y weight) is exactly the
// original smooth falloff of max(dx,dy). Keep partial pixels at both edges.
function axis(n: number, center: number, size: number, expansion: number, feather: number) {
  const v = new Float64Array(n)
  let first = n,
    last = -1
  for (let i = 0; i < n; i++) {
    const d = Math.abs((2 * ((i + 0.5) / n - center)) / Math.max(1e-8, size))
    v[i] = smooth((1 + expansion - d) / Math.max(0.0001, feather))
    if (v[i]) {
      first = Math.min(first, i)
      last = i
    }
  }
  return { v, first, last }
}
export function rectangularGrade(
  raw: Pixels,
  w: number,
  h: number,
  m: NonNullable<Grade['mask']>,
  adjust: (a: Pixels) => Pixels
) {
  const xs = axis(w, m.x, m.w, m.expansion ?? 0, m.feather),
    ys = axis(h, m.y, m.h, m.expansion ?? 0, m.feather)
  const row = 4 * (xs.last - xs.first + 1),
    rows = ys.last - ys.first + 1
  if (row <= 0 || rows <= 0) return raw.slice()
  const crop = new Uint8ClampedArray(row * rows)
  for (let i = 0; i < rows; i++) {
    const offset = ((ys.first + i) * w + xs.first) * 4
    crop.set(raw.subarray(offset, offset + row), row * i)
  }
  const result = adjust(crop)
  const out = raw.slice()
  for (let i = 0; i < rows; i++) {
    const offset = ((ys.first + i) * w + xs.first) * 4,
      at = i * row
    const y = ys.v[ys.first + i]
    for (let x = 0; x < row; x += 4) {
      const weight = Math.min(xs.v[xs.first + x / 4], y) * m.opacity
      for (let j = 0; j < 3; j++) {
        const pos = offset + x + j
        out[pos] = mix(raw[pos], result[at + x + j], weight)
      }
    }
  }
  return out
}
