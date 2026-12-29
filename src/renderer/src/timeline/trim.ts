import { fitTitle } from './ranges'
import type { Project, TimelineClip as Clip } from '../../../shared/project'
import { active } from '../../../shared/project'
import { clamp, fps } from '../features/time'
import { bounds, portion, endOf } from './ranges'
import { indexFor } from './placement'
export type Edge = 'start' | 'end'
export type Point = { id: string; edge: Edge }
export type TrimKind = 'trim' | 'roll' | 'ripple' | 'slip' | 'slide'
export type Adjustment = { kind: TrimKind; points: Point[]; delta: number; linked: boolean }
export const edgeFrame = (c: Clip, e: Edge) => (e === 'start' ? c.startFrame : endOf(c))
export function handles(p: Project, c: Clip) {
  if (c.type === 'image' || c.type === 'text' || c.holdMode === 'insert')
    return { left: Infinity, right: Infinity }
  const { step, start, end, limit } = bounds(p, c)
  if (c.remap)
    return {
      left: c.remap.offset,
      right: ['ping', 'loop', 'freeze'].includes(c.remap.mode)
        ? Infinity
        : Math.max(
            0,
            (c.remap.keys.at(-1)?.frame ?? Math.round((end - start) / step / c.remap.rate)) -
              c.remap.offset -
              c.durationFrames
          )
    }
  return {
    left: Math.floor(start / step + 1e-7),
    right: Math.max(0, Math.floor((limit - end) / step + 1e-7))
  }
}
export function trimPreview(p: Project, op: Adjustment) {
  const { kind, delta, linked } = op,
    seq = active(p),
    { lanes, clips, groups } = indexFor(seq)
  if (!op.points.length || !Number.isSafeInteger(delta)) throw Error('invalidRange')
  const sides = new Map<string, { c: Clip; action: Edge | 'slide' | 'slip' }>()
  const ripple = kind === 'ripple'
  let low = -Infinity,
    high = Infinity
  const primary = clips.get(op.points[0].id)
  if (!primary) throw Error('missingSource')
  const pivot = edgeFrame(primary, op.points[0].edge)
  function add(c: Clip, action: Edge | 'slide' | 'slip') {
    const earlier = sides.get(c.id)
    if (earlier) {
      if (earlier.action !== action) throw Error('linkedConflict')
      return
    }
    if (seq.tracks.find((t) => t.id === c.trackId)?.locked) throw Error('trackLocked')
    sides.set(c.id, { c, action })
    const h = handles(p, c)
    const a = c.startFrame,
      b = endOf(c)
    const lane = lanes.get(c.trackId)!
    if (action === 'slip') {
      if (c.type === 'image' || c.type === 'text' || c.holdSeconds !== undefined) throw Error('noSlip')
      const ratio = (c.playbackRate ?? 1) / (primary!.playbackRate ?? 1)
      if (c.remap) {
        const b = bounds(p, c)
        h.left = Math.floor(b.start / b.step)
        h.right = Math.floor((b.limit - b.end) / b.step)
      }
      low = Math.max(low, -Math.floor(h.left * ratio))
      high = Math.min(high, Math.floor(h.right * ratio))
    } else if (action === 'start') {
      low = Math.max(low, -h.left)
      high = Math.min(high, c.durationFrames - 1)
      if (!ripple) low = Math.max(low, -a)
      if (kind === 'trim') {
        const laneClips = lane.items,
          i = laneClips.indexOf(c)
        if (i > 0) low = Math.max(low, endOf(laneClips[i - 1]) - a)
      }
    } else if (action === 'end') {
      low = Math.max(low, 1 - c.durationFrames)
      high = Math.min(high, h.right)
      if (kind === 'trim') {
        const next = lane.items[lane.items.indexOf(c) + 1]
        if (next) high = Math.min(high, next.startFrame - b)
      }
    }
    if (ripple && (edgeFrame(c, op.points[0].edge) !== pivot || action !== op.points[0].edge))
      throw Error('linkedConflict')
  }
  for (const point of op.points) {
    const x = clips.get(point.id)
    if (!x) throw Error('missingSource')
    const members = linked && x.linkedGroupId ? groups.get(x.linkedGroupId)! : [x]
    for (const c of members) {
      const lane = lanes.get(c.trackId)!,
        i = lane.items.indexOf(c)
      const left = lane.items[i - 1],
        right = lane.items[i + 1]
      add(c, kind === 'slide' || kind === 'slip' ? kind : point.edge)
      if (kind === 'slide' || (kind === 'roll' && point.edge === 'start')) {
        if (!left || endOf(left) !== c.startFrame) throw Error('adjacentRequired')
        add(left, 'end')
      }
      if (kind === 'slide' || (kind === 'roll' && point.edge === 'end')) {
        if (!right || endOf(c) !== right.startFrame) throw Error('adjacentRequired')
        add(right, 'start')
      }
    }
  }
  if (linked)
    for (const { c } of sides.values())
      if (c.linkedGroupId) {
        const g = groups.get(c.linkedGroupId)!
        if (g.length < 2 || g.some((m) => !sides.has(m.id))) throw Error('linkedConflict')
      }
  const d = clamp(delta, low, high),
    changes = new Map<string, Clip>()
  for (const { c, action } of sides.values()) {
    const start = c.startFrame,
      end = endOf(c)
    let v: Clip
    if (action === 'slide') v = { ...c, startFrame: start + d }
    else if (action === 'slip') {
      const b = bounds(p, c),
        shift = d * bounds(p, primary).step
      const a = Math.max(0, b.start + shift),
        z = Math.min(b.limit, b.end + shift)
      if (z <= a || b.start + shift < -1e-7 || b.end + shift > b.limit + 1e-7) throw Error('sourceLimit')
      const first = Math.floor(a * fps(b.sr) + 1e-7)
      v = {
        ...c,
        sourceRate: b.sr,
        sourceSeconds: { start: a, end: z },
        sourceInFrame: first,
        sourceOutFrame: Math.max(first + 1, Math.ceil(z * fps(b.sr) - 1e-7))
      }
    } else
      v =
        action === 'start'
          ? portion(p, c, start + d, end, false, ripple ? start : start + d)
          : portion(p, c, start, end + d)
    if (action === 'start' || action === 'end') v = fitTitle(v)
    if (!linked && c.linkedGroupId && groups.get(c.linkedGroupId)!.some((m) => !sides.has(m.id))) {
      const offset = action === 'slide' ? d : action === 'slip' || (ripple && action === 'start') ? -d : 0
      if (offset) v.syncOffset = (c.syncOffset ?? 0) + offset
    }
    changes.set(c.id, v)
  }
  return { pivot, changes, delta: d, limited: d !== delta, handles: handles(p, primary) }
}
