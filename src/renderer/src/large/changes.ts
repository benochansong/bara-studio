import type { History } from '../history/model'
import type { ChangeSet } from '../../../shared/large/recovery'
import type { Project } from '../../../shared/project'
export function changesSinceSave(p: Project, h: History, revision: number): ChangeSet {
  const pivot = h.savedId === h.baseId ? 0 : h.entries.findIndex((e) => e.afterId === h.savedId) + 1
  let full = !h.savedId || (!pivot && h.savedId !== h.baseId)
  const dirty = new Set<string>(),
    sequences = new Set<string>(),
    ranges = new Map<string, [string, number, number]>()
  if (Math.abs(h.cursor - pivot) > 64) full = true
  if (!full)
    for (const e of h.entries.slice(Math.min(pivot, h.cursor), Math.max(pivot, h.cursor))) {
      const wanted = new Set(e.clips)
      for (const id of [...e.tracks, ...e.clips, ...e.assets]) dirty.add(id)
      const before = new Map(e.before.sequences.map((s) => [s.id, s]))
      for (const seq of e.after.sequences) if (seq !== before.get(seq.id)) sequences.add(seq.id)
      for (const seq of e.before.sequences)
        if (!e.after.sequences.some((s) => s.id === seq.id)) sequences.add(seq.id)
      if (!wanted.size) full = true
      if (full || dirty.size > 50000 || sequences.size > 128) {
        full = true
        break
      }
      for (const doc of [e.before, e.after])
        for (const s of doc.sequences) {
          if (!sequences.has(s.id)) continue
          for (const t of s.tracks)
            for (const c of t.clips)
              if (wanted.has(c.id)) {
                const r = ranges.get(s.id) ?? [s.id, c.startFrame, 0]
                r[1] = Math.min(r[1], c.startFrame)
                r[2] = Math.max(r[2], c.startFrame + c.durationFrames)
                ranges.set(s.id, r)
              }
        }
    }
  return {
    revision,
    state: h.currentId,
    last: h.savedId,
    full,
    dirtySequences: full ? p.sequences.map((s) => s.id) : [...sequences],
    dirtyEntities: full ? [] : [...dirty],
    dirtyRanges: full ? [] : [...ranges.values()]
  }
}
