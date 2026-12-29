import { bounds, geometry, rotate, setAnchor, validCrop, type XY, type Size } from './geometry'
import { initialTransform as zero, type Transform } from './project'
export type Item = { id: string; t: Transform; src: Size; frame: Size }
export type Field = Exclude<keyof Transform, 'linked' | 'blend' | 'animate'>
export type Box = ReturnType<typeof bounds>
export type Values = Map<string, Transform>
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
export const delta = (a: XY, b: XY) => ({ x: a.x - b.x, y: a.y - b.y })
export const shape = (a: Item) => geometry(a.t, a.src, a.frame)
export const center = (s: Size) => ({ x: s.width / 2, y: s.height / 2 })
export const axes = (a: Item) => bounds(shape(a).corners)
export const group = (list: Item[]) => bounds(list.flatMap((a) => shape(a).corners))
export const translate = (t: Transform, d: XY) => ({ ...t, x: t.x + d.x, y: t.y + d.y })
export const crops = ['left', 'top', 'right', 'bottom'] as const
export const other = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' } as const
export const map = (list: Item[], fn: (a: Item) => Transform): Values =>
  new Map(list.map((a) => [a.id, fn(a)]))
export const horizontal = (key: Field) => ['x', 'anchorX', 'scaleX', 'left', 'right'].includes(key)
export function shown(a: Item, key: Field, pixels = false) {
  const { t, src } = a,
    g = shape(a)
  switch (key) {
    case 'x':
    case 'y':
      return g[key]
    case 'anchorX':
      return t.anchorX / g.k + src.width / 2
    case 'anchorY':
      return t.anchorY / g.k + src.height / 2
    case 'scaleX':
    case 'scaleY':
      return Math.abs(t[key])
    case 'rotation':
    case 'opacity':
      return t[key]
    default:
      return pixels ? (t[key] * (horizontal(key) ? src.width : src.height)) / 100 : t[key]
  }
}
export function allowed(t: Transform, src: Size) {
  return (
    [
      t.x,
      t.y,
      t.scaleX,
      t.scaleY,
      t.anchorX,
      t.anchorY,
      t.rotation,
      t.opacity,
      t.left,
      t.right,
      t.top,
      t.bottom
    ].every((n) => Number.isFinite(n) && Math.abs(n) <= 1e6) &&
    [t.scaleX, t.scaleY].every((s) => Math.abs(s) >= 0.1 - 1e-8 && Math.abs(s) <= 2000 + 1e-8) &&
    t.opacity >= 0 &&
    t.opacity <= 100 &&
    validCrop(t, src)
  )
}
export function applyValue(a: Item, key: Field, n: number, pixels = false, keep = true): Transform {
  const { t, src } = a,
    g = shape(a),
    axis = horizontal(key)
  if (!Number.isFinite(n)) return t
  switch (key) {
    case 'x':
    case 'y':
      return { ...t, [key]: t[key] + (n - g[key]) }
    case 'anchorX':
    case 'anchorY':
      return setAnchor(
        t,
        { x: axis ? (n - src.width / 2) * g.k : t.anchorX, y: axis ? t.anchorY : (n - src.height / 2) * g.k },
        keep
      )
    case 'scaleX':
    case 'scaleY': {
      if (n < 0.1 || n > 2000) return t
      if (t.linked && t[key]) {
        const factor = n / Math.abs(t[key])
        return { ...t, scaleX: t.scaleX * factor, scaleY: t.scaleY * factor }
      }
      return { ...t, [key]: n * (Math.sign(t[key]) || 1) }
    }
    case 'rotation':
    case 'opacity':
      return { ...t, [key]: n }
    default:
      return { ...t, [key]: pixels ? (n * 100) / (axis ? src.width : src.height) : n }
  }
}
export function groupChange(
  list: Item[],
  offset: XY,
  factor = 1,
  degrees = 0,
  pivot = group(list).center
): Values {
  return map(list, (a) => {
    const g = shape(a),
      u = delta(g, pivot),
      q = rotate(u, (degrees * Math.PI) / 180)
    return {
      ...translate(a.t, { x: offset.x + q.x * factor - u.x, y: offset.y + q.y * factor - u.y }),
      scaleX: a.t.scaleX * factor,
      scaleY: a.t.scaleY * factor,
      rotation: a.t.rotation + degrees
    }
  })
}
export const directions = ['left', 'x', 'right', 'top', 'y', 'bottom', 'center'] as const
export type Direction = (typeof directions)[number]
export function align(list: Item[], op: Direction, target: 'frame' | 'selection' | 'key', key: string) {
  const { width, height } = list[0].frame
  const ref =
    target === 'selection'
      ? group(list)
      : target === 'key'
        ? axes(list.find((a) => a.id === key) ?? list[0])
        : bounds([
            { x: 0, y: 0 },
            { x: width, y: height }
          ])
  return map(list, (a) => {
    const b = axes(a)
    const dx =
      op === 'x' || op === 'center'
        ? ref.center.x - b.center.x
        : op === 'left' || op === 'right'
          ? ref[op] - b[op]
          : 0
    const dy =
      op === 'y' || op === 'center'
        ? ref.center.y - b.center.y
        : op === 'top' || op === 'bottom'
          ? ref[op] - b[op]
          : 0
    return translate(a.t, { x: dx, y: dy })
  })
}
export function distribute(list: Item[], axis: 'x' | 'y', spacing: boolean) {
  const first = axis === 'x' ? 'left' : 'top',
    last = axis === 'x' ? 'right' : 'bottom',
    size = axis === 'x' ? 'width' : 'height'
  const rows = list.map((a) => ({ a, b: axes(a) })).sort((l, r) => l.b.center[axis] - r.b.center[axis])
  if (rows.length < 3) return map(list, (a) => a.t)
  const start = rows[0].b,
    end = rows.at(-1)!.b
  const gap = (end[last] - start[first] - rows.reduce((s, r) => s + r.b[size], 0)) / (rows.length - 1)
  const step = (end.center[axis] - start.center[axis]) / (rows.length - 1)
  let pos = start[first]
  const values: Values = new Map()
  rows.forEach(({ a, b }, i) => {
    const d = spacing ? pos - b[first] : start.center[axis] + i * step - b.center[axis]
    values.set(
      a.id,
      i === 0 || i === rows.length - 1
        ? a.t
        : translate(a.t, { x: axis === 'x' ? d : 0, y: axis === 'y' ? d : 0 })
    )
    pos += gap + b[size]
  })
  return values
}
export function fit(a: Item, mode: 'fit' | 'fill' | 'actual' | 'width' | 'height') {
  const t = { ...a.t, scaleX: Math.sign(a.t.scaleX || 1) * 100, scaleY: Math.sign(a.t.scaleY || 1) * 100 }
  const g = geometry(t, a.src, a.frame),
    b = bounds(g.corners),
    w = a.frame.width,
    h = a.frame.height
  const c = Math.abs(Math.cos(g.angle)),
    s = Math.abs(Math.sin(g.angle))
  const r =
    mode === 'fill'
      ? Math.max((w * c + h * s) / g.width, (w * s + h * c) / g.height)
      : mode === 'actual'
        ? 1 / g.k
        : mode === 'width'
          ? w / b.width
          : mode === 'height'
            ? h / b.height
            : Math.min(w / b.width, h / b.height)
  t.scaleX *= r
  t.scaleY *= r
  return translate(t, delta(center(a.frame), geometry(t, a.src, a.frame).center))
}
export const names = [
  'full',
  'centerImage',
  'pipBR',
  'pipBL',
  'pipTR',
  'pipTL',
  'leftHalf',
  'rightHalf',
  'topHalf',
  'bottomHalf',
  'gridTL',
  'gridTR',
  'gridBL',
  'gridBR',
  'panel',
  'small',
  'default'
] as const
export function preset(a: Item, name: (typeof names)[number]) {
  const clean = { ...zero, animate: a.t.animate, blend: a.t.blend }
  if (name === 'default') return clean
  const { width: w, height: h } = a.frame
  const pip = name.startsWith('pip'),
    grid = name.startsWith('grid')
  const width =
    w *
    (grid || name === 'leftHalf' || name === 'rightHalf'
      ? 0.5
      : name === 'panel'
        ? 0.3
        : pip
          ? 0.3
          : name === 'small'
            ? 0.35
            : 1)
  const height =
    h * (grid || name === 'topHalf' || name === 'bottomHalf' ? 0.5 : pip ? 0.3 : name === 'small' ? 0.35 : 1)
  const x =
    name.endsWith('L') || name === 'leftHalf'
      ? -1
      : name.endsWith('R') || name === 'panel' || name === 'rightHalf'
        ? 1
        : 0
  const y =
    name.endsWith('TL') || name.endsWith('TR') || name === 'topHalf'
      ? -1
      : name.endsWith('BL') || name.endsWith('BR') || name === 'bottomHalf'
        ? 1
        : 0
  const g = geometry(clean, a.src, a.frame)
  const contain = pip || name === 'small' || name === 'centerImage'
  const ratio = (contain ? Math.min : Math.max)(width / g.w, height / g.h)
  const left = contain ? 0 : Math.max(0, (1 - width / (g.w * ratio)) * 50),
    top = contain ? 0 : Math.max(0, (1 - height / (g.h * ratio)) * 50)
  return {
    ...clean,
    left,
    right: left,
    top,
    bottom: top,
    scaleX: ratio * 100,
    scaleY: ratio * 100,
    x: x * ((w - (contain ? g.w * ratio : width)) / 2 - (pip ? w * 0.035 : 0)),
    y: y * ((h - (contain ? g.h * ratio : height)) / 2 - (pip ? h * 0.05 : 0))
  }
}
export const attributes = [
  'position',
  'scale',
  'rotation',
  'anchor',
  'opacity',
  'crop',
  'flipX',
  'flipY'
] as const
export type Attribute = (typeof attributes)[number]
export function paste(
  a: Item,
  data: Item,
  keys: readonly Attribute[],
  relativeAnchor = true,
  relativePosition = true
) {
  const t = { ...a.t },
    s = data.t,
    g = shape(data),
    to = shape(a)
  if (keys.includes('scale')) {
    t.scaleX = Math.sign(t.scaleX || 1) * Math.abs(s.scaleX)
    t.scaleY = Math.sign(t.scaleY || 1) * Math.abs(s.scaleY)
    t.linked = s.linked
  }
  if (keys.includes('flipX')) t.scaleX = Math.sign(s.scaleX || 1) * Math.abs(t.scaleX)
  if (keys.includes('flipY')) t.scaleY = Math.sign(s.scaleY || 1) * Math.abs(t.scaleY)
  if (keys.includes('rotation')) t.rotation = s.rotation
  if (keys.includes('opacity')) t.opacity = s.opacity
  if (keys.includes('crop')) for (const k of crops) t[k] = s[k]
  if (keys.includes('anchor'))
    Object.assign(
      t,
      setAnchor(
        t,
        relativeAnchor
          ? { x: (s.anchorX / g.w) * to.w, y: (s.anchorY / g.h) * to.h }
          : {
              x: (shown(data, 'anchorX') - a.src.width / 2) * to.k,
              y: (shown(data, 'anchorY') - a.src.height / 2) * to.k
            }
      )
    )
  if (keys.includes('position')) {
    const q = geometry(t, a.src, a.frame)
    Object.assign(
      t,
      translate(t, {
        x: g.x * (relativePosition ? a.frame.width / data.frame.width : 1) - q.x,
        y: g.y * (relativePosition ? a.frame.height / data.frame.height : 1) - q.y
      })
    )
  }
  return t
}
