import { z } from 'zod'
import {
  animation,
  empty,
  limit,
  uid,
  position,
  type Field,
  type Mode,
  type Animation,
  validRange
} from './model'
import { upsert, check, cloneMotion } from './commands'
import { baseValue } from './evaluate'
import { initialTransform, type TimelineClip } from '../project'
import type { Item } from '../transformTools'
export const names = [
  ['Fade In', '페이드 인'],
  ['Slide In Left', '왼쪽에서 등장'],
  ['Slide In Right', '오른쪽에서 등장'],
  ['Slide In Top', '위에서 등장'],
  ['Slide In Bottom', '아래에서 등장'],
  ['Zoom In Entrance', '확대 등장'],
  ['Pop In', '팝업 등장'],
  ['Rotate In', '회전 등장'],
  ['Fade Out', '페이드 아웃'],
  ['Slide Out Left', '왼쪽으로 퇴장'],
  ['Slide Out Right', '오른쪽으로 퇴장'],
  ['Slide Out Top', '위로 퇴장'],
  ['Slide Out Bottom', '아래로 퇴장'],
  ['Zoom Out Exit', '축소 퇴장'],
  ['Rotate Out', '회전 퇴장'],
  ['Gentle Pulse', '부드러운 맥동'],
  ['Scale Bounce', '크기 바운스'],
  ['Shake', '흔들기'],
  ['Quick Zoom', '빠른 확대'],
  ['Rotate Bounce', '회전 바운스'],
  ['Blink', '깜박임'],
  ['Opacity Pulse', '불투명도 맥동'],
  ['Slow Zoom In', '느린 확대'],
  ['Slow Zoom Out', '느린 축소'],
  ['Pan Left', '왼쪽 이동'],
  ['Pan Right', '오른쪽 이동'],
  ['Pan Up', '위로 이동'],
  ['Pan Down', '아래로 이동'],
  ['Horizontal Reveal', '가로 공개'],
  ['Vertical Reveal', '세로 공개']
] as const
const size = z.strictObject({ width: z.int().positive().max(65536), height: z.int().positive().max(65536) })
export const libraryEntry = z
  .strictObject({
    version: z.literal(1),
    id: z.string().min(1).max(128),
    name: z.string().trim().min(1).max(80),
    category: z.string().max(80),
    description: z.string().max(500),
    duration: z.int().positive().max(1e9),
    frame: size,
    src: size,
    data: animation
  })
  .refine((p) => validRange(p.data, p.duration) && p.data.channels.some((c) => c.keys.length))
export type Preset = z.infer<typeof libraryEntry>
const dimensions = ({ width, height }: Item['src']) => ({ width, height })
export function savePreset(v: Target, name: string, description = '', category = 'Custom') {
  return libraryEntry.parse({
    version: 1,
    id: uid(),
    name,
    description,
    category,
    duration: v.clip.durationFrames,
    src: dimensions(v.src),
    frame: dimensions(v.frame),
    data: v.clip.animation
  })
}
export type Target = Item & { clip: TimelineClip }
export type Options = {
  duration: number
  delay: number
  intensity: number
  direction: 1 | -1
  relative: boolean
  mode: Mode
  replace: boolean
}
export const defaults: Options = {
  duration: 45,
  delay: 0,
  intensity: 1,
  direction: 1,
  relative: true,
  mode: 'ease-in-out',
  replace: false
}
function make(v: Target, index: number, o: Options) {
  const a = empty(),
    t = o.relative ? v.clip.transform : initialTransform
  const d = o.direction,
    amount = o.intensity
  const base = (f: Field) => baseValue(t, f)
  function line(f: Field, values: number[], mode = o.mode) {
    if (values.length > o.duration) throw Error('animRange')
    values.forEach((val, i) =>
      upsert(
        a,
        f,
        o.delay + Math.round(((o.duration - 1) * i) / (values.length - 1)),
        base(f) + (val - base(f)) * amount,
        mode
      )
    )
  }
  function zoom(...p: number[]) {
    for (const f of ['scaleX', 'scaleY'] as const)
      line(
        f,
        p.map((x) => base(f) * x)
      )
  }
  function pan(j: number, exit = false, camera = false) {
    const f = j < 2 ? 'x' : 'y',
      size = j < 2 ? v.frame.width : v.frame.height
    const value = base(f) + size * (j % 2 ? 1 : -1) * d * (camera ? 0.08 : 1)
    line(f, exit ? [base(f), value] : [value, base(f)])
    if (camera) zoom(1.18, 1.18)
  }
  const alpha = base('opacity'),
    r = base('rotation')
  switch (index) {
    case 0:
      line('opacity', [0, alpha])
      break
    case 1:
    case 2:
    case 3:
    case 4:
      pan(index - 1)
      break
    case 5:
      zoom(0.3, 1)
      line('opacity', [0, alpha])
      break
    case 6:
      zoom(0.08, 1.15, 0.94, 1)
      break
    case 7:
      line('rotation', [r - 140 * d, r])
      line('opacity', [0, alpha])
      break
    case 8:
      line('opacity', [alpha, 0])
      break
    case 9:
    case 10:
    case 11:
    case 12:
      pan(index - 9, true)
      break
    case 13:
      zoom(1, 0.2)
      line('opacity', [alpha, 0])
      break
    case 14:
      line('rotation', [r, r + 140 * d])
      line('opacity', [alpha, 0])
      break
    case 15:
      zoom(1, 1.06, 1)
      break
    case 16:
      zoom(1, 1.26, 0.91, 1.06, 1)
      break
    case 17:
      line(
        'x',
        [0, -33, 28, -21, 16, -8, 0].map((x) => base('x') + x * d)
      )
      break
    case 18:
      zoom(1, 1.4, 1)
      break
    case 19:
      line(
        'rotation',
        [0, 23, -14, 8, 0].map((x) => r + x * d)
      )
      break
    case 20:
      line('opacity', [alpha, 0, alpha, 0, alpha], 'hold')
      break
    case 21:
      line('opacity', [alpha, alpha * 0.24, alpha])
      break
    case 22:
      zoom(1, 1.16)
      break
    case 23:
      zoom(1.16, 1)
      break
    case 24:
    case 25:
    case 26:
    case 27:
      pan(index - 24, true, true)
      break
    case 28:
    case 29: {
      const f = index === 28 ? (d === 1 ? 'right' : 'left') : d === 1 ? 'bottom' : 'top'
      line(f, [99, base(f)])
      break
    }
    default:
      throw Error('animConflict')
  }
  return a
}
function adapt(p: Preset, v: Target, o: Options) {
  const a = cloneMotion(p.data)
  for (const c of a.channels) {
    const f = c.field,
      horiz = f === 'x' || f === 'anchorX',
      anchor = f === 'anchorX' || f === 'anchorY',
      axis = horiz ? 'width' : 'height'
    const k = (s: Item['src'], r: Item['frame']) => Math.min(r.width / s.width, r.height / s.height)
    const ratio = anchor
      ? (k(v.src, v.frame) / k(p.src, p.frame)) * (o.relative ? v.src[axis] / p.src[axis] : 1)
      : position(f) && o.relative
        ? v.frame[axis] / p.frame[axis]
        : 1
    const factor = ratio * (position(f) || anchor ? o.direction : 1)
    const range = (o.duration - 1) / Math.max(1, p.duration - 1)
    for (const m of [...c.keys, ...(c.context ?? [])]) {
      m.frame = o.delay + Math.round(m.frame * range)
      const base = baseValue(v.clip.transform, f)
      m.value = limit(f, base + (m.value * factor - base) * o.intensity)
      if (m.incoming !== undefined) m.incoming *= factor * o.intensity
      if (m.outgoing !== undefined) m.outgoing *= factor * o.intensity
    }
    if (c.context) {
      const all = [...c.keys, ...c.context].sort((a, b) => a.frame - b.frame)
      c.keys = all.filter((m) => m.frame >= 0 && m.frame < v.clip.durationFrames)
      c.context = all.filter((m) => m.frame < 0 || m.frame >= v.clip.durationFrames)
    }
  }
  return a
}
export const planSchema = z.strictObject({
  id: z.string().min(1),
  targetClipId: z.string().min(1),
  presetId: z.string(),
  startFrame: z.int().nonnegative(),
  durationFrames: z.int().positive(),
  intensity: z.number().min(0).max(5),
  direction: z.union([z.literal(1), z.literal(-1)]),
  easing: z.string().max(40),
  channels: animation,
  replace: z.boolean(),
  warnings: z.array(z.string())
})
export type AnimationPlan = z.infer<typeof planSchema>
export function createAnimationPlan(v: Target, p: number | Preset, o: Options = defaults): AnimationPlan {
  const data = typeof p === 'number' ? make(v, p, o) : adapt(libraryEntry.parse(p), v, o)
  return planSchema.parse({
    id: uid(),
    targetClipId: v.id,
    presetId: typeof p === 'number' ? String(p) : p.id,
    startFrame: o.delay,
    durationFrames: o.duration,
    intensity: o.intensity,
    direction: o.direction,
    easing: o.mode,
    channels: data,
    replace: o.replace,
    warnings: []
  })
}
export function validateAnimationPlan(c: TimelineClip, plan: AnimationPlan) {
  const p = planSchema.parse(plan)
  if (p.targetClipId !== c.id || p.durationFrames + p.startFrame > c.durationFrames) throw Error('animRange')
  return check(p.channels, c.durationFrames)
}
export function previewAnimationPlan(c: TimelineClip, p: AnimationPlan) {
  const data = validateAnimationPlan(c, p)
  const out: Animation = structuredClone(c.animation ?? empty())
  if (data.spatial !== undefined) out.spatial = data.spatial
  for (const ch of data.channels) {
    const old = out.channels.find((a) => a.field === ch.field)
    if (old && !p.replace) {
      old.keys.push(...ch.keys)
      old.keys.sort((a, b) => a.frame - b.frame)
      old.enabled = ch.enabled
    } else out.channels = [...out.channels.filter((a) => a.field !== ch.field), ch]
  }
  return { ...c, animation: check(out, c.durationFrames) }
}
export const applyAnimationPlan = previewAnimationPlan
export function applyAnimationBatch(clips: TimelineClip[], plans: AnimationPlan[]) {
  const map = new Map(clips.map((c) => [c.id, c]))
  for (const p of plans) {
    const c = map.get(p.targetClipId)
    if (!c) throw Error('animRange')
    map.set(c.id, applyAnimationPlan(c, p))
  }
  return map
}
