import { active, sequenceSettings, type Project } from '../project'
import { credit } from '../research/publish'
import { citation } from '../research/model'
import { titleClip } from '../titles/plan'
import { credits } from './plan'
export function overlay(p: Project, end = false) {
  const original = active(p),
    seq = structuredClone(original),
    track = seq.tracks.find((t) => t.id === 'V4'),
    rate = sequenceSettings(p).frameRate,
    fps = rate.num / rate.den
  if (!track || track.locked) throw Error('locked')
  let cursor = Math.max(0, ...seq.tracks.flatMap((t) => t.clips.map((c) => c.startFrame + c.durationFrames)))
  const list = credits(p)
  if (!list.length) throw Error('empty')
  for (const x of list) {
    const uses = end ? [{ start: cursor, length: Math.round(fps * 4) }] : x.uses
    for (const u of uses) {
      const text = [x.creator || x.title, x.provider].filter(Boolean).join(' · ')
      const frames = Math.min(u.length, Math.round(4 * fps))
      if (!text || frames < 2) continue
      if (
        track.clips.some((c) => c.startFrame < u.start + frames && c.startFrame + c.durationFrames > u.start)
      )
        throw Error('overlap')
      track.clips.push(
        titleClip(
          credit(
            citation.parse({ style: end ? 'Credits' : 'Documentary', length: 4 }),
            text.slice(0, 115),
            fps
          ),
          track.id,
          u.start,
          frames
        )
      )
      cursor += frames
    }
  }
  track.clips.sort((a, b) => a.startFrame - b.startFrame)
  return { ...p, sequences: p.sequences.map((s) => (s === original ? seq : s)) }
}
