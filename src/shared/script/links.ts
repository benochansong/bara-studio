import type { Doc } from './model'
import type { Draft } from '../tts/model'
// Only associate a contiguous, unambiguous set of narration lines with the current draft.
export function attachPlacement(d: Doc, voice: Draft) {
  if (!voice.placed || voice.pendingSplit || d.status !== 'approved' || !voice.segments.length) return
  const sentences = d.chapters.flatMap((c) => c.paragraphs.flatMap((p) => p.sentences))
  const offsets = sentences.flatMap((v, i) =>
    v.text === voice.segments[0].text && voice.segments.every((s, j) => sentences[i + j]?.text === s.text)
      ? [i]
      : []
  )
  if (offsets.length !== 1) return
  const stamps = new Map(voice.placed.timing.map((t) => [t.id, t]))
  const match = new Map(voice.segments.map((s, i) => [sentences[offsets[0] + i].id, stamps.get(s.id)]))
  for (const c of d.chapters)
    for (const p of c.paragraphs) {
      const linked = p.sentences.map((v) => match.get(v.id)).filter((x) => !!x)
      if (!linked.length) continue
      if (linked.length === p.sentences.length) {
        p.clips = []
        p.cues = []
      }
      p.clips = [...new Set([...p.clips, ...linked.flatMap((v) => (v.clip ? [v.clip] : []))])]
      p.cues = [...new Set([...p.cues, ...linked.flatMap((v) => (v.cue ? [v.cue] : []))])]
      for (const s of p.sentences) if (match.has(s.id)) s.stale = false
    }
}
