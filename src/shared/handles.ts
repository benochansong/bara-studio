import { rotate, setAnchor, type XY, type Size } from './geometry'
import { delta, group, shape, translate, groupChange, clamp, type Item, type Box } from './transformTools'
export const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const
export type Handle = (typeof handles)[number]
export const vector = (key: Handle) => ({
  x: key.includes('w') ? -1 : key.includes('e') ? 1 : 0,
  y: key.includes('n') ? -1 : key.includes('s') ? 1 : 0
})
type Edges = Pick<Box, 'left' | 'right' | 'top' | 'bottom'>
export function point(b: Edges, v: XY) {
  return {
    x: (b.left + b.right + v.x * (b.right - b.left)) / 2,
    y: (b.top + b.bottom + v.y * (b.bottom - b.top)) / 2
  }
}
export function resize(a: Item, handle: Handle, d: XY, shift = false, alt = false) {
  const g = shape(a),
    v = vector(handle),
    t = a.t
  const origin = alt ? { x: t.anchorX, y: t.anchorY } : point(g, { x: -v.x, y: -v.y })
  const r = delta(point(g, v), origin),
    q = rotate(d, -g.angle)
  const x = r.x * g.sx,
    y = r.y * g.sy
  let kx = v.x && Math.abs(x) > 1e-8 ? 1 + q.x / x : 1,
    ky = v.y && Math.abs(y) > 1e-8 ? 1 + q.y / y : 1
  if (Boolean(v.x && v.y && t.linked) !== shift) {
    const k = v.x && v.y ? 1 + (q.x * x + q.y * y) / Math.max(0.00001, x * x + y * y) : v.x ? kx : ky
    kx = ky = k
  }
  const sx = Math.abs(t.scaleX),
    sy = Math.abs(t.scaleY)
  const next = {
    ...t,
    scaleX: t.scaleX * clamp(kx, 0.1 / sx, 2000 / sx),
    scaleY: t.scaleY * clamp(ky, 0.1 / sy, 2000 / sy)
  }
  return translate(next, delta(g.world(origin), shape({ ...a, t: next }).world(origin)))
}
export function resizeGroup(list: Item[], handle: Handle, d: XY, alt = false) {
  const b = group(list),
    v = vector(handle)
  const pivot = alt ? b.center : point(b, { x: -v.x, y: -v.y }),
    r = delta(point(b, v), pivot)
  const k = 1 + (d.x * r.x + d.y * r.y) / Math.max(0.00001, r.x * r.x + r.y * r.y)
  return groupChange(list, { x: 0, y: 0 }, Math.max(0.001, k), 0, pivot)
}
export function cropDrag(a: Item, h: Handle, d: XY) {
  const g = shape(a),
    q = rotate(d, -g.angle),
    v = vector(h),
    t = { ...a.t }
  const dx = (q.x * 100) / g.w / g.sx,
    dy = (q.y * 100) / g.h / g.sy
  if (v.x < 0) t.left = clamp(t.left + dx, 0, 100 - t.right - 100 / a.src.width)
  if (v.x > 0) t.right = clamp(t.right - dx, 0, 100 - t.left - 100 / a.src.width)
  if (v.y < 0) t.top = clamp(t.top + dy, 0, 100 - t.bottom - 100 / a.src.height)
  if (v.y > 0) t.bottom = clamp(t.bottom - dy, 0, 100 - t.top - 100 / a.src.height)
  return t
}
export const angle = (p: XY, c: XY) => (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI
export const turn = (a: number, b: number) => ((b - a + 540) % 360) - 180
export function anchorDrag(a: Item, d: XY, radius: number, keep = true) {
  const g = shape(a),
    t = a.t
  const target = { x: g.x + d.x, y: g.y + d.y }
  let local = g.local(target)
  for (const p of [
    { x: 0, y: 0 },
    g.local(g.center),
    ...handles.map((h) =>
      point({ left: -g.w / 2, top: -g.h / 2, right: g.w / 2, bottom: g.h / 2 }, vector(h))
    )
  ]) {
    const q = delta(g.world(p), target)
    if (Math.hypot(q.x, q.y) < radius) {
      local = p
      break
    }
  }
  return setAnchor(t, local, keep)
}
export function snap(
  b: Box,
  d: XY,
  frame: Size,
  nearby: Box[],
  distance: number,
  safe: number[] = [],
  custom?: Partial<XY>
) {
  const guides: Partial<XY> = {}
  function best(axis: 'x' | 'y') {
    const horizontal = axis === 'x',
      size = horizontal ? frame.width : frame.height
    const refs = (v: Box) => (horizontal ? [v.center.x, v.left, v.right] : [v.center.y, v.top, v.bottom])
    const lines = [
      size / 2,
      0,
      size,
      ...nearby.flatMap(refs),
      ...safe.flatMap((p) => [(size * (100 - p)) / 200, (size * (100 + p)) / 200])
    ]
    if (custom?.[axis] != null) lines.push(custom[axis]!)
    let min = distance + 1e-9,
      shift = 0
    for (const line of lines)
      for (const x of refs(b)) {
        const dx = line - x - d[axis]
        if (Math.abs(dx) < min) {
          min = Math.abs(dx)
          shift = dx
          guides[axis] = line
        }
      }
    return d[axis] + shift
  }
  return { d: { x: best('x'), y: best('y') }, guides }
}
