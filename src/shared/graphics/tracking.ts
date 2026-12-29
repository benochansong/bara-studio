import { animationFrame, clipTime } from '../time/mapping'
import { evaluateTransform, type Size } from '../geometry'
import { cameraForClip } from '../cinematic/clock'
import { sampleAt } from '../cinematic/vision'
import { sourcePoint, calculateCameraTransform } from '../camera/optics'
import type { Link } from '../titles/renderer'
import { clamp, type GraphicDocument, type Layer } from './model'
export function locate(d: GraphicDocument, space: Layer['space'], frame: number, size: Size, ref?: Link) {
  let p = d.target,
    alpha = 1,
    lost = false
  if (space === 'screen' || !ref) return { ...p, alpha: space === 'screen' ? 1 : 0, lost: space !== 'screen' }
  const c = ref.clip,
    n = clamp(frame - c.startFrame, 0, c.durationFrames - 1),
    fps = d.fps,
    cam = cameraForClip(c, fps)
  if (space === 'subject') {
    const s = cam?.direction?.subjects.find((v) => v.id === d.subject && v.visible)
    const t = clipTime(c, fps, n),
      a = s && sampleAt(s, t)
    if (a && a.confidence >= 0.45) p = a
    else {
      lost = true
      const last = s?.samples.findLast((v) => v.time <= t && v.confidence >= 0.45)
      if (d.loss === 'Hide' || d.loss === 'Reacquire') alpha = 0
      else if (d.loss !== 'Manual') {
        if (last) p = last
        if (d.loss === 'Fade') alpha = last ? clamp(1 - (t - last.time) * 3) : 0
      }
    }
  }
  const base = evaluateTransform(c.transform, animationFrame(c, fps, n), c.animation, ref.size)
  const tr = cam?.enabled
    ? calculateCameraTransform(base, cam, animationFrame(c, fps, n, true), fps, ref.size, size)
    : base
  const pos = sourcePoint(tr, ref.size, size, p)
  return { x: pos.x / size.width, y: pos.y / size.height, alpha, lost }
}
