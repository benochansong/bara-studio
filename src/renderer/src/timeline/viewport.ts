import {
  contentLength,
  type FrameRate,
  type Sequence,
  type TimelineClip,
  type TimelineTrack
} from '../../../shared/project'
import { fps, clamp } from '../features/time'
export const frameToPixel = (frame: number, px: number) => frame * px
export const pixelToFrame = (x: number, px: number, scroll = 0, header = 0) =>
  Math.max(0, Math.round((x + scroll - header) / px))
export const secondsToPixel = (s: number, r: FrameRate, px: number) => s * fps(r) * px
export const pixelToSeconds = (x: number, r: FrameRate, px: number) => x / px / fps(r)
export const anchoredScroll = (frame: number, x: number, px: number) => Math.max(0, frame * px - x)
export const pixelsPerFrame = (width: number, end: number, zoom: number) =>
  Math.min(160, 30000000 / end, (Math.max(8, width - 1) * zoom) / 100 / end)
export const defaultHeight = (track: TimelineTrack) => (track.kind === 'video' ? 72 : 56)
export function rowsFor(tracks: TimelineTrack[], heights: Record<string, number>, collapsed: string[]) {
  let y = 0,
    v = tracks.filter((t) => t.kind === 'video').length,
    a = 1
  return tracks.map((track, i) => {
    const top = y,
      height = collapsed.includes(track.id) ? 32 : heights[track.id] || defaultHeight(track)
    y += height
    return { track, top, height, bottom: y, index: i, label: track.kind === 'video' ? 'V' + v-- : 'A' + a++ }
  })
}
export type Row = ReturnType<typeof rowsFor>[number]
export const trackAt = (rows: Row[], y: number) => rows.find((r) => r.top <= y && r.bottom > y)?.track
function boundary<T>(list: T[], match: (item: T) => boolean) {
  let lo = 0,
    hi = list.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (match(list[mid])) hi = mid
    else lo = mid + 1
  }
  return lo
}
export function visibleRows(rows: Row[], y: number, h: number, margin = 450) {
  return rows.slice(
    boundary(rows, (r) => r.bottom >= y - margin),
    boundary(rows, (r) => r.top > y + h + margin)
  )
}
export class ClipIndex {
  readonly items: TimelineClip[]
  private ends: number[] = []
  constructor(clips: TimelineClip[]) {
    this.items = [...clips].sort((a, b) => a.startFrame - b.startFrame)
    for (const c of this.items)
      this.ends.push(Math.max(this.ends.at(-1) ?? 0, c.startFrame + c.durationFrames))
  }
  between(first: number, last: number) {
    let lo = 0,
      hi = this.items.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (this.ends[mid] <= first) lo = mid + 1
      else hi = mid
    }
    const result: TimelineClip[] = []
    for (let i = lo; i < this.items.length && this.items[i].startFrame < last; i++) {
      const c = this.items[i]
      if (c.startFrame + c.durationFrames > first) result.push(c)
    }
    return result
  }
}
export type Snap = {
  frame: number
  kind: 'snapIO' | 'snapMarker' | 'snapStart' | 'snapEnd' | 'snapWork' | 'playhead' | 'sequenceStart'
}
export function candidates(seq: Sequence, playhead?: number, exclude?: Set<string>) {
  const list: Snap[] = seq.markers.map((m) => ({ frame: m.frame, kind: 'snapMarker' }))
  if (playhead !== undefined) list.push({ frame: playhead, kind: 'playhead' })
  if (seq.workArea?.enabled)
    list.push(
      { frame: seq.workArea.startFrame, kind: 'snapWork' },
      { frame: seq.workArea.endFrameExclusive, kind: 'snapWork' }
    )
  list.push({ frame: 0, kind: 'sequenceStart' })
  for (const t of seq.tracks)
    for (const c of t.clips)
      if (!exclude?.has(c.id))
        list.push(
          { frame: c.startFrame, kind: 'snapStart' },
          { frame: c.startFrame + c.durationFrames, kind: 'snapEnd' }
        )
  return list.sort((a, b) => a.frame - b.frame).filter((v, i, arr) => !i || arr[i - 1].frame !== v.frame)
}
export function snapFrame(frame: number, points: Snap[], px: number, tolerance: number) {
  let lo = 0,
    hi = points.length
  while (lo < hi) {
    const m = (lo + hi) >>> 1
    if (points[m].frame < frame) lo = m + 1
    else hi = m
  }
  const nearest = [points[lo - 1], points[lo]]
    .filter(Boolean)
    .sort((a, b) => Math.abs(a.frame - frame) - Math.abs(b.frame - frame))[0]
  return nearest && Math.abs(frame - nearest.frame) * px <= tolerance ? nearest : null
}
const indexes = new WeakMap<TimelineClip[], ClipIndex>()
export function laneIndex(clips: TimelineClip[]) {
  let found = indexes.get(clips)
  if (!found) {
    found = new ClipIndex(clips)
    indexes.set(clips, found)
  }
  return found
}
const sets = new WeakMap<string[], Set<string>>()
export function selectedSet(ids: string[]) {
  let set = sets.get(ids)
  if (!set) {
    set = new Set(ids)
    sets.set(ids, set)
  }
  return set
}
function build(tracks: TimelineTrack[]) {
  const items: TimelineClip[] = [],
    positions = new Map<string, number>(),
    groups = new Map<string, string[]>(),
    usage = new Map<string, string[]>()
  for (const track of tracks)
    for (const clip of track.clips) {
      positions.set(clip.id, items.length)
      items.push(clip)
      if (clip.linkedGroupId) {
        const g = groups.get(clip.linkedGroupId) ?? []
        g.push(clip.id)
        groups.set(clip.linkedGroupId, g)
      }
      if (clip.assetId) {
        const u = usage.get(clip.assetId) ?? []
        u.push(clip.id)
        usage.set(clip.assetId, u)
      }
    }
  return { items, positions, groups, usage }
}
const directories = new WeakMap<TimelineTrack[], ReturnType<typeof build>>()
export function directory(seq: Sequence) {
  let d = directories.get(seq.tracks)
  if (!d) {
    d = build(seq.tracks)
    directories.set(seq.tracks, d)
  }
  return d
}
export function selectIds(
  seq: Sequence,
  id: string,
  old: string[],
  anchor: string | null,
  ctrl: boolean,
  shift: boolean,
  linked: boolean
) {
  const { items, positions } = directory(seq)
  const a = positions.get(anchor ?? ''),
    b = positions.get(id)
  const chosen =
    shift && a !== undefined && b !== undefined
      ? items.slice(Math.min(a, b), Math.max(a, b) + 1).map((c) => c.id)
      : [id]
  return expandSelection(seq, chosen, linked, ctrl ? old : [], ctrl && selectedSet(old).has(id))
}
export function expandSelection(
  seq: Sequence,
  chosen: string[],
  linked: boolean,
  old: string[] = [],
  remove = false
) {
  const { items, positions, groups } = directory(seq),
    expanded = new Set<number>(),
    result = new Set(old),
    seen = new Set<string>()
  for (const id of chosen) {
    const n = positions.get(id)
    if (n === undefined) continue
    expanded.add(n)
    const g = items[n].linkedGroupId
    if (linked && g && !seen.has(g)) {
      seen.add(g)
      for (const friend of groups.get(g) ?? []) expanded.add(positions.get(friend)!)
    }
  }
  for (const n of [...expanded].sort((a, b) => a - b)) {
    if (remove) result.delete(items[n].id)
    else result.add(items[n].id)
  }
  return [...result]
}
export const workZoom = (seq: Sequence) =>
  seq.workArea
    ? clamp(
        (100 * contentLength(seq)) / (seq.workArea.endFrameExclusive - seq.workArea.startFrame),
        100,
        2000000
      )
    : 100
