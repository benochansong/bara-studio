import {
  active,
  type Project,
  type Sequence,
  type TimelineClip as Clip,
  type TimelineTrack as Track
} from '../../../shared/project'
import { endOf, portion, subtract, uniqueGroup } from './ranges'
export type Span = [number, number]
export function union(list: Span[]) {
  const result: Span[] = []
  for (const [a, b] of [...list].sort((x, y) => x[0] - y[0])) {
    if (a < 0 || a >= b || !Number.isSafeInteger(a) || !Number.isSafeInteger(b)) throw Error('invalidRange')
    const last = result.at(-1)
    if (last && a <= last[1]) last[1] = Math.max(last[1], b)
    else result.push([a, b])
  }
  return result
}
export function gaps(seq: Sequence, id?: string) {
  const spans: Span[] = []
  for (const t of seq.tracks)
    if (!id || t.id === id) for (const c of t.clips) spans.push([c.startFrame, endOf(c)])
  let last = 0
  const found: Span[] = []
  for (const [a, b] of union(spans)) {
    if (a > last) found.push([last, a])
    last = b
  }
  return found
}
export type Replacements = Map<string, Clip[]>
export function syncScope(seq: Sequence, targets: Set<string>) {
  return new Set(seq.tracks.filter((t) => targets.has(t.id) || t.syncLock !== false).map((t) => t.id))
}
export function sliceTimeline(
  p: Project,
  changes: Replacements,
  scope: Set<string>,
  spans: Span[],
  close: boolean,
  insert = 0
) {
  const cuts = union(spans),
    groups = new Map<string, string>()
  const counts = [0]
  for (const [a, b] of cuts) counts.push(counts.at(-1)! + b - a)
  function before(frame: number) {
    let lo = 0,
      hi = cuts.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (cuts[mid][1] <= frame) lo = mid + 1
      else hi = mid
    }
    return lo
  }
  const extra = new Set<string>()
  for (const t of active(p).tracks) {
    if (!scope.has(t.id)) continue
    for (const c of t.clips) {
      if (changes.has(c.id) || !cuts.length || endOf(c) <= cuts[0][0]) continue
      const pos = before(c.startFrame),
        first = cuts[pos],
        offset = close ? counts[pos] : 0
      if (insert) {
        const at = cuts[0][0]
        if (c.startFrame >= at) changes.set(c.id, [{ ...c, startFrame: c.startFrame + insert }])
        else {
          const right = portion(p, c, at, endOf(c), true, at + insert)
          if (c.linkedGroupId) right.linkedGroupId = uniqueGroup(groups, c.linkedGroupId)
          changes.set(c.id, [portion(p, c, c.startFrame, at), right])
        }
      } else if (first && first[0] < endOf(c)) {
        let j = pos + 1
        while (j < cuts.length && cuts[j][0] < endOf(c)) j++
        const rest = subtract(p, c, cuts.slice(pos, j), groups)
        changes.set(
          c.id,
          close ? rest.map((m) => ({ ...m, startFrame: m.startFrame - counts[before(m.startFrame)] })) : rest
        )
        extra.add(c.id)
      } else if (offset) changes.set(c.id, [{ ...c, startFrame: c.startFrame - offset }])
    }
  }
  return extra
}
export function replaceOnTracks(tracks: Track[], changes: Replacements, added: Clip[]) {
  return tracks.map((t) => {
    const items = added.filter((c) => c.trackId === t.id)
    if (!items.length && !t.clips.some((c) => changes.has(c.id))) return t
    if (t.locked) throw Error('trackLocked')
    return { ...t, clips: [...t.clips.flatMap((c) => changes.get(c.id) ?? [c]), ...items] }
  })
}
