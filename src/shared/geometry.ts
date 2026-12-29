import type { Transform } from './project'
export type XY = { x: number; y: number }
export type Size = { width: number; height: number }
export function rotate(p: XY, radians: number) {
  const c = Math.cos(radians),
    s = Math.sin(radians)
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }
}
export function geometry(t: Transform, src: Size, frame: Size) {
  const k = Math.min(frame.width / src.width, frame.height / src.height)
  const w = src.width * k,
    h = src.height * k,
    angle = (t.rotation * Math.PI) / 180
  const sx = t.scaleX / 100,
    sy = t.scaleY / 100
  const x = frame.width / 2 + t.anchorX + t.x,
    y = frame.height / 2 + t.anchorY + t.y
  const world = (p: XY) => {
    const q = rotate({ x: (p.x - t.anchorX) * sx, y: (p.y - t.anchorY) * sy }, angle)
    return { x: x + q.x, y: y + q.y }
  }
  const matrix = {
    a: sx * Math.cos(angle),
    b: sx * Math.sin(angle),
    c: -sy * Math.sin(angle),
    d: sy * Math.cos(angle),
    ...world({ x: 0, y: 0 })
  }
  const local = (p: XY) => {
    if (!sx || !sy) throw Error('singular')
    const q = rotate({ x: p.x - x, y: p.y - y }, -angle)
    return { x: t.anchorX + q.x / sx, y: t.anchorY + q.y / sy }
  }
  const left = w * (t.left / 100 - 0.5),
    right = w * (0.5 - t.right / 100),
    top = h * (t.top / 100 - 0.5),
    bottom = h * (0.5 - t.bottom / 100)
  const center = world({ x: (left + right) / 2, y: (top + bottom) / 2 })
  const corners = [
    world({ x: left, y: top }),
    world({ x: right, y: top }),
    world({ x: right, y: bottom }),
    world({ x: left, y: bottom })
  ]
  return {
    corners,
    matrix,
    k,
    angle,
    x,
    y,
    sx,
    sy,
    w,
    h,
    world,
    local,
    left,
    right,
    top,
    bottom,
    center,
    width: Math.abs(sx) * (right - left),
    height: Math.abs(sy) * (bottom - top)
  }
}

export const bounds = (points: XY[]) => {
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y)
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys)
  return {
    left,
    right,
    top,
    bottom,
    width: right - left,
    height: bottom - top,
    center: { x: (left + right) / 2, y: (top + bottom) / 2 }
  }
}
export const cropPercentToPixels = (value: number, size: number) => (value * size) / 100
export const cropPixelsToPercent = (value: number, size: number) => (value * 100) / size
export function getCropRect(t: Transform, s: Size) {
  return {
    x: (s.width * t.left) / 100,
    y: (s.height * t.top) / 100,
    width: (s.width * (100 - t.left - t.right)) / 100,
    height: (s.height * (100 - t.top - t.bottom)) / 100
  }
}
export function validCrop(t: Transform, s: Size) {
  const r = getCropRect(t, s)
  return Math.min(t.top, t.bottom, t.left, t.right) >= 0 && Math.min(r.width, r.height) >= 1 - 1e-8
}
export function hit(g: ReturnType<typeof geometry>, p: XY) {
  if (!g.sx || !g.sy) return false
  const q = g.local(p)
  return q.x >= g.left && q.x <= g.right && q.y >= g.top && q.y <= g.bottom
}
export function setAnchor(t: Transform, next: XY, compensate = true): Transform {
  const dx = next.x - t.anchorX,
    dy = next.y - t.anchorY
  const d = compensate
    ? rotate({ x: (dx * t.scaleX) / 100, y: (dy * t.scaleY) / 100 }, (t.rotation * Math.PI) / 180)
    : { x: 0, y: 0 }
  return { ...t, anchorX: next.x, anchorY: next.y, x: t.x + (d.x - dx), y: t.y + (d.y - dy) }
}
export function evaluateProperty<K extends keyof Transform>(t: Transform, key: K, frame: number) {
  if (!Number.isFinite(frame)) throw Error('frame')
  return t[key]
}
import { evaluateTransform } from './animation/evaluate'
export { evaluateTransform }
export const matrixAtFrame = (
  t: Transform,
  frame: number,
  src: Size,
  size: Size,
  animation?: import('./animation/model').Animation
) => geometry(evaluateTransform(t, frame, animation, src), src, size).matrix
