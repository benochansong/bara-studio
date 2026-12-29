import {
  fields,
  flip,
  get,
  limit,
  position,
  type Field,
  type Animation,
  type Mark,
  type Channel
} from '../../../shared/animation/model'
import { timing } from '../../../shared/animation/curves'
import { baseValue, evaluateTransform, lower, velocity } from '../../../shared/animation/evaluate'
import { shown, clamp, type Item } from '../../../shared/transformTools'
import type { Visual } from '../transform/state'
export const modeNames = {
  linear: ['Linear', '선형'],
  hold: ['Hold', '고정'],
  'ease-in': ['Ease In', '도착 감속'],
  'ease-out': ['Ease Out', '출발 가속'],
  'ease-in-out': ['Easy Ease', '부드러운 가감속'],
  'cubic-bezier': ['Cubic Bezier', '베지어 곡선']
} as const
export const color = (f: Field) =>
  [
    '#ff6464',
    '#49c774',
    '#4b96ff',
    '#54d7d0',
    '#b58aff',
    '#ed88ae',
    '#ffa18a',
    '#f6ba4b',
    '#73c8fc',
    '#4fdb93',
    '#e0dc72',
    '#b49bfd',
    '#a8b4ce',
    '#f8bf83'
  ][fields.indexOf(f)]
export const number = (n: number) => String(+n.toFixed(2))
export const unit = (f: Field) =>
  position(f) || f.startsWith('anchor') ? 'px' : f === 'rotation' ? '°' : flip(f) ? '' : '%'
export function display(v: Item, f: Field) {
  return f === 'flipX' || f === 'flipY' ? baseValue(v.t, f) : shown(v, f)
}
function factor(v: Visual, f: Field) {
  return f === 'opacity'
    ? 100
    : f.startsWith('anchor')
      ? 1 / Math.min(v.frame.width / v.src.width, v.frame.height / v.src.height)
      : 1
}
export function toDisplay(v: Visual, f: Field, value: number) {
  return display(v, f) + (value - baseValue(v.t, f)) * factor(v, f)
}
export function selectKeys(a: Animation, selected: string[], k: Mark, ctrl: boolean, shift: boolean) {
  if (ctrl) return selected.includes(k.id) ? selected.filter((id) => id !== k.id) : [...selected, k.id]
  if (shift && selected.length) {
    const list = a.channels.flatMap((c) => c.keys),
      start = list.find((q) => q.id === selected[0])?.frame ?? k.frame
    return [
      ...new Set([
        ...selected,
        ...list
          .filter((x) => x.frame >= Math.min(k.frame, start) && x.frame <= Math.max(k.frame, start))
          .map((x) => x.id)
      ])
    ]
  }
  return [k.id]
}
export function handle(
  a: Animation,
  id: string,
  side: 'in' | 'out',
  x: number,
  y: number,
  symmetric: boolean
) {
  const out = structuredClone(a)
  for (const c of out.channels) {
    const i = c.keys.findIndex((k) => k.id === id)
    if (i < 0 || flip(c.field)) continue
    const edit = (k: Mark, first: boolean, x: number, y: number) => {
      if (!k) return
      const old = timing(k)
      k.mode = 'cubic-bezier'
      k.easing = first
        ? { ...old, x1: clamp(x, 0, 1), y1: clamp(y, -5, 6) }
        : { ...old, x2: clamp(x, 0, 1), y2: clamp(y, -5, 6) }
    }
    const inwards = side === 'in'
    edit(c.keys[inwards ? i - 1 : i], !inwards, x, y)
    if (symmetric && i > 0 && i < c.keys.length - 1) edit(c.keys[inwards ? i : i - 1], inwards, 1 - x, 1 - y)
  }
  return out
}
export type Chart = {
  v: Visual
  a: Animation
  left: number
  width: number
  px: number
  height: number
  speed: boolean
  rate: number
}
export function curveFor(p: Chart, c: Channel) {
  const { v, a, left, width, px, height, speed, rate } = p
  const f = c.field
  const read = (n: number) => display({ ...v, t: evaluateTransform(v.clip.transform, n, a, v.src) }, f)
  const at = (n: number) => (speed ? velocity(c, n, rate, a, read) : read(n))
  const x = (n: number) => n * px - left
  const start = Math.max(0, left / px),
    end = Math.min(v.clip.durationFrames - 1, (left + width) / px)
  const rangeKeys = c.keys.slice(lower(c.keys, start - 12 / px), lower(c.keys, end + 13 / px))
  const visible =
    rangeKeys.length > Math.max(500, width * 2)
      ? rangeKeys.filter(
          (key, i) =>
            !i ||
            i === rangeKeys.length - 1 ||
            Math.floor(x(key.frame)) !== Math.floor(x(rangeKeys[i - 1].frame))
        )
      : rangeKeys
  const points: number[] = []
  if (end >= start) {
    for (let n = start; n < end; n += Math.max(1e-5, 2 / px)) points.push(n)
    points.push(end)
  }
  for (const k of visible)
    if (k.frame >= start && k.frame <= end) points.push(k.frame - 0.00001, k.frame, k.frame + 0.00001)
  const values = points.sort((a, b) => a - b).map((n) => ({ n, value: at(n) }))
  const samples = values.flatMap((q) => (q.value === null ? [] : [q.value]))
  const initial = speed ? 0 : (at(start) ?? 0)
  const low = samples.reduce((m, v) => Math.min(m, v), initial),
    high = samples.reduce((m, v) => Math.max(m, v), initial)
  const mid = (low + high) / 2,
    per = Math.max(1, high - low) / Math.max(1, height - 64)
  const y = (val: number) => height / 2 - (val - mid) / per
  let pen = false,
    path = ''
  for (const q of values) {
    if (q.value === null) {
      pen = false
      continue
    }
    path += (pen ? 'L' : 'M') + number(x(q.n)) + ',' + number(y(q.value))
    pen = true
  }
  return {
    f,
    c,
    visibleKeys: visible,
    path,
    low,
    high,
    mid,
    y,
    at,
    x,
    per,
    delta: (k: Mark, dy: number) => limit(f, k.value - (dy * per) / factor(v, f)),
    points: visible.map((k) => ({ k, x: x(k.frame), y: y(at(k.frame) ?? 0) }))
  }
}
export function temporalHandles(chart: ReturnType<typeof curveFor>, v: Visual, k: Mark) {
  const { c, f, y, x } = chart,
    i = lower(c.keys, k.frame)
  if (flip(f)) return []
  return (['in', 'out'] as const).flatMap((side) => {
    const l = c.keys[side === 'in' ? i - 1 : i],
      r = c.keys[side === 'in' ? i : i + 1]
    if (!l || !r || l.mode === 'hold') return []
    const t = timing(l),
      inward = side === 'in',
      u = inward ? t.x2 : t.x1,
      w = inward ? t.y2 : t.y1
    const x0 = x(l.frame),
      y0 = y(toDisplay(v, f, l.value)),
      dx = x(r.frame) - x0,
      dy = y(toDisplay(v, f, r.value)) - y0
    if (dy === 0 || dx < 1) return []
    return [{ side, u, w, x: x0 + dx * u, y: y0 + dy * w, dx, dy, origin: l.id, span: r.frame - l.frame }]
  })
}
export function movePath(
  a: Animation,
  n: number,
  dx: number,
  dy: number,
  side: 'point' | 'incoming' | 'outgoing',
  split: boolean
) {
  const out = structuredClone(a)
  for (const f of ['x', 'y'] as const) {
    const k = get(out, f)?.keys.find((m) => m.frame === n)
    if (!k) continue
    const d = f === 'x' ? dx : dy
    if (side === 'point') k.value = limit(f, k.value + d)
    else {
      k[side] = limit(f, d)
      if (!split) k[side === 'incoming' ? 'outgoing' : 'incoming'] = -k[side]!
      out.spatial = true
    }
  }
  return out
}
