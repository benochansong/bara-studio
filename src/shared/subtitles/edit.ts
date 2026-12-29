import { active, sequenceSettings, type Project, type FrameRate } from '../project'
import { type Cue, type Track, type Book, byTime, uuid } from './model'
import { overlap, retime } from './timing'
export function patchTrack(b: Book, t: Track) {
  return { ...b, tracks: b.tracks.map((v) => (v.id === t.id ? t : v)) }
}
export function duplicateTrack(t: Track, n: number): Track {
  const id = uuid()
  return {
    ...t,
    id,
    name: 'S' + n + ' · ' + t.language,
    locked: false,
    solo: false,
    export: false,
    visible: false,
    cues: t.cues.map((c) => ({ ...c, id: uuid(), trackId: id, linkedCueIds: undefined, audioId: undefined }))
  }
}
export function checkCollisions(b: Book, prev: Book) {
  for (const t of b.tracks) {
    const old = prev.tracks.find((v) => v.id === t.id)
    if (old?.cues === t.cues && old?.allowOverlap === t.allowOverlap) continue
    const bad = overlap(t)
    if (!bad.size) continue
    const before = old ? overlap(old) : new Set()
    if ([...bad].some((id) => !before.has(id))) throw Error('overlap')
  }
  return b
}
export function replaceCues(b: Book, updates: Cue[], remove: string[] = []) {
  const del = new Set(remove),
    map = new Map(updates.map((c) => [c.id, c]))
  return {
    ...b,
    tracks: b.tracks.map((t) => {
      if (
        t.locked ||
        (!del.size && !t.cues.some((c) => map.has(c.id)) && !updates.some((c) => c.trackId === t.id))
      )
        return t
      const cues: Cue[] = []
      for (const c of t.cues) {
        const next = map.get(c.id)
        map.delete(c.id)
        if (c.locked) {
          cues.push(c)
          continue
        }
        if (!del.has(c.id)) {
          const v = next ?? c
          cues.push(
            del.size && v.linkedCueIds
              ? { ...v, linkedCueIds: v.linkedCueIds.filter((id) => !del.has(id)) }
              : v
          )
        }
      }
      for (const c of map.values()) if (c.trackId === t.id) cues.push(c)
      return { ...t, cues: cues.sort(byTime) }
    })
  }
}
export function timingEdit(b: Book, r: FrameRate, list: Cue[], linked = true) {
  const updates = new Map(list.map((c) => [c.id, c]))
  if (linked) {
    const all = new Map(b.tracks.flatMap((t) => t.cues.map((c) => [c.id, { c, t }] as const)))
    for (const a of list) {
      const prev = all.get(a.id)?.c
      if (!prev || (prev.startFrame === a.startFrame && prev.endFrame === a.endFrame)) continue
      for (const id of prev.linkedCueIds ?? []) {
        const match = all.get(id)
        if (!match || updates.has(id) || match.t.locked || match.c.locked) continue
        const map = (n: number) =>
          a.startFrame +
          Math.round(
            ((n - prev.startFrame) * (a.endFrame - a.startFrame)) / (prev.endFrame - prev.startFrame)
          )
        updates.set(id, retime(match.c, r, map(match.c.startFrame), map(match.c.endFrame)))
      }
    }
  }
  return checkCollisions(replaceCues(b, [...updates.values()]), b)
}
export function followAudio(p: Project, q: Project) {
  const s = active(p),
    next = active(q),
    b = s.captions
  if (!b || s.id !== next.id || next.captions !== b || next.tracks === s.tracks) return q
  const starts = (list: typeof s.tracks) =>
    new Map(
      list.filter((t) => t.kind === 'audio').flatMap((t) => t.clips.map((c) => [c.id, c.startFrame] as const))
    )
  const before = starts(s.tracks),
    after = starts(next.tracks)
  const changes: Cue[] = []
  for (const t of b.tracks)
    if (!t.locked)
      for (const c of t.cues) {
        if (c.locked || !c.audioId || !before.has(c.audioId) || !after.has(c.audioId)) continue
        const delta = after.get(c.audioId)! - before.get(c.audioId)!
        if (delta)
          changes.push(retime(c, sequenceSettings(q).frameRate, c.startFrame + delta, c.endFrame + delta))
      }
  if (!changes.length) return q
  const updated = timingEdit(b, sequenceSettings(q).frameRate, changes)
  return { ...q, sequences: q.sequences.map((v) => (v === next ? { ...v, captions: updated } : v)) }
}
