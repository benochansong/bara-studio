import type { TimelineClip } from '../project'
import type { Size } from '../geometry'
import { evaluateTransform, baseValue } from '../animation/evaluate'
import { empty, fields, get } from '../animation/model'
import { upsert, check } from '../animation/commands'
import { calculateCameraTransform } from './optics'
// Sample only channels affected by the camera. Preserve independent alpha/crop/flip timing.
export function bakeCamera(clip: TimelineClip, src: Size, frame: Size, rate: number) {
  const c = clip.camera
  if (!c?.enabled || c.layers.length || c.blur.enabled || clip.durationFrames > 10000)
    throw Error('cameraInvalid')
  const a = structuredClone(clip.animation ?? empty())
  a.spatial = false
  const paths = fields.slice(0, 7)
  a.channels = a.channels.filter((q) => !paths.includes(q.field))
  for (let n = 0; n < clip.durationFrames; n++) {
    const v = evaluateTransform(clip.transform, n, clip.animation, src)
    const baked = calculateCameraTransform(v, c, n, rate, src, frame)
    for (const path of paths) {
      const value = baseValue(baked, path)
      const k = upsert(a, path, n, value)
      if (k.value !== value) throw Error('cameraInvalid')
    }
  }
  for (const path of paths) {
    const ch = get(a, path)!
    if (ch.keys.every((k) => k.value === baseValue(clip.transform, path)))
      a.channels = a.channels.filter((row) => row !== ch)
  }
  return { ...clip, camera: undefined, animation: check(a, clip.durationFrames) }
}
