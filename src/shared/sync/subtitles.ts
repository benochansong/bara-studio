import { digest } from '../duck/model'
import { frame, seconds, retime, validWords } from '../subtitles/timing'
import { freshTrack, emptyBook, makeCue, byTime, type Cue, type Word } from '../subtitles/model'
import { segment, profile } from '../subtitles/segment'
import { highlightDefaults } from '../subtitles/styles'
import { stable, type Block, type Line } from './model'
import { overlap, type Draft } from './draft'
// Sync creates a single cue per narration line. Its default style allows two rows.
// If the segmenter proposes more rows, balance a single break and let the renderer fit.
export function syncBreaks(text: string, chars: number) {
  const parts = segment(text, { ...profile(), chars, lines: 8, sentence: false })
  if (parts.length <= 1 && (parts[0]?.breaks.length ?? 0) <= 1) return parts[0]?.breaks
  const mid = text.length / 2
  const spaces = Array.from(text.matchAll(/\s+(?=\S)/gu), (m) => m.index + m[0].length).filter(
    (n) => n < text.length && n > 0
  )
  if (!spaces.length) return []
  return [spaces.reduce((best, n) => (Math.abs(mid - n) < Math.abs(mid - best) ? n : best))]
}
function align(a: Line, text: string, hz: number, id: string) {
  const words: Word[] = []
  let pos = 0,
    end = 0
  for (const w of a.words) {
    const name = w.text.trim().replace(/[.!?,。！？]$/, '')
    if (!name || w.start < end) continue
    const index = text.toLowerCase().indexOf(name.toLowerCase(), pos)
    if (index < 0) continue
    pos = index + name.length
    end = w.end
    words.push({
      id: stable(id, index),
      text: text.slice(index, pos),
      startTime: w.start / hz,
      endTime: w.end / hz,
      characterStart: index,
      characterEnd: pos,
      confidence: w.confidence,
      timingSource: 'SpeechRecognition'
    })
  }
  return words
}
export function subtitles(d: Draft, blocks: Block[], total: number) {
  const { c, s, clock } = d,
    r = clock.frameRate,
    hz = clock.sampleRate
  if (c.subtitle === 'off') return
  const book = (s.captions ??= emptyBook(s)),
    own = stable(s.id, 'captions', c.lang)
  let t = book.tracks.find((x) => x.id === own || x.id === d.priorTrack)
  if (c.subtitle !== 'new') t = book.tracks.find((a) => a.id === c.track) ?? book.tracks[0]
  if (!t) {
    const free = book.tracks.find((x) => x.languageCode === c.lang && !x.locked && !x.cues.length)
    if (free) t = free
    else {
      t = freshTrack(s.id, book.tracks.length + 1, c.lang, own)
      book.tracks.push(t)
    }
  }
  if (t.locked) {
    d.log('locked', 0, t.name, 'critical')
    return
  }
  const entries = blocks.flatMap((b) => b.lines.map((line) => ({ line, scene: b.scene })))
  const owned = new Map(d.owned.filter((x) => x.kind === 'cue').map((x) => [x.id, x]))
  const before = [...t.cues].sort(byTime),
    updated = new Set<string>(),
    pending: Cue[] = []
  for (const [i, { line: a, scene }] of entries.entries()) {
    if (!d.target.has(scene.id)) continue
    if (!a.display.trim()) {
      d.log('caption', scene.start, a.id, 'warning', scene.id)
      continue
    }
    const first = Math.round((a.start / hz) * d.fps),
      last = Math.round((a.end / hz) * d.fps),
      next = entries[i + 1]?.line
    let start = Math.max(0, frame(a.start / hz - c.lead / 1000, r)),
      end = Math.min(total, frame(a.end / hz + c.tail / 1000, r))
    if (next) end = Math.min(end, Math.round(((next.start + a.end) / 2 / hz) * d.fps))
    if (i) start = Math.max(start, Math.round(((entries[i - 1].line.end + a.start) / 2 / hz) * d.fps))
    end = Math.max(start + 1, end)
    if (end > total || end <= start || start < 0) {
      d.log('timing', first, a.id, 'critical', scene.id)
      continue
    }
    if (a.display.length / seconds(end - start, r) > 18)
      d.log('caption', start, a.display.slice(0, 45), 'warning', scene.id)
    if (start > first + 2 || end < last - 2)
      d.log('timing', start, String(Math.max(start - first, last - end)), 'warning', scene.id)
    const prior =
      c.subtitle === 'new'
        ? undefined
        : (before.find((x) => x.metadata?.identifier === a.id || x.id === a.id) ?? before[i])
    if (prior && owned.has(prior.id)) {
      const item = owned.get(prior.id)!
      if (item.hash !== digest(prior) || !d.target.has(item.scene)) {
        d.log('edited', start, prior.id, 'critical', scene.id)
        continue
      }
      d.owned = d.owned.filter((x) => x !== item)
    }
    if (prior && (prior.locked || updated.has(prior.id))) {
      d.log('locked', start, t.name, 'critical', scene.id)
      continue
    }
    if (!prior && c.subtitle === 'timing') {
      d.log('caption', start, a.id)
      continue
    }
    const text =
      prior && (c.subtitle === 'timing' || !prior.generated || prior.reviewed || !owned.has(prior.id))
        ? prior.text
        : a.display
    const id = prior?.id ?? stable(s.id, t.id, a.id)
    const raw: Cue =
      prior && text === prior.text
        ? retime(prior, r, start, end)
        : makeCue(
            t.id,
            text,
            start,
            end,
            a.source === 'tts'
              ? 'TTS'
              : a.source === 'estimated'
                ? 'Estimated'
                : a.source === 'caption'
                  ? 'Imported'
                  : 'SpeechRecognition'
          )
    // Retiming an unchanged caption must keep its saved layout, including older projects.
    const saved = d.previousCues.get(id)
    raw.id = id
    raw.generated = prior ? !!prior.generated : true
    raw.speakerId ??= a.speaker
    raw.metadata = {
      ...raw.metadata,
      identifier: a.id,
      origin: stable(s.id, 'sync'),
      lineBreaks:
        raw.metadata?.lineBreaks ??
        (saved?.text === text ? saved.metadata?.lineBreaks : undefined) ??
        syncBreaks(text, c.preset === 7 ? 12 : c.lang === 'ko' ? 20 : 38)
    }
    if (c.preset === 7) raw.styleId = 12
    const words = align(a, text, hz, id).filter(
      (w) => w.startTime >= seconds(start - 0.5, r) && w.endTime <= seconds(end + 0.5, r)
    )
    if (words.length) {
      raw.wordTimings = words
      raw.timingSource = 'SpeechRecognition'
    }
    if (c.highlight && words.length)
      raw.highlight = { ...highlightDefaults, mode: 'current', active: '#72e5cf' }
    if (!validWords(raw, r)) {
      raw.wordTimings = undefined
      raw.reviewWords = true
      d.log('timing', start, a.id)
    }
    updated.add(id)
    pending.push(raw)
    scene.subtitles.push(id)
    if (!prior || owned.has(prior.id)) d.remember(id, scene.id, 'cue', raw)
    d.ops.push({
      id,
      scene: scene.id,
      type: prior ? 'UpdateSubtitleTiming' : 'InsertSubtitle',
      track: t.name,
      at: start,
      length: end - start,
      before: prior?.startFrame
    })
  }
  const kept = before.filter((x) => !updated.has(x.id))
  for (const cue of pending)
    if (kept.some((x) => overlap(x.startFrame, x.endFrame, cue.startFrame, cue.endFrame)))
      d.log('overlap', cue.startFrame, t.name, 'critical')
  t.cues = [...kept, ...pending].sort(byTime)
  for (let i = 1; i < t.cues.length; i++)
    if (
      t.cues[i - 1].endFrame > t.cues[i].startFrame &&
      (updated.has(t.cues[i].id) || updated.has(t.cues[i - 1].id))
    )
      d.log('overlap', t.cues[i].startFrame, t.name, 'critical')
  for (const a of s.transcript?.speakers ?? [])
    if (!book.speakers.some((x) => x.id === a.id)) book.speakers.push(a)
}
