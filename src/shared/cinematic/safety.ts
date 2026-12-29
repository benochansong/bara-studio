import {
  calculateCameraTransform,
  calculateVisibleBounds,
  sourcePoint,
  evaluateCameraAtFrame
} from '../camera/optics'
import { sampleAt } from './vision'
import { clipTime } from '../time/mapping'
import type { Camera } from '../camera/model'
import type { Scene } from './analyze'
import type { Size } from '../geometry'
import type { Box, Direction } from './schema'
export type Risk =
  | 'edge'
  | 'crop'
  | 'face'
  | 'caption'
  | 'title'
  | 'speed'
  | 'roll'
  | 'zoom'
  | 'low'
  | 'lost'
  | 'repeat'
  | 'depth'
  | 'fit'
  | 'manual'
  | 'acceleration'
  | 'short'
  | 'missing'
  | 'locked'
  | 'range'
  | 'transition'
export type Warning = { code: Risk; frame: number; severity: 'Info' | 'Warning' | 'Error' }
export function projected(r: Scene, c: Camera, f: Size, fps: number, n: number, d: Direction = c.direction!) {
  const tr = calculateCameraTransform(r.c.transform, c, n, fps, r.src, f),
    time = clipTime(r.c, fps, n)
  const boxes = d.subjects
    .filter(
      (s) =>
        s.visible &&
        (s.id === d.target || d.settings.composition === 'Group' || d.settings.reframe === 'Group')
    )
    .map((s) => {
      const { x, y, confidence } = sampleAt(s, time)
      const corners = [-1, 1].flatMap((i) =>
        [-1, 1].map((j) => sourcePoint(tr, r.src, f, { x: x + (i * s.box.w) / 2, y: y + (j * s.box.h) / 2 }))
      )
      const xs = corners.map((p) => p.x / f.width),
        ys = corners.map((p) => p.y / f.height),
        left = Math.min(...xs),
        top = Math.min(...ys)
      return {
        id: s.id,
        face: s.category === 'Face',
        confidence,
        x: left,
        y: top,
        w: Math.max(...xs) - left,
        h: Math.max(...ys) - top
      }
    })
  return { tr, boxes }
}
const overlap = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
export function safety(r: Scene, c: Camera, f: Size, fps: number, previous?: Camera) {
  const map = new Map<Risk, Warning>(),
    d = c.direction!,
    k = d.settings
  const warn = (code: Risk, frame = 0, severity: Warning['severity'] = 'Warning') => {
    if (!map.has(code)) map.set(code, { code, frame, severity })
  }
  if (r.missing) warn('missing', 0, 'Error')
  if (r.locked) warn('locked', 0, 'Error')
  if (
    c.duration !== r.c.durationFrames ||
    d.startFrame !== r.c.startFrame ||
    d.endFrame !== d.startFrame + c.duration
  )
    warn('range', 0, 'Error')
  if (map.size) return Array.from(map.values())
  if (r.protected && !r.c.camera?.direction) warn('manual')
  if (c.fit === 'fit' && k.reframe === 'Fit') warn('fit', 0, 'Info')
  if (previous?.direction?.route === d.route && d.route) warn('repeat', 0, 'Info')
  if (r.transitions.length) warn('transition', 0, 'Info')
  if (d.confidence < 0.5) warn('low')
  if (d.depth && d.depth.strength * d.depth.limit > 0.68) warn('depth')
  if (c.duration / fps < 1 && d.route) warn('short')
  if (Math.max(f.width / r.src.width, f.height / r.src.height) > 1.15) warn('zoom', 0, 'Info')
  const step = Math.max(1, Math.ceil(c.duration / 6000))
  let last: ReturnType<typeof evaluateCameraAtFrame> | undefined,
    v = 0
  for (let n = 0; n < c.duration; n = Math.min(c.duration - 1, n + step)) {
    const { tr, boxes } = projected(r, c, f, fps, n)
    if (c.fit === 'fill' && !calculateVisibleBounds(tr, r.src, f).covered) warn('edge', n, 'Error')
    if (Math.abs(tr.rotation) > 6) warn('roll', n)
    for (const b of boxes) {
      if (b.confidence < 0.49) warn('lost', n)
      if (b.x < -0.002 || b.y < -0.002 || b.x + b.w > 1.002 || b.y + b.h > 1.002)
        warn(b.face ? 'face' : 'crop', n)
      if (r.cues.some((p) => overlap(b, { x: p.x - 0.39, y: p.y - 0.07, w: 0.78, h: 0.14 })))
        warn('caption', n)
      if (r.titles.some((p) => overlap(b, { x: p.x - p.w / 2, y: p.y - p.h / 2, w: p.w, h: p.h })))
        warn('title', n)
    }
    const at = evaluateCameraAtFrame(c, n, fps)
    if (last) {
      const speed =
        (Math.hypot(
          (at.x - last.x) / f.width,
          (at.y - last.y) / f.height,
          at.zoom - last.zoom,
          (at.focus?.x ?? 0.5) - (last.focus?.x ?? 0.5),
          (at.focus?.y ?? 0.5) - (last.focus?.y ?? 0.5)
        ) *
          fps) /
        step
      if (speed > k.tracking.speed * 1.05) warn('speed', n)
      if (n > step && (Math.abs(speed - v) * fps) / step > k.maxAcceleration) warn('acceleration', n)
      v = speed
    }
    last = at
    if (n === c.duration - 1) break
  }
  return Array.from(map.values())
}
export function graphicContext(r: Scene, c: Camera, f: Size, fps: number, n: number) {
  const d = c.direction!,
    { tr, boxes } = projected(r, c, f, fps, n),
    at = evaluateCameraAtFrame(c, n, fps),
    prev = evaluateCameraAtFrame(c, Math.max(0, n - 1), fps)
  const dx = at.x - prev.x,
    dy = at.y - prev.y
  const safe = { x: 0.08, y: 0.08, w: 0.84, h: 0.84 },
    available = [0.08, 0.57]
      .flatMap((x) => [0.12, 0.45].map((y) => ({ x, y, w: 0.35, h: 0.26 })))
      .filter(
        (b) =>
          !boxes.some((a) => overlap(a, b)) &&
          !r.titles.some((t) => overlap(b, { x: t.x - t.w / 2, y: t.y - t.h / 2, w: t.w, h: t.h }))
      )
  return {
    scene: d.sceneId,
    shot: d.shotId,
    transform: tr,
    path: c.poses,
    direction: { dx, dy },
    speed: Math.hypot(dx, dy) * fps,
    zoomSpeed: (at.zoom - prev.zoom) * fps,
    bounds: boxes,
    focus: at.focus,
    safe,
    available,
    captions: r.cues,
    intensity: d.settings.intensity,
    emotion: d.settings.emotion,
    duration: c.duration,
    depth: d.depth,
    transitions: r.transitions,
    project: (p: { x: number; y: number }, space: 'screen' | 'source') =>
      space === 'screen' ? { x: p.x * f.width, y: p.y * f.height } : sourcePoint(tr, r.src, f, p)
  }
}
