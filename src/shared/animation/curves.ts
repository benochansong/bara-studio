import type { Curve, Mark, Mode } from './model'
export const smooth = { x1: 0.42, y1: 0, x2: 0.58, y2: 1 }
export const timings = {
  linear: { x1: 1 / 3, y1: 1 / 3, x2: 2 / 3, y2: 2 / 3 },
  'ease-in': { x1: 0, y1: 0, x2: 0.58, y2: 1 },
  'ease-out': { x1: 0.42, y1: 0, x2: 1, y2: 1 },
  'ease-in-out': smooth,
  gentleStart: { x1: 0.32, y1: 0.05, x2: 0.75, y2: 0.75 },
  gentleStop: { x1: 0.25, y1: 0.25, x2: 0.68, y2: 0.95 },
  fastStart: { x1: 0.1, y1: 0.75, x2: 0.25, y2: 1 },
  fastEnd: { x1: 0.75, y1: 0, x2: 0.9, y2: 0.25 }
}
export const timing = (k: Mark) =>
  k.mode === 'cubic-bezier' ? (k.easing ?? smooth) : k.mode === 'hold' ? timings.linear : timings[k.mode]
export function cubic(a: number, b: number, c: number, d: number, t: number) {
  const s = 1 - t
  return s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * c + t * t * t * d
}
export function parameter(t: number, c: Curve) {
  if (t <= 0 || t >= 1) return t <= 0 ? 0 : 1
  let u = t,
    lo = 0,
    hi = 1
  for (let i = 0; i < 40; i++) {
    const dx = cubic(0, c.x1, c.x2, 1, u) - t
    if (Math.abs(dx) < 1e-12) break
    if (dx < 0) lo = u
    else hi = u
    const slope = 3 * ((1 - u) ** 2 * c.x1 + 2 * (1 - u) * u * (c.x2 - c.x1) + u * u * (1 - c.x2))
    const next = slope > 1e-8 ? u - dx / slope : NaN
    u = i < 8 && next > lo && next < hi ? next : (lo + hi) / 2
  }
  return u
}
export function solve(t: number, c: Curve) {
  return cubic(0, c.y1, c.y2, 1, parameter(t, c))
}
const memo = new WeakMap<Mark, { t: number; value: number }>()
export function progress(a: Mark, t: number) {
  if (t <= 0 || t >= 1) return t <= 0 ? 0 : 1
  if (a.mode === 'hold') return 0
  if (a.mode === 'linear') return t
  const prev = memo.get(a)
  if (prev?.t === t) return prev.value
  const value = solve(t, timing(a))
  memo.set(a, { t, value })
  return value
}
export function reversed(a: Mark): Pick<Mark, 'mode' | 'easing'> {
  const mode: Mode = a.mode === 'ease-in' ? 'ease-out' : a.mode === 'ease-out' ? 'ease-in' : a.mode
  const c = a.easing
  return { mode, easing: c ? { x1: 1 - c.x2, y1: 1 - c.y2, x2: 1 - c.x1, y2: 1 - c.y1 } : undefined }
}
