import type { TimelineClip } from '../project'
import { clipTime } from '../time/mapping'
import { digest } from '../duck/model'
import { sampleAt, steady } from './vision'
import { clamp } from './schema'
export function clockKey(c: TimelineClip, fps: number) {
  return digest([
    c.sourceInFrame,
    c.sourceOutFrame,
    c.sourceSeconds,
    c.sourceRate,
    c.durationFrames,
    c.playbackRate,
    c.holdSeconds,
    c.remap,
    fps
  ])
}
// Source measurements survive a retime. Only rebuild the filtered timeline focus when the source clock changes.
export function cameraForClip(c: TimelineClip, fps: number) {
  const cam = c.camera,
    d = cam?.direction
  if (!cam || !d?.sourceClock || d.method !== 'Tracking' || d.sourceClock === clockKey(c, fps)) return cam
  const k = d.settings
  if (['Center', 'Fit', 'Blur'].includes(k.reframe)) return cam
  const subjects = d.subjects.filter(
    (s) => s.visible && (s.id === d.target || k.reframe === 'Group' || k.composition === 'Group')
  )
  if (!subjects.length) return cam
  const pos = (n: number) => {
    const time = clipTime(c, fps, n),
      rows = subjects.map((s) => ({ ...sampleAt(s, time), w: s.box.w, h: s.box.h }))
    return {
      x: clamp(
        (Math.min(...rows.map((r) => r.x - r.w / 2)) + Math.max(...rows.map((r) => r.x + r.w / 2))) / 2
      ),
      y: clamp(
        (Math.min(...rows.map((r) => r.y - r.h / 2)) + Math.max(...rows.map((r) => r.y + r.h / 2))) / 2
      )
    }
  }
  const last = c.durationFrames - 1,
    stride = Math.max(1, Math.round(fps / 12), Math.ceil(last / 4000)),
    map = new Map<number, { frame: number; x: number; y: number }>()
  let prev = pos(0)
  for (let n = 0; n <= last; n = Math.min(last, n + stride)) {
    if (n)
      prev = steady(
        prev,
        pos(Math.min(last, n + Math.round(k.tracking.ahead * fps))),
        stride / fps,
        k.tracking
      )
    const frame = clamp(Math.round(cam.offset + cam.step * n), 0, cam.duration - 1)
    map.set(frame, { frame, ...prev })
    if (n === last) break
  }
  return { ...cam, focus: [...map.values()] }
}
