import { active, sequenceSettings } from '../project'
import { sampleToFrame } from '../audio/clock'
import type { RenderInput, RenderItem } from '../render'
import { overlap } from '../subtitles/timing'

// Structural checks are advisory. A deliberately blank background or silent scene is valid.
export function continuity(input: RenderInput, video: RenderItem[], audio: RenderItem[]) {
  const { project, range, output } = input,
    seq = active(project),
    warnings: string[] = []
  const add = (code: string, frame: number) => {
    if (frame < range.start || frame >= range.end || warnings.length >= 100) return
    warnings.push(code + '|#' + frame + '||' + frame)
  }
  let head = range.start
  for (const v of video.filter((v) => v.clip.type !== 'text').sort((a, b) => a.start - b.start)) {
    if (v.start > head) add('pictureGap', head)
    head = Math.max(head, v.end)
  }
  if (head < range.end) add('pictureGap', head)
  const sources = new Map(audio.map((a) => [a.clip.id, a]))
  const rate = sequenceSettings(project).frameRate
  if (output.audio !== 'none') {
    for (const a of seq.narration?.placed?.timing ?? []) {
      if (!a.clip) continue
      const first = (seq.narration?.placed?.origin ?? 0) + Math.round(sampleToFrame(a.start, rate, 48000))
      const found = sources.get(a.clip)
      if (!found || (!input.includeMuted && found.track.muted)) add('voiceGap', first)
      else if (Math.abs(first - found.clip.startFrame) > 1) add('voiceShift', first)
    }
  }
  if (seq.captions && seq.captions.mode !== 'off') {
    const ids = new Set<string>()
    for (const t of seq.captions.tracks) {
      if (!t.enabled || !t.export) continue
      const hits = t.allowOverlap ? new Set<string>() : overlap(t)
      for (const c of t.cues) {
        if (c.disabled) continue
        if (!c.text.trim()) add('captionGap', c.startFrame)
        else ids.add(c.id)
        if (hits.has(c.id)) add('captionCollision', c.startFrame)
        const p = c.position
        if (p && (p.x < t.safe.left || p.x > 1 - t.safe.right || p.y < t.safe.top || p.y > 1 - t.safe.bottom))
          add('captionBounds', c.startFrame)
      }
    }
    for (const scene of seq.sync?.scenes ?? [])
      if (scene.subtitles.some((id) => !ids.has(id))) add('captionGap', scene.start)
  } else if (seq.sync && seq.sync.config.subtitle !== 'off' && !seq.captions) add('captionGap', range.start)
  return [...new Set(warnings)]
}
