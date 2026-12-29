import { Vector3, Quaternion, CatmullRomCurve3, CubicBezierCurve3, Matrix4, MathUtils } from 'three'
import { type Camera, type Scene, type V, type Key, type Shot, type Edit, mapFrame, fps } from './model'
export function basis(s: Pick<Scene, 'upAxis' | 'handedness' | 'unitScale'>) {
  const k = s.unitScale
  return new Matrix4()
    .makeRotationX(s.upAxis === 'Y' ? 0 : -Math.PI / 2)
    .scale(new Vector3(k, k, s.handedness === 'left' ? -k : k))
}
export function sample<T extends { frame: number; position: V; rotation?: number[]; scale?: V }>(
  keys: T[],
  frame: number
) {
  let l = 0,
    r = keys.length
  while (l < r) {
    const m = (l + r) >> 1
    if (keys[m].frame <= frame) l = m + 1
    else r = m
  }
  const i = Math.max(0, l - 1),
    a = keys[i],
    b = keys[i + 1] ?? a
  let t = b === a ? 0 : MathUtils.clamp((frame - a.frame) / (b.frame - a.frame), 0, 1)
  const ease = (a as T & { interpolation?: string }).interpolation
  if (ease === 'smooth') t = t * t * (3 - 2 * t)
  if (ease === 'hold') t = 0
  if (ease === 'easeIn') t *= t
  if (ease === 'easeOut') t = 1 - (1 - t) ** 2
  const lerp = (x: V, y?: V) => new Vector3(...x).lerp(new Vector3(...(y ?? x)), t)
  const rotation = a.rotation
    ? new Quaternion().fromArray(a.rotation).slerp(new Quaternion().fromArray(b.rotation ?? a.rotation), t)
    : null
  return {
    a,
    b,
    t,
    i,
    position: lerp(a.position, b.position),
    rotation,
    scale: a.scale ? lerp(a.scale, b.scale) : null
  }
}
export function pose(c: Camera, at: number) {
  const keys = c.keys,
    end = keys.at(-1)!.frame
  const frame = c.loop && end > 0 ? at % end : at
  const { a, b, i, t, position, rotation } = sample(keys, frame)
  if (keys.length > 1 && (c.path !== 'linear' || c.constant)) {
    const pts = keys.map((k) => new Vector3(...k.position))
    const curve =
      c.path === 'bezier' && pts.length === 4
        ? new CubicBezierCurve3(pts[0], pts[1], pts[2], pts[3])
        : new CatmullRomCurve3(pts, false, 'centripetal')
    position.copy(
      c.constant
        ? curve.getPointAt(MathUtils.clamp((frame - keys[0].frame) / Math.max(1, end - keys[0].frame), 0, 1))
        : curve.getPoint((i + t) / (keys.length - 1))
    )
  }
  const target = new Vector3(...(a.target ?? [0, 0, 0])).lerp(
    new Vector3(...(b.target ?? a.target ?? [0, 0, 0])),
    t
  )
  return {
    position,
    rotation,
    target,
    fov: MathUtils.lerp(a.fov, b.fov, t),
    bank: MathUtils.lerp(a.bank ?? 0, b.bank ?? 0, t)
  }
}
export const presets = [
  [0, 0, 0.35, 0.18, 3.5, 1.75],
  [0, 0.14, 0.24, 0.58, 1.8, 4],
  [0, 1.6, 0.44, 0.42, 2.4, 2.4],
  [0, 6.28, 0.45, 0.45, 2.6, 2.6],
  [-1.5, 1.55, 3, 2.2, 2, 2],
  [-0.7, 0.25, 2.6, 0.3, 4, 2],
  [-0.25, 0.1, 0.1, 2.5, 2.5, 2.5],
  [0, 0.2, 2.5, 0.1, 2.5, 2.5],
  [0.6, -0.5, 0.3, 0.3, 2, 2],
  [-0.5, 0.6, 0.3, 0.3, 2, 2],
  [1.4, 1.63, 0.3, 0.25, 2, 2],
  [2.9, 3.4, 0.7, 0.5, 2.1, 2.3],
  [1.6, 0.2, -0.3, 0.6, 1.5, 3],
  [0.8, 0.4, 2, 1, 4, 3],
  [0, 0.5, 3, 2, 0.01, 0.01],
  [0.4, -0.4, -0.45, -0.12, 1.9, 1.6],
  [-0.5, 0.3, 0.6, 0.4, 1.6, 1.6],
  [0, 0.3, 0.1, 0.1, 1.7, 1.35],
  [-0.6, 0.65, 0.35, 0.7, 3, 1.5],
  [0, 5, 0.9, 0.35, 2, 2],
  [-1.3, 1.3, 0.25, 0.5, 1.9, 1.8],
  [0.12, 0.44, 0.18, 0.16, 3, 1.5],
  [-1.2, 0.85, 1, 0.3, 2.7, 1.9],
  [0.5, 1.9, 0.45, 1, 2.3, 3],
  [0, 0.08, 0.25, 0.3, 2.2, 2],
  [0, Math.PI * 2, 0.3, 0.3, 2.5, 2.5],
  [0.45, 0.65, 4, 0.9, 3, 1.25],
  [-1.6, 1.6, 0.6, 0.98, 3, 3],
  [-0.23, 0.2, 0.31, 0.18, 2, 1.15],
  [0.6, -0.13, 0.3, 2, 2, 4.6]
]
export function pathCamera(
  index: number,
  center: V,
  r: number,
  start: number,
  length: number,
  name: string,
  target?: string
): Camera {
  const [a, b, y, h, d, k] = presets[index],
    keys: Key[] = []
  const last = Math.max(0, length - 1),
    count = Math.min(last, Math.max(2, Math.ceil(Math.abs(b - a) * 2.4)))
  for (let i = 0; i <= count; i++) {
    const t = i / Math.max(1, count),
      angle = a + (b - a) * t,
      R = r * (d + (k - d) * t)
    keys.push({
      frame: start + Math.round(last * t),
      position: [
        center[0] + Math.sin(angle) * R,
        center[1] + (y + (h - y) * t) * r,
        center[2] + Math.cos(angle) * R
      ],
      target: center,
      fov: 45,
      interpolation: 'linear'
    })
  }
  return { world: true, id: crypto.randomUUID(), name, keys, target, path: 'spline', constant: true }
}
export function stateTime(s: Scene, e: Edit, frame: number) {
  const t = (e.frozen ?? frame) * e.speed + (e.speed < 0 ? s.endFrame - 1 : 0)
  return MathUtils.clamp(t, 0, s.endFrame - 1)
}
export function simulated(s: Scene, c: Scene['simulationCaches'][number], t: number) {
  return sample(c.samples, mapFrame(t, fps(s), c.rate))
}
export function switchAt(shots: Shot[], frame: number) {
  const sorted = shots.slice().sort((a, b) => a.start - b.start)
  const i = sorted.findLastIndex((v) => v.start <= frame),
    current = sorted[i],
    previous = sorted[i - 1]
  return {
    current,
    previous,
    mix: current?.transition && previous ? Math.min(1, (frame - current.start) / current.transition) : 1
  }
}
