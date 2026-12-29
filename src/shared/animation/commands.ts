import type { TimelineClip, Transform } from '../project'
import type { Size } from '../geometry'
import {
  animation,
  empty,
  fields,
  flip,
  get,
  limit,
  order,
  position,
  scaled,
  uid,
  validRange,
  type Animation,
  type Channel,
  type Field,
  type Mark,
  type Mode
} from './model'
import { baseValue, evaluateTransform, knots, lower, putBase } from './evaluate'
import { reversed, smooth } from './curves'
export function cloneMotion(a: Animation) {
  const b = structuredClone(a)
  for (const c of b.channels) {
    c.id = uid()
    for (const k of [...c.keys, ...(c.context ?? [])]) k.id = uid()
  }
  return b
}
export function sliceMotion(a: Animation, delta: number, n: number, copy = false) {
  const channels = a.channels.map((c) => {
    const all = knots(c).map((k) => ({ ...k, frame: k.frame - delta }))
    const inside = (k: Mark) => k.frame >= 0 && k.frame < n
    return { ...c, keys: all.filter(inside), context: all.filter((k) => !inside(k)) }
  })
  const result = { ...a, channels }
  return copy ? cloneMotion(result) : result
}
export function check(a: Animation, n: number) {
  if (!validRange(a, n)) throw Error('animRange')
  if (!animation.safeParse(a).success) throw Error('animConflict')
  return a
}
export function upsert(a: Animation, f: Field, frame: number, value: number, mode: Mode = 'linear') {
  let c = get(a, f)
  if (!c) {
    c = { id: uid(), field: f, enabled: true, keys: [] }
    a.channels.push(c)
  }
  c.enabled = true
  const i = lower(c.keys, frame)
  const k = c.keys[i]
  if (k?.frame === frame) {
    k.value = limit(f, value)
    return k
  }
  const mark: Mark = {
    id: uid(),
    frame,
    value: limit(f, value),
    mode: flip(f) ? 'hold' : mode,
    easing: mode === 'cubic-bezier' ? { ...smooth } : undefined
  }
  c.keys.splice(i, 0, mark)
  return mark
}
export function watch(
  c: TimelineClip,
  at: number,
  paths: Field[],
  action: 'on' | 'off' | 'remove' | 'toggle',
  src?: Size
): TimelineClip {
  if (at < 0 || at >= c.durationFrames) throw Error('animRange')
  const a = structuredClone(c.animation ?? empty()),
    t = { ...c.transform },
    v = evaluateTransform(t, at, c.animation, src)
  const all = paths.every((f) => get(a, f)?.keys.some((k) => k.frame === at))
  for (const f of paths) {
    const ch = get(a, f)
    if (action === 'off' || action === 'remove') {
      if (ch) ch.enabled = false
      if (action === 'remove') {
        putBase(t, f, baseValue(v, f))
        a.channels = a.channels.filter((q) => q.field !== f)
      }
    } else if (action === 'toggle' && all && ch) {
      ch.keys = ch.keys.filter((k) => k.frame !== at)
    } else if (action === 'on' && ch && (ch.keys.length || ch.context?.length)) ch.enabled = true
    else upsert(a, f, at, baseValue(v, f))
  }
  return { ...c, animation: a, transform: t }
}
export function record(c: TimelineClip, at: number, previous: Transform, next: Transform): TimelineClip {
  if (!c.animation) return { ...c, transform: next }
  const a = structuredClone(c.animation)
  const t = { ...c.transform, linked: next.linked, blend: next.blend }
  const changed = fields.filter((f) => Math.abs(baseValue(previous, f) - baseValue(next, f)) > 1e-9)
  const anchor = changed.some((f) => f === 'anchorX' || f === 'anchorY')
  const moving = changed.some(position)
  const live = (f: Field) => !!get(a, f)?.enabled
  for (const f of fields) {
    const pair = position(f) && moving && live('x') && live('y')
    const linked = scaled(f) && next.linked && changed.some(scaled) && (live('scaleX') || live('scaleY'))
    const compensate = anchor && position(f) && (live('anchorX') || live('anchorY')) && moving
    if (!changed.includes(f) && !pair && !linked && !compensate) continue
    if (live(f) || linked || compensate) {
      if (at < 0 || at >= c.durationFrames) throw Error('animRange')
      if ((linked || compensate) && !get(a, f) && at > 0) upsert(a, f, 0, baseValue(previous, f))
      upsert(a, f, at, baseValue(next, f))
    } else putBase(t, f, baseValue(next, f))
  }
  return { ...c, animation: a, transform: t }
}
export function selectedMarks(a: Animation, ids: string[]) {
  const s = new Set(ids)
  return a.channels.flatMap((c) => c.keys.filter((k) => s.has(k.id)).map((k) => ({ f: c.field, k })))
}
export function remove(a: Animation, ids: string[]) {
  const s = new Set(ids)
  return { ...a, channels: a.channels.map((c) => ({ ...c, keys: c.keys.filter((k) => !s.has(k.id)) })) }
}
export type Clipboard = ReturnType<typeof selectedMarks>
export function paste(a: Animation, rows: Clipboard, at: number, n: number, target?: Field) {
  const out = structuredClone(a),
    ids: string[] = []
  if (!rows.length) throw Error('animRange')
  const min = Math.min(...rows.map((r) => r.k.frame))
  for (const { f, k } of rows) {
    const field = target ?? f
    if (
      field !== f &&
      !['x y', 'scaleX scaleY', 'anchorX anchorY', 'flipX flipY', 'left right top bottom'].some(
        (s) => s.split(' ').includes(f) && s.split(' ').includes(field)
      )
    )
      throw Error('animUnit')
    const frame = k.frame - min + at
    if (frame < 0 || frame >= n) throw Error('animRange')
    const c = get(out, field)
    if (c?.keys.some((q) => q.frame === frame)) throw Error('animConflict')
    const m = upsert(out, field, frame, k.value)
    Object.assign(m, structuredClone(k), { id: uid(), frame })
    ids.push(m.id)
  }
  return { a: check(out, n), ids }
}
export function shiftBounds(rows: Clipboard, d: number, n: number) {
  return Math.max(
    -Math.min(...rows.map((r) => r.k.frame)),
    Math.min(n - 1 - Math.max(...rows.map((r) => r.k.frame)), Math.round(d))
  )
}
export function snapFrame(at: number, targets: number[], radius: number) {
  let best = at
  for (const x of targets)
    if (Math.abs(x - at) <= radius) {
      best = x
      radius = Math.abs(x - at)
    }
  return Math.round(best)
}
export function retime(
  a: Animation,
  ids: string[],
  n: number,
  op: 'reverse' | 'first' | 'last' | 'fit' | 'move',
  value = 1
) {
  const out = structuredClone(a)
  const rows = selectedMarks(out, ids)
  if (!rows.length) return a
  const first = Math.min(...rows.map((r) => r.k.frame)),
    last = Math.max(...rows.map((r) => r.k.frame))
  const delta = shiftBounds(rows, value, n)
  if (op === 'reverse') {
    for (const c of out.channels) {
      const keys = rows.filter((r) => r.f === c.field).map((r) => r.k)
      const original = structuredClone(keys)
      keys.forEach((k, i) => {
        const prev = original[i - 1] ?? original[original.length - 1]
        Object.assign(k, reversed(prev), { incoming: original[i].outgoing, outgoing: original[i].incoming })
      })
    }
  }
  for (const { k } of rows) {
    const t = k.frame
    k.frame =
      op === 'move'
        ? t + delta
        : op === 'reverse'
          ? first + last - t
          : op === 'fit'
            ? Math.round(((t - first) * (n - 1)) / Math.max(1, last - first))
            : Math.round(op === 'first' ? first + (t - first) * value : last + (t - last) * value)
  }
  for (const c of out.channels) c.keys.sort(order)
  return check(out, n)
}
export function speedMotion(a: Animation, old: number, n: number, stretch = false) {
  if (!stretch) return sliceMotion(a, 0, n)
  const out = structuredClone(a),
    factor = (n - 1) / Math.max(1, old - 1)
  for (const c of out.channels) {
    for (const k of c.keys) k.frame = Math.round(k.frame * factor)
    if (c.context)
      for (const k of c.context)
        k.frame =
          k.frame < 0 ? Math.min(-1, Math.round(k.frame * factor)) : Math.max(n, Math.round(k.frame * factor))
  }
  return check(out, n)
}
export function interpolation(a: Animation, ids: string[], mode: Mode, center = false) {
  const out = structuredClone(a),
    s = new Set(ids)
  for (const c of out.channels) {
    if (flip(c.field)) continue
    c.keys.forEach((k, i) => {
      const start = s.has(k.id),
        end = s.has(c.keys[i + 1]?.id)
      if (!center) {
        if (start) Object.assign(k, { mode, easing: mode === 'cubic-bezier' ? { ...smooth } : undefined })
        return
      }
      const enter = end && mode !== 'ease-out',
        exit = start && mode !== 'ease-in'
      if (!enter && !exit) return
      const left = exit || k.mode === 'ease-out' || k.mode === 'ease-in-out',
        right = enter || k.mode === 'ease-in' || k.mode === 'ease-in-out'
      k.mode = left && right ? 'ease-in-out' : left ? 'ease-out' : 'ease-in'
      delete k.easing
    })
  }
  return out
}
export function spatialize(
  a: Animation,
  style: 'corner' | 'smooth' | 'linear' | 'independent',
  t: Transform,
  ids: string[] = []
) {
  const out = structuredClone(a)
  out.spatial = style !== 'independent'
  if (!out.spatial) return out
  const frames = new Set((['x', 'y'] as const).flatMap((f) => get(a, f)?.keys.map((k) => k.frame) ?? []))
  const selected = new Set(
    selectedMarks(a, ids)
      .filter((r) => position(r.f))
      .map((r) => r.k.frame)
  )
  for (const frame of frames)
    for (const f of ['x', 'y'] as const) {
      if (!get(out, f)?.keys.some((k) => k.frame === frame))
        upsert(out, f, frame, baseValue(evaluateTransform(t, frame, a), f))
    }
  for (const c of out.channels.filter((c) => position(c.field))) {
    c.enabled = true
    c.keys.forEach((k, i) => {
      if (selected.size && !selected.has(k.frame)) return
      const d = ((c.keys[i + 1] ?? k).value - (c.keys[i - 1] ?? k).value) / 6
      k.outgoing = style === 'linear' ? undefined : style === 'corner' ? 0 : d
      k.incoming = k.outgoing === undefined ? undefined : -k.outgoing
    })
  }
  return out
}
export function navigate(channels: Channel[], at: number, d: 'first' | 'last' | 'prev' | 'next') {
  const times = channels
    .flatMap((c) => c.keys.map((k) => k.frame))
    .filter((n) => (d === 'prev' ? n < at : d === 'next' ? n > at : true))
  if (!times.length) return
  return d === 'next' || d === 'first' ? Math.min(...times) : Math.max(...times)
}
