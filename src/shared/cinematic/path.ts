import { cubic, solve } from '../animation/curves'
import type { Camera, Pose } from '../camera/model'
import { clamp, type Ease } from './schema'
export function ease(kind: Ease, t: number, damping = 0.5, custom = { x1: 0.35, y1: 0, x2: 0.65, y2: 1 }) {
  t = clamp(t)
  switch (kind) {
    case 'Linear':
      return t
    case 'Ease In':
      return t * t
    case 'Ease Out':
      return 1 - (1 - t) ** 2
    case 'Ease In Out':
      return t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2
    case 'Cubic':
      return t < 0.5 ? 4 * t ** 3 : 1 - 4 * (1 - t) ** 3
    case 'Quintic':
      return t < 0.5 ? 16 * t ** 5 : 1 - 16 * (1 - t) ** 5
    case 'Sine':
      return (1 - Math.cos(t * Math.PI)) / 2
    case 'Smoothstep':
      return t * t * (3 - 2 * t)
    case 'Smootherstep':
      return t ** 3 * (10 + t * (-15 + 6 * t))
    case 'Bezier':
      return clamp(solve(t, custom))
    case 'Spring': {
      const w = 4 + 8 * damping,
        step = (x: number) => 1 - (1 + w * x) * Math.exp(-w * x)
      return step(t) / step(1)
    }
  }
}
export function segment<T extends { frame: number }>(rows: T[], n: number) {
  let lo = 0,
    hi = rows.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (rows[mid].frame <= n) lo = mid
    else hi = mid
  }
  const a = rows[lo],
    b = rows[hi]
  return { a, b, t: clamp((n - a.frame) / Math.max(1, b.frame - a.frame)) }
}
export function interpolate(c: Camera, n: number) {
  const { a, b, t } = segment(c.poses, n),
    k = c.direction!.settings,
    u = ease(a.ease ?? 'Linear', t, k.damping, a.easing ?? k.custom)
  const linear = (l: number, r: number) => l + (r - l) * u
  const coord = (key: 'x' | 'y') =>
    a.outgoing || b.incoming
      ? cubic(a[key], a[key] + (a.outgoing?.[key] ?? 0), b[key] + (b.incoming?.[key] ?? 0), b[key], u)
      : linear(a[key], b[key])
  const f = c.focus.length ? segment(c.focus, n) : undefined
  return {
    x: coord('x'),
    y: coord('y'),
    z: linear(a.z, b.z),
    zoom: linear(a.zoom, b.zoom),
    rotation: linear(a.rotation, b.rotation),
    anchor: {
      x: linear(a.anchor?.x ?? 0.5, b.anchor?.x ?? 0.5),
      y: linear(a.anchor?.y ?? 0.5, b.anchor?.y ?? 0.5)
    },
    focus: f ? { x: f.a.x + (f.b.x - f.a.x) * f.t, y: f.a.y + (f.b.y - f.a.y) * f.t } : undefined
  }
}
export function reshape(rows: Pose[], how: 'Reverse' | 'Smooth' | 'Scale', last: number, ratio = 1) {
  if (rows.some((p) => p.locked)) throw Error('locked')
  const r = rows
    .map((p, i) => {
      if (how === 'Reverse')
        return {
          ...p,
          frame: last - p.frame,
          incoming: p.outgoing,
          outgoing: p.incoming,
          ease: rows[Math.max(0, i - 1)].ease
        }
      if (how === 'Scale') return { ...p, frame: Math.min(last, Math.round(p.frame * ratio)) }
      const prev = rows[i - 1] ?? p,
        next = rows[i + 1] ?? p,
        x = (next.x - prev.x) / 6,
        y = (next.y - prev.y) / 6
      return { ...p, incoming: { x: -x, y: -y }, outgoing: { x, y }, ease: 'Sine' as const }
    })
    .sort((a, b) => a.frame - b.frame)
  if (r.some((p, i) => i && p.frame === r[i - 1].frame)) throw Error('collision')
  return r
}
