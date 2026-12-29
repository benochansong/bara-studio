import type { MediaAsset, TimelineClip } from '../project'
import type { Options, Point, Segment } from './schema'
import { rate, uid } from './schema'
import { createCamera } from '../camera/model'
export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(v, hi))
export function smooth(points: Point[], o: Options, fps: number) {
  let x = o.focusX,
    y = o.focusY,
    prev = 0
  return points.map((v, i) => {
    const ahead = points.slice(i, i + 5).find((p) => p.frame >= v.frame + o.ahead) ?? v
    const amount = i ? (1 - o.smooth) * o.strength : 1
    const max = i ? (o.speed * Math.max(0, v.frame - prev)) / fps : 1
    if (v.confidence > 0.25 && ahead.confidence > 0.25 && (i === 0 || v.frame - prev >= o.hold)) {
      const move = (d: number) => (Math.abs(d) < o.dead ? 0 : clamp(d * amount, -max, max))
      x += move(ahead.x - x)
      y += move(ahead.y - y)
      prev = v.frame
    }
    return { ...v, x, y }
  })
}
export function transform(
  c: TimelineClip,
  a: MediaAsset,
  x: Segment,
  o: Options,
  points: Point[],
  sourceFps: number
) {
  const { width: w, height: h } = o,
    aw = a.metadata.width || w,
    ah = a.metadata.height || h
  const fit = Math.min(w / aw, h / ah),
    dw = aw * fit,
    dh = ah * fit,
    fill = Math.max(w / dw, h / dh)
  const t = c.transform
  const scale = (f: number) => {
    t.scaleX = t.scaleY = 100 * clamp(f, 0.01, 20)
  }
  if (x.rank) {
    scale(Math.min((0.29 * w) / dw, (0.16 * h) / dh))
    t.x = 0.194 * w
    t.y = (o.graphicY - 0.084 - 0.5) * h
    return
  }
  const region = [...o.regions].sort(
    (a, b) => Number(b.locked) - Number(a.locked) || b.priority - a.priority
  )[0]
  const mode =
    o.layout === 'Auto'
      ? o.suspectBurn || (a.type === 'video' && !points.length && !region)
        ? 'Fit'
        : 'Subject'
      : o.layout
  if (
    ['Fit', 'Graphic', 'Split', 'Inset'].includes(mode) ||
    (['Face', 'Speaker'].includes(mode) && !region)
  ) {
    scale(mode === 'Inset' ? 0.78 : 1)
    t.y = (mode === 'Split' ? o.ratio - 0.5 : 0) * h * 0.32
    return
  }
  if (
    a.type === 'image' &&
    o.camera !== 13 &&
    mode === 'Subject' &&
    !region &&
    !points.length &&
    o.focusX === 0.5 &&
    o.focusY === 0.5 &&
    o.zoom === 1
  ) {
    const cam = createCamera(uid(), c.durationFrames)
    const last = cam.poses.at(-1)!
    if (o.camera === 5) cam.poses[0].zoom = 1.12
    else
      last.zoom = [1.045, 1.09, 1.03, 1.02, 1.13, 1, 1.16, 1.06, 1.03, 1.08, 1.14, 1.07, 1.05][o.camera] ?? 1
    if (o.camera === 7) last.y = 26
    c.camera = cam
    return
  }
  const z = fill * o.zoom
  scale(z)
  const px = (x: number) => clamp((0.5 - x) * dw * z, -(dw * z - w) / 2, (dw * z - w) / 2),
    py = (y: number) => clamp((0.5 - y) * dh * z, -(dh * z - h) / 2, (dh * z - h) / 2)
  const fx =
    mode === 'Group' && o.regions.length
      ? o.regions.reduce((n, p) => n + p.x, 0) / o.regions.length
      : (region?.x ?? o.focusX)
  t.x = px(mode === 'Center' ? 0.5 : fx)
  t.y = py(mode === 'Center' ? 0.5 : (region?.y ?? o.focusY))
  if (region?.locked || ['Center', 'Manual', 'Group', 'Face', 'Speaker'].includes(mode)) return
  const samples =
    mode === 'Pan'
      ? [
          { frame: x.from, x: 0.35, y: 0.5 },
          { frame: x.to - 1, x: 0.65, y: 0.5 }
        ]
      : points.filter((p) => p.frame >= x.from && p.frame < x.to)
  if (!samples.length) return
  const map = new Map(
    samples.map((p) => [
      clamp(Math.round(((p.frame - x.from) * rate(o)) / sourceFps), 0, c.durationFrames - 1),
      p
    ])
  )
  c.animation = {
    version: 1,
    channels: (['x', 'y'] as const).map((field) => ({
      field,
      id: uid(),
      enabled: true,
      keys: [...map].map(([frame, p]) => ({
        id: uid(),
        frame,
        value: field === 'x' ? px(p.x) : py(p.y),
        mode: 'ease-in-out'
      }))
    }))
  }
}
