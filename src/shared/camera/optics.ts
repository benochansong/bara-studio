import { interpolate } from '../cinematic/path'
import { geometry, rotate, type Size, type XY } from '../geometry'
import { type TimelineClip, type Transform } from '../project'
import { evaluateTransform, evaluateChannel } from '../animation/evaluate'
import { type Channel, type Mark, type Field } from '../animation/model'
import { smooth } from '../animation/curves'
import { type Camera, type Pose, type Plane, type Focus } from './model'
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max))
export const radians = (degrees: number) => (degrees * Math.PI) / 180
export const center = (s: Size) => ({ x: s.width / 2, y: s.height / 2 })
export const lerp = (a: number, b: number, u: number) => a + (b - a) * u
const compiled = new WeakMap<Camera, ReturnType<typeof generateCameraKeyframes>>()
export function generateCameraKeyframes(c: Camera) {
  function channel(rows: Pose[] | Focus[], key: 'x' | 'y' | 'z' | 'zoom' | 'rotation'): Channel {
    const field: Field = key === 'y' ? 'y' : 'x'
    const keys: Mark[] = rows.map((p, i) => ({
      id: String(i),
      frame: p.frame,
      value: (p as Pose)[key],
      mode: 'mode' in p ? p.mode : 'ease-in-out',
      easing: 'mode' in p ? (p.easing ?? smooth) : smooth
    }))
    return { id: key, field, keys, enabled: true }
  }
  return {
    x: channel(c.poses, 'x'),
    y: channel(c.poses, 'y'),
    z: channel(c.poses, 'z'),
    zoom: channel(c.poses, 'zoom'),
    rotation: channel(c.poses, 'rotation'),
    fx: channel(c.focus, 'x'),
    fy: channel(c.focus, 'y')
  }
}
export function cameraFrame(c: Camera, n: number) {
  const last = c.duration - 1
  let t = clamp(c.offset + c.step * n, 0, last)
  if (c.speed !== 1 && last) t = last * (1 - (1 - t / last) ** c.speed)
  return c.reverse ? last - t : t
}
function hash(i: number, seed: number) {
  let z = Math.imul(i + seed, 0x45d9f3b)
  z = Math.imul(z ^ (z >>> 16), 0x45d9f3b)
  return ((z ^ (z >>> 16)) >>> 0) / 2147483648 - 1
}
export function noise(t: number, seed: number, smooth: number) {
  const i = Math.floor(t),
    x = t - i
  return lerp(hash(i, seed), hash(i + 1, seed), lerp(x, x * x * (3 - 2 * x), smooth))
}
export function evaluateCameraAtFrame(c: Camera, n: number, fps: number) {
  if (c.direction) {
    const frame = cameraFrame(c, n),
      p = interpolate(c, frame),
      sh = c.shake,
      fade = Math.min(1, frame / Math.max(1, sh.fadeIn), (c.duration - 1 - frame) / Math.max(1, sh.fadeOut)),
      j = (i: number) => (sh.enabled ? fade * noise((frame / fps) * sh.frequency, sh.seed + i, sh.smooth) : 0)
    return {
      ...p,
      frame,
      x: p.x + sh.amplitude * j(0),
      y: p.y + sh.amplitude * j(173),
      rotation: clamp(p.rotation + sh.rotation * j(619), -c.maxRotation, c.maxRotation),
      zoom: clamp(p.zoom, c.minZoom, c.maxZoom)
    }
  }
  let keys = compiled.get(c)
  if (!keys) compiled.set(c, (keys = generateCameraKeyframes(c)))
  const t = cameraFrame(c, n)
  function at(ch: Channel) {
    const value = evaluateChannel(ch, t, 0)
    if (c.smooth === 1) return value
    const i = ch.keys.findIndex((k) => k.frame >= t)
    if (i < 1 || ch.keys[i - 1].mode === 'hold') return value
    const p = ch.keys[i - 1],
      q = ch.keys[i]
    return lerp(lerp(p.value, q.value, (t - p.frame) / (q.frame - p.frame)), value, c.smooth)
  }
  const sh = c.shake
  const fade = Math.min(1, sh.fadeIn ? t / sh.fadeIn : 1, sh.fadeOut ? (c.duration - 1 - t) / sh.fadeOut : 1)
  const shake = (offset: number) =>
    sh.enabled ? fade * noise((t / fps) * sh.frequency, sh.seed + offset, sh.smooth) : 0
  const first = c.poses[0],
    limit = (c.maxPan * Math.max(0, t - first.frame)) / fps
  const dx = at(keys.x) - first.x,
    dy = at(keys.y) - first.y
  const k = Math.min(1, limit / (Math.hypot(dx, dy) || 1))
  return {
    anchor: undefined,
    frame: t,
    x: first.x + dx * k + sh.amplitude * shake(0),
    y: first.y + dy * k + sh.amplitude * shake(173),
    z: at(keys.z),
    zoom: clamp(at(keys.zoom), c.minZoom, c.maxZoom),
    rotation: clamp(at(keys.rotation) + sh.rotation * shake(619), -c.maxRotation, c.maxRotation),
    focus: c.focus.length ? { x: clamp(at(keys.fx), 0, 1), y: clamp(at(keys.fy), 0, 1) } : undefined
  }
}
export const evaluateCameraAtTime = (c: Camera, t: number, fps: number) =>
  evaluateCameraAtFrame(c, t * fps, fps)
type State = ReturnType<typeof evaluateCameraAtFrame>
export function calculateCameraProjection(c: Camera, state: State, frame: Size, plane?: Plane) {
  const focal = frame.width / (2 * Math.tan(radians(c.fov) / 2))
  const distance = plane ? plane.depth - state.z : 1
  const z = distance * focal
  const visible = !plane || (distance >= c.near && distance <= c.far)
  // Front-parallel billboards are authored at their resting depth.
  const scale = plane ? plane.depth / Math.max(c.near, distance) : 1
  const pan = plane ? (focal / Math.max(c.near * focal, z)) * plane.multiplier : 1
  const lens = plane ? Math.tan(radians(55) / 2) / Math.tan(radians(c.fov) / 2) : 1
  return { visible, focal, z, scale: scale * lens, pan: pan * lens }
}
export function calculateVisibleBounds(t: Transform, src: Size, frame: Size) {
  const g = geometry(t, src, frame)
  const corners = [
    { x: 0, y: 0 },
    { x: frame.width, y: 0 },
    { x: frame.width, y: frame.height },
    { x: 0, y: frame.height }
  ].map((p) => g.local(p))
  return {
    corners,
    covered: corners.every(
      (p) => p.x >= g.left - 1e-6 && p.x <= g.right + 1e-6 && p.y >= g.top - 1e-6 && p.y <= g.bottom + 1e-6
    )
  }
}
export function calculateSafeZoom(t: Transform, src: Size, frame: Size, margin = 0) {
  const g = geometry(t, src, frame),
    cs = Math.abs(Math.cos(g.angle)),
    sn = Math.abs(Math.sin(g.angle))
  const w = (frame.width * cs + frame.height * sn) * (1 + margin),
    h = (frame.width * sn + frame.height * cs) * (1 + margin)
  return { scale: Math.max(w / Math.max(0.0001, g.width), h / Math.max(0.0001, g.height)), w, h }
}
export function cover(t: Transform, src: Size, frame: Size, margin: number) {
  const { scale, w, h } = calculateSafeZoom(t, src, frame, margin)
  const v = scale > 1 ? { ...t, scaleX: t.scaleX * scale, scaleY: t.scaleY * scale } : t
  const g = geometry(v, src, frame)
  const d = rotate({ x: g.center.x - frame.width / 2, y: g.center.y - frame.height / 2 }, -g.angle)
  const maxX = Math.max(0, (g.width - w) / 2),
    maxY = Math.max(0, (g.height - h) / 2)
  const delta = rotate({ x: clamp(d.x, -maxX, maxX) - d.x, y: clamp(d.y, -maxY, maxY) - d.y }, g.angle)
  return { ...v, x: v.x + delta.x, y: v.y + delta.y }
}
export function sourcePoint(t: Transform, src: Size, frame: Size, p: XY) {
  const g = geometry(t, src, frame)
  return g.world({ x: (p.x - 0.5) * g.w, y: (p.y - 0.5) * g.h })
}
export function inversePoint(t: Transform, src: Size, frame: Size, p: XY) {
  const g = geometry(t, src, frame),
    q = g.local(p)
  return { x: clamp(q.x / g.w + 0.5, 0, 1), y: clamp(q.y / g.h + 0.5, 0, 1) }
}
export function calculateCameraTransform(
  base: Transform,
  c: Camera,
  n: number,
  fps: number,
  src: Size,
  frame: Size,
  plane?: Plane
) {
  if (!c.enabled) return base
  const state = evaluateCameraAtFrame(c, n, fps)
  const projection = calculateCameraProjection(c, state, frame, plane)
  if (!projection.visible || plane?.visible === false) return { ...base, opacity: 0 }
  const t = { ...base }
  const background = !plane || c.layers.filter((p) => p.visible).at(-1)?.id === plane.id
  if (plane) {
    const g = geometry(t, src, frame)
    t.x += plane.x
    t.y += plane.y
    t.rotation += plane.rotation
    t.opacity *= plane.opacity
    t.scaleX *= plane.scale
    t.scaleY *= plane.scale
    t.anchorX += (plane.anchorX - 0.5) * g.w
    t.anchorY += (plane.anchorY - 0.5) * g.h
  }
  const layer = plane?.animation ? evaluateTransform(t, n, plane.animation, src) : t
  const bounds = geometry(layer, src, frame)
  const fill =
    c.fit === 'fill' && background
      ? Math.max(
          1,
          frame.width / Math.max(0.001, bounds.width),
          frame.height / Math.max(0.001, bounds.height)
        )
      : 1
  const qualityLimit = Math.min(
    1 / (Math.abs(bounds.sx * bounds.k) || 1),
    1 / (Math.abs(bounds.sy * bounds.k) || 1)
  )
  const zoom = c.quality ? Math.min(state.zoom, Math.max(1.035, (qualityLimit * 1.12) / fill)) : state.zoom
  const scale = fill * zoom * projection.scale
  const target = state.focus ? sourcePoint(layer, src, frame, state.focus) : center(frame)
  const translation = rotate(
    {
      x: (bounds.x - target.x) * scale - state.x * projection.pan * zoom,
      y: (bounds.y - target.y) * scale - state.y * projection.pan * zoom
    },
    radians(state.rotation)
  )
  if (state.anchor) {
    const pivot = {
      x: (state.anchor.x - 0.5) * bounds.w * bounds.sx,
      y: (state.anchor.y - 0.5) * bounds.h * bounds.sy
    }
    const moved = rotate({ x: pivot.x * zoom, y: pivot.y * zoom }, radians(state.rotation))
    translation.x += pivot.x - moved.x
    translation.y += pivot.y - moved.y
  }
  const projected = {
    ...layer,
    rotation: layer.rotation + state.rotation,
    scaleX: layer.scaleX * scale,
    scaleY: layer.scaleY * scale,
    x: translation.x + c.targetX / c.targetZ - layer.anchorX,
    y: translation.y + c.targetY / c.targetZ - layer.anchorY
  }
  if (c.fit === 'fit' || !background || c.safe === 'allow') return projected
  if (c.safe === 'keep' && !calculateVisibleBounds(projected, src, frame).covered) return base
  if (c.safe === 'reduce') {
    const safe = calculateSafeZoom(projected, src, frame, c.overscan)
    if (safe.scale * zoom > c.maxZoom)
      return cover({ ...projected, rotation: layer.rotation }, src, frame, c.overscan)
  }
  return cover(projected, src, frame, c.overscan)
}
export function transforms(
  t: Transform,
  c: Camera | undefined,
  n: number,
  fps: number,
  src: Size,
  frame: Size,
  plane?: Plane,
  preview = false
) {
  if (!c?.enabled) return [t]
  const b = c.blur
  const count =
    !b.enabled || !b.strength || !b.shutter || (preview && b.preview === 'off')
      ? 1
      : preview && b.preview === 'draft'
        ? Math.min(3, b.samples)
        : b.samples
  const list: Transform[] = []
  for (let i = 0; i < count; i++) {
    const dt = (((i + 0.5) / count - 0.5) * b.strength * b.shutter) / 360
    list.push(calculateCameraTransform(t, c, Math.max(0, n + dt), fps, src, frame, plane))
  }
  return list
}
export function planesFor(c: TimelineClip) {
  const cam = c.camera
  if (!cam?.enabled || !cam.layers.length) return [{ clip: c, plane: undefined }]
  return cam.layers
    .filter((l) => l.visible)
    .map((plane) => ({
      clip: { ...c, id: c.id + '#' + plane.id, assetId: plane.assetId } as TimelineClip,
      plane
    }))
}
