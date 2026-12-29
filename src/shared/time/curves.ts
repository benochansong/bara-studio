import { parameter, progress, timing } from '../animation/curves'
import type { Mark } from '../animation/model'
const poly = (a: number, b: number) => [0, 3 * a, 3 * b - 6 * a, 1 + 3 * (a - b)]
// Integral of y(u) dx(u), u is the parameter of the existing animation Bezier.
function integral(k: Mark, x: number) {
  if (k.mode === 'hold') return 0
  if (k.mode === 'linear') return x * x * 0.5
  const c = timing(k),
    u = parameter(x, c),
    X = poly(c.x1, c.x2),
    Y = poly(c.y1, c.y2)
  let a = 0
  for (let i = 1; i <= 3; i++) for (let j = 1; j <= 3; j++) a += (X[i] * i * Y[j] * u ** (i + j)) / (i + j)
  return a
}
function area(a: Mark, b: Mark, u: number) {
  return (b.frame - a.frame) * (a.value * u + (b.value - a.value) * integral(a, u))
}
export function upper(list: ArrayLike<number>, x: number) {
  let l = 0,
    r = list.length
  while (l < r) {
    const m = (l + r) >>> 1
    if (list[m] <= x) l = m + 1
    else r = m
  }
  return l
}
const memo = new WeakMap<Mark[], ReturnType<typeof compile>>()
function compile(a: Mark[]) {
  const sums = [0],
    frames = a.map((k) => k.frame),
    last = a.at(-1)!
  for (let i = 1; i < a.length; i++) sums.push(sums[i - 1] + area(a[i - 1], a[i], 1))
  function at(n: number, time: boolean, fps: number) {
    const i = Math.max(0, upper(frames, n) - 1),
      k = a[i],
      b = a[i + 1]
    if (!b && !time) return { value: (sums[i] + (n - k.frame) * k.value) / fps, speed: k.value }
    const l = b ? k : a[i - 1],
      r = b ?? last,
      d = r.frame - l.frame,
      u = Math.min(1, Math.max(0, (n - l.frame) / d))
    const change = r.value - l.value
    if (!time) return { value: (sums[i] + area(l, r, u)) / fps, speed: l.value + change * progress(l, u) }
    const left = Math.max(0, u - 0.000001),
      right = Math.min(1, u + 0.000001)
    const speed =
      l.mode === 'hold'
        ? 0
        : (((change * (progress(l, right) - progress(l, left))) / (right - left)) * fps) / d
    return { value: l.value + change * progress(l, u), speed }
  }
  return { sums, at }
}
export function curve(data: Mark[]) {
  let v = memo.get(data)
  if (!v) {
    v = compile(data)
    memo.set(data, v)
  }
  return v
}
export function key(frame: number, value: number, mode: Mark['mode'] = 'linear'): Mark {
  return { id: crypto.randomUUID(), frame, value, mode }
}
export function segments(a: Mark[], fps: number, time = false) {
  const e = curve(a)
  return a.slice(0, -1).map((k, i) => ({
    id: k.id,
    startFrame: k.frame,
    endFrame: a[i + 1].frame,
    sourceStartTime: e.at(k.frame, time, fps).value,
    sourceEndTime: e.at(a[i + 1].frame, time, fps).value,
    startSpeed: e.at(k.frame, time, fps).speed,
    endSpeed: e.at(a[i + 1].frame - 1e-6, time, fps).speed,
    easing: k.easing,
    mode: k.mode
  }))
}
