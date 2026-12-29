import type { TimelineClip as Clip } from '../project'
import type { Grade } from '../color/model'
import { clipTime, range } from './mapping'
type Mask = NonNullable<Grade['mask']>
export type Sample = NonNullable<Mask['positions']>[number]
export function tracked(a: Sample[], time: number) {
  if (time <= a[0].time) return a[0]
  if (time >= a.at(-1)!.time) return a.at(-1)!
  let i = 0,
    j = a.length - 1
  while (j > i + 1) {
    const m = (i + j) >> 1
    if (a[m].time > time) j = m
    else i = m
  }
  const l = a[i],
    r = a[j],
    f = (time - l.time) / (r.time - l.time)
  return {
    time,
    x: l.x + (r.x - l.x) * f,
    y: l.y + (r.y - l.y) * f,
    w: l.w + (r.w - l.w) * f,
    h: l.h + (r.h - l.h) * f
  }
}
export function atSource(g: Grade, c: Clip, fps: number, n: number) {
  const a = g.mask
  if (!a || a.kind !== 'tracking' || !a.positions?.length) return g
  const t = clipTime(c, fps, n - c.startFrame)
  const { x, y, w, h } = tracked(a.positions, t)
  return { ...g, mask: { ...a, x, y, w, h, kind: 'rectangle' as const } }
}
export function reviewed(c: Clip, fps: number) {
  const b = range(c, fps)
  return (c.grades ?? []).every((g) => {
    const a = g.mask
    if (!g.enabled || a?.kind !== 'tracking') return true
    if (!a.positions?.length || !a.reviewed) return false
    return a.positions[0].time <= b.start + 1e-7 && a.positions.at(-1)!.time >= b.end - 1 / b.sr - 1e-7
  })
}
