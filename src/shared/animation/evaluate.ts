import type { Transform } from '../project'
import type { Size } from '../geometry'
import { cubic, progress } from './curves'
import {
  get,
  hasMotion,
  limit,
  order,
  position,
  type Animation,
  type Channel,
  type Field,
  type Mark
} from './model'

const merged = new WeakMap<Channel, Mark[]>()
export function knots(c: Channel) {
  if (!c.context?.length) return c.keys
  let k = merged.get(c)
  if (!k) merged.set(c, (k = [...c.context, ...c.keys].sort(order)))
  return k
}
export function lower(list: Mark[], n: number) {
  let l = 0,
    r = list.length
  while (l < r) {
    const i = (l + r) >>> 1
    if (list[i].frame < n) l = i + 1
    else r = i
  }
  return l
}
const cache = new WeakMap<Channel, number>()
export function segment(c: Channel, n: number) {
  const list = knots(c)
  let i = cache.get(c)
  if (i === undefined || i === 0 || !list[i] || list[i - 1].frame >= n || list[i].frame < n) {
    i = lower(list, n)
    cache.set(c, i)
  }
  return [list[i - 1], list[i]] as const
}
export function baseValue(t: Transform, f: Field) {
  switch (f) {
    case 'x':
      return t.x + t.anchorX
    case 'y':
      return t.y + t.anchorY
    case 'opacity':
      return t.opacity / 100
    case 'scaleX':
    case 'scaleY':
      return Math.abs(t[f])
    case 'flipX':
      return Number(t.scaleX < 0)
    case 'flipY':
      return Number(t.scaleY < 0)
    default:
      return t[f]
  }
}
export function putBase(t: Transform, f: Field, v: number) {
  switch (f) {
    case 'x':
      t.x = v - t.anchorX
      break
    case 'y':
      t.y = v - t.anchorY
      break
    case 'anchorX':
      t.x += t.anchorX - v
      t.anchorX = v
      break
    case 'anchorY':
      t.y += t.anchorY - v
      t.anchorY = v
      break
    case 'scaleX':
    case 'scaleY':
      t[f] = (t[f] < 0 ? -1 : 1) * v
      break
    case 'flipX':
      t.scaleX = (v ? -1 : 1) * Math.abs(t.scaleX)
      break
    case 'flipY':
      t.scaleY = (v ? -1 : 1) * Math.abs(t.scaleY)
      break
    case 'opacity':
      t.opacity = v * 100
      break
    default:
      t[f] = v
  }
}
export function evaluateChannel(c: Channel, n: number, base: number, animation?: Animation) {
  if (!Number.isFinite(n)) throw Error('frame')
  if (!c.enabled) return base
  const [a, b] = segment(c, n)
  if (!a || !b || n === b.frame) return b?.value ?? a?.value ?? base
  const t = (n - a.frame) / (b.frame - a.frame)
  let u = progress(a, t)
  if (animation?.spatial && position(c.field)) {
    const other = get(animation, c.field === 'x' ? 'y' : 'x')
    if (other?.enabled) {
      const [left, right] = segment(other, n)
      if (left?.frame === a.frame && right?.frame === b.frame) {
        if (c.field === 'y') u = progress(left, t)
        const d = (b.value - a.value) / 3
        return limit(
          c.field,
          cubic(a.value, a.value + (a.outgoing ?? d), b.value + (b.incoming ?? -d), b.value, u)
        )
      }
    }
  }
  return limit(c.field, a.value + (b.value - a.value) * u)
}
export function evaluateTransform(t: Transform, n: number, a?: Animation, src?: Size): Transform {
  if (!Number.isFinite(n)) throw Error('frame')
  if (!a || !hasMotion(a)) return t
  const v = { ...t }
  for (const c of a.channels)
    if (c.enabled) putBase(v, c.field, evaluateChannel(c, n, baseValue(t, c.field), a))
  const guard = (l: 'left' | 'top', r: 'right' | 'bottom', size: number) => {
    const sum = v[l] + v[r],
      max = Math.max(0, 100 - 100 / Math.max(1, size))
    if (sum > max) {
      v[l] *= max / sum
      v[r] = max - v[l]
    }
  }
  guard('left', 'right', src?.width ?? 10000)
  guard('top', 'bottom', src?.height ?? 10000)
  return v
}
export function velocity(
  c: Channel,
  n: number,
  fps: number,
  a?: Animation,
  read = (n: number) => evaluateChannel(c, n, 0, a)
) {
  const [l, r] = segment(c, n)
  if (!l || !r) return 0
  if (l.mode === 'hold') return n === r.frame && l.value !== r.value ? null : 0
  const h = Math.min(0.001, (r.frame - l.frame) / 4)
  const slope = (d: number) => {
    const x = Math.max(l.frame, n - d),
      y = Math.min(r.frame, n + d)
    return ((read(y) - read(x)) * fps) / (y - x)
  }
  const s = slope(h),
    half = slope(h / 2)
  return !Number.isFinite(half) || Math.abs(s - half) > 0.2 * Math.max(1, Math.abs(half)) ? null : half
}
