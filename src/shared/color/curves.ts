import { progress } from '../animation/curves'
import type { Mark } from '../animation/model'
import { clamp, mix, wrap, delta } from './space'
import {
  grade,
  emptyCreative,
  emptyDetail,
  emptyWheel,
  emptyHSL,
  type Curve,
  type Grade,
  type wheels,
  type hueGroups,
  type effects,
  type details
} from './model'
export function table(c: Curve, cyclic = false) {
  const pts = c.points.map((p) => ({ ...p }))
  const n = pts.length - 1
  if (cyclic) pts[n].y = pts[0].y
  const slopes = pts.slice(1).map((p, i) => (p.y - pts[i].y) / (p.x - pts[i].x))
  const slope = (a: number, b: number) => (a * b > 0 ? (2 * a * b) / (a + b) : 0)
  const tangents = pts.map((_, i) =>
    i > 0 && i < n
      ? slope(slopes[i - 1], slopes[i])
      : cyclic
        ? slope(slopes[n - 1], slopes[0])
        : slopes[i ? i - 1 : 0]
  )
  const out = new Float32Array(4097)
  for (let j = 0, i = 0; j < out.length; j++) {
    const x = j / 4096
    while (i < n - 1 && x > pts[i + 1].x) i++
    const a = pts[i],
      b = pts[i + 1],
      w = b.x - a.x,
      u = (x - a.x) / w,
      v = 1 - u
    const y = c.smooth
      ? a.y * v * v * (1 + 2 * u) +
        b.y * u * u * (3 - 2 * u) +
        w * u * v * (v * tangents[i] - u * tangents[i + 1])
      : mix(a.y, b.y, u)
    out[j] = clamp(y, Math.min(a.y, b.y), Math.max(a.y, b.y))
  }
  return out
}
export function lookup(t: Float32Array | undefined, x: number, neutral = x) {
  if (!t) return neutral
  const f = clamp(x) * 4096,
    i = Math.min(4095, f | 0)
  return mix(t[i], t[i + 1], f - i)
}
export function sampleKeys(keys: Mark[], n: number, circular = false) {
  let l = 0,
    r = keys.length
  while (l < r) {
    const m = (l + r) >>> 1
    if (keys[m].frame <= n) l = m + 1
    else r = m
  }
  const a = keys[Math.max(0, l - 1)],
    b = keys[l]
  if (!b || n <= a.frame) return a.value
  const u = clamp(progress(a, (n - a.frame) / (b.frame - a.frame)))
  return circular ? wrap(a.value + delta(a.value, b.value) * u) : mix(a.value, b.value, u)
}
function assign(g: Grade, path: string, value: number) {
  const [group, k] = path.split('.')
  if (group === 'wheels') g.wheels[k as (typeof wheels)[number]] ??= emptyWheel()
  if (group === 'creative') g.creative[k as (typeof effects)[number]] ??= emptyCreative()
  if (group === 'detail') g.detail[k as (typeof details)[number]] ??= emptyDetail()
  if (group === 'hsl') g.hsl[k as (typeof hueGroups)[number]] ??= emptyHSL(k as (typeof hueGroups)[number])
  const a = path.split('.'),
    last = a.pop()!
  let node: unknown = g
  for (const key of a) node = (node as Record<string, unknown>)[key]
  if (node && typeof (node as Record<string, unknown>)[last] === 'number')
    (node as Record<string, number>)[last] = value
}
export function at(g: Grade, n: number) {
  if (!g.animationChannels.length) return g
  const out = structuredClone(g)
  for (const { path, keys } of g.animationChannels) {
    const v = sampleKeys(keys, n, path.startsWith('wheels.') && path.endsWith('.hue'))
    assign(out, path, v)
  }
  return grade.parse(out)
}
export function withKey(
  g: Grade,
  path: string,
  n: number,
  value: number,
  mode: Mark['mode'] = 'linear',
  easing?: Mark['easing'],
  remove = false
) {
  const a = g.animationChannels.filter((v) => v.path !== path)
  const keys = (g.animationChannels.find((v) => v.path === path)?.keys ?? []).filter((k) => k.frame !== n)
  if (!remove) keys.push({ id: crypto.randomUUID(), frame: n, value, mode, easing })
  if (keys.length) a.push({ path, keys: keys.sort((u, v) => u.frame - v.frame) })
  return { ...g, animationChannels: a }
}
export function rebaseGrades(stack: Grade[] | undefined, id: string, delta = 0) {
  return stack?.map((g) => ({
    ...g,
    id: crypto.randomUUID(),
    clipId: id,
    ...(g.mask?.reviewed && g.clipId !== id ? { mask: { ...g.mask, reviewed: false } } : {}),
    animationChannels: g.animationChannels.map((c) => ({
      ...c,
      keys: c.keys.map((k) => ({ ...k, frame: k.frame - delta }))
    }))
  }))
}
