import { active, sequenceSettings, type Project } from '../project'
import { fit } from '../storyboard/edit'
import { locked, indexLines, type Board } from '../storyboard/model'
import { analyze } from '../storyboard/source'
import { frame, fps } from '../subtitles/timing'
import { frameToSample } from '../audio/clock'
import type { Analysis } from '../storyboard/source'
// Convert absolute boundaries once. A split sentence keeps the relative position of the cut.
export function timingPlan(p: Project, b: Board, a: Analysis = analyze(p, b.settings)) {
  const original = indexLines(b),
    m = indexLines(a),
    clock = sequenceSettings(p),
    rate = clock.frameRate
  if (
    a.lines.length !== b.lines.length ||
    b.lines.some((v, i) => v.id !== a.lines[i]?.id || v.text !== a.lines[i].text)
  )
    throw Error('structure')
  const total = Math.round(a.end * fps(rate)),
    conflicts = new Set<string>()
  const changes = b.scenes.map((s, i) => {
    const [id, offset] = s.parts[0] ?? []
    const l = m.get(id)
    if (!l) throw Error('structure')
    const previous = original.get(id)!
    const boundary = (line: NonNullable<typeof l>) =>
      frame(line.start + (line.end - line.start) * (offset / Math.max(1, line.text.length)), rate)
    // Measured boards may start the picture before the words (e.g. a chapter title).
    const lead = previous.source === 'estimated' ? 0 : s.start - boundary(previous)
    const at = i === 0 ? 0 : boundary(l) + lead
    const delta = at - s.start
    return {
      id: s.id,
      at,
      delta,
      samples: frameToSample(at, rate, clock.sampleRate) - frameToSample(s.start, rate, clock.sampleRate)
    }
  })
  const tracks = active(p).tracks
  const scenes = b.scenes.map((s, i) => {
    const { at } = changes[i],
      end = changes[i + 1]?.at ?? total
    if (at === s.start && end === s.end) return s
    if (locked(b, s) || s.manual || s.shots.some((h) => h.manual)) conflicts.add(s.id)
    for (const t of tracks)
      if (
        t.locked &&
        t.clips.some(
          (c) =>
            c.startFrame < Math.max(end, s.end) && c.startFrame + c.durationFrames > Math.min(s.start, at)
        )
      )
        conflicts.add(t.id)
    return fit(s, at, end - at)
  })
  const board: Board = {
    ...b,
    scenes,
    total,
    sourceRevision: a.sourceRevision,
    revision: b.revision + 1,
    lines: a.lines,
    warnings: [...a.warnings]
  }
  return {
    board,
    changes,
    conflicts: [...conflicts],
    estimated: a.lines.some((l) => l.source === 'estimated')
  }
}
