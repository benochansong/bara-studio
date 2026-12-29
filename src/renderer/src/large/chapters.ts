import { contentLength, type Sequence, type Marker } from '../../../shared/project'
import { byTime } from '../../../shared/subtitles/model'
export function chapterBounds(list: Marker[], end: number) {
  return [...list]
    .sort((a, b) => a.frame - b.frame)
    .map((c, i, all) => ({ ...c, durationFrames: Math.max(0, (all[i + 1]?.frame ?? end) - c.frame) }))
}
// Refuse ambiguous cross-boundary edits instead of detaching time-dependent structures.
export function exchange(s: Sequence, index: number) {
  const list = chapterBounds(s.chapters ?? [], contentLength(s)),
    a = list[index],
    b = list[index + 1]
  if (
    !a?.durationFrames ||
    !b?.durationFrames ||
    s.instances?.length ||
    s.adjustments?.length ||
    s.transitions?.length ||
    s.mixer ||
    s.mastering ||
    s.angles ||
    s.audioMarkers ||
    s.narration ||
    s.transcript ||
    s.sync ||
    s.ranking ||
    s.rhythm ||
    s.shorts ||
    s.autoMix ||
    s.workArea?.enabled
  )
    throw Error('invalidRange')
  const limit = b.frame + b.durationFrames
  function delta(start: number, end: number) {
    if (end <= a.frame || start >= limit) return 0
    if (start >= a.frame && end <= b.frame) return b.durationFrames
    if (start >= b.frame && end <= limit) return -a.durationFrames
    throw Error('linkedConflict')
  }
  const links = new Map<string, number>()
  const tracks = s.tracks.map((t) => {
    if (t.automation?.length || t.strip) throw Error('invalidRange')
    const clips = t.clips.map((c) => {
      const d = delta(c.startFrame, c.startFrame + c.durationFrames)
      if (c.linkedGroupId) {
        const key = c.linkedGroupId
        if (links.has(key) && links.get(key) !== d) throw Error('linkedConflict')
        links.set(key, d)
      }
      if (!d) return c
      if (t.locked || (c.type === 'audio' && c.audio.edit)) throw Error('trackLocked')
      return { ...c, startFrame: c.startFrame + d }
    })
    return { ...t, clips: clips.sort((a, b) => a.startFrame - b.startFrame) }
  })
  const captions = s.captions && {
    ...s.captions,
    tracks: s.captions.tracks.map((t) => ({
      ...t,
      cues: t.cues
        .map((c) => {
          const d = delta(c.startFrame, c.endFrame)
          if (!d) return c
          if (t.locked || c.wordTimings?.length) throw Error('trackLocked')
          return { ...c, startFrame: c.startFrame + d, endFrame: c.endFrame + d }
        })
        .sort(byTime)
    }))
  }
  const markers = s.markers
    .map((c) => ({ ...c, frame: c.frame + delta(c.frame, c.frame + (c.durationFrames || 1)) }))
    .sort((a, b) => a.frame - b.frame)
  const chapters = list
    .map((c) => ({ ...c, frame: c.frame + delta(c.frame, c.frame + c.durationFrames) }))
    .sort((a, b) => a.frame - b.frame)
  return { ...s, tracks, captions, markers, chapters }
}
