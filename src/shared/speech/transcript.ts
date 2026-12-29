import { active, sequenceSettings, type Project } from '../project'
import { digest } from '../duck/model'
import { seconds } from '../subtitles/timing'
import {
  confidence,
  transcript,
  shown,
  preset,
  type Transcript,
  type Segment,
  type Options,
  type Source,
  type Result
} from './model'
export function revision(p: Project, q: Source) {
  const s = active(p)
  const tracks = s.tracks.filter((t) => t.kind === 'audio'),
    direct = ['media', 'voice', 'recording'].includes(q.kind)
  const ids = new Set(direct ? [q.id] : tracks.flatMap((t) => t.clips.map((c) => c.assetId)))
  const media = p.mediaAssets
    .filter((m) => ids.has(m.id))
    .map((m) => [m.id, m.modifiedAt, m.bytes, m.streams])
  return digest([
    media,
    sequenceSettings(p).sampleRate,
    p.id,
    s.id,
    q,
    sequenceSettings(p).frameRate,
    direct ? [] : [tracks, s.autoMix, s.mixer, ...(s.mastering ? [s.mastering] : [])]
  ])
}
const uuid = () => crypto.randomUUID()
export function recognize(p: Project, source: Source, options: Options, raw: Result): Transcript {
  const { parts, spans, ...rest } = raw,
    at = source.offset,
    now = new Date().toISOString(),
    s = active(p)
  const segments: Segment[] = []
  const sentences: Result['parts'] = []
  for (const r of parts) {
    if (!r.words.length) {
      sentences.push(r)
      continue
    }
    for (const w of r.words) {
      const prev = sentences.at(-1)
      if (
        !prev?.words.length ||
        /[.!?。！？]$/.test(prev.text) ||
        w.start - prev.end > 0.8 ||
        w.end - prev.start > 20
      )
        sentences.push({ ...r, text: w.text.trim(), words: [w], start: w.start, end: w.end })
      else {
        prev.text += w.text
        prev.words.push(w)
        prev.end = w.end
        if (prev.log !== r.log) {
          prev.log = null
          prev.silence = null
        }
      }
    }
  }
  for (const r of sentences) {
    const start = r.start + at,
      end = r.end + at
    const segment: Segment = {
      ...r,
      id: uuid(),
      locked: false,
      status: 'pending',
      start,
      end,
      rawStart: start,
      rawEnd: end,
      words: r.words.map((w) => ({ ...w, start: w.start + at, end: w.end + at }))
    }
    const prev = segments.at(-1)
    if (prev && prev.end > start + 0.00001) throw Error('timing')
    if ((confidence(segment) ?? 1) < 0.62 || (r.log ?? 0) < -1 || (r.silence ?? 0) > 0.6)
      segment.status = 'low'
    if (prev?.text === r.text) segment.status = 'repeat'
    segments.push(segment)
  }
  return transcript.parse({
    ...rest,
    source,
    projectId: p.id,
    sequenceId: s.id,
    versionTag: 1,
    id: uuid(),
    sourceRevision: revision(p, source),
    options,
    segments,
    spans: spans.map(([a, b]) => [a + at, b + at]),
    speakers: [],
    created: now,
    updated: now,
    provider: 'faster-whisper',
    caption: preset(raw.language),
    warnings: segments.length ? [] : ['silence']
  })
}
export function gaps(t: Transcript, limit = 1) {
  const result: number[][] = []
  let last = t.source.offset
  for (const [a, b] of [...t.spans, [t.source.offset + t.duration, t.source.offset + t.duration]]) {
    if (a - last >= limit) result.push([last, a])
    last = b
  }
  return result
}
export function update(t: Transcript, segments: Segment[]) {
  if (
    segments.some(
      (s, i) =>
        s.start >= s.end ||
        s.start < (segments[i - 1]?.end ?? t.source.offset) - 1e-6 ||
        s.end > t.duration + t.source.offset + 0.001 ||
        !shown(s).trim()
    )
  )
    throw Error('timing')
  return { ...t, segments, updated: new Date().toISOString() }
}
export function change(t: Transcript, ids: string[], fn: (s: Segment) => Segment | null) {
  const select = new Set(ids)
  return update(
    t,
    t.segments.flatMap((s) => {
      const next = !s.locked && select.has(s.id) ? fn(s) : s
      return next ? [next] : []
    })
  )
}
export function splice(t: Transcript, id: string, merge: boolean) {
  const a = [...t.segments],
    i = a.findIndex((x) => x.id === id),
    s = a[i],
    next = a[i + 1]
  if (!s || s.locked || (merge && (!next || next.locked))) throw Error('locked')
  if (merge)
    a.splice(i, 2, {
      ...s,
      text: s.text + ' ' + next.text,
      edited: shown(s) + ' ' + shown(next),
      words: [...s.words, ...next.words],
      end: next.end,
      rawEnd: next.rawEnd,
      status: 'review'
    })
  else {
    const k = Math.ceil(s.words.length / 2)
    if (!s.words[k] || s.edited) throw Error('words')
    const half = (b: boolean) => {
      const words = b ? s.words.slice(k) : s.words.slice(0, k),
        start = b ? words[0].start : s.start,
        end = b ? s.end : words.at(-1)!.end
      return {
        ...s,
        id: b ? uuid() : s.id,
        text: words
          .map((w) => w.text)
          .join('')
          .trim(),
        words,
        start,
        end,
        rawStart: start,
        rawEnd: end
      }
    }
    a.splice(i, 1, half(false), half(true))
  }
  return update(t, a)
}
export function patch(t: Transcript, id: string, replacement: Transcript) {
  const s = t.segments.find((s) => s.id === id)
  if (!s || s.locked || !replacement.segments.length) throw Error('stale')
  const rows = replacement.segments.map((x) => ({
    ...x,
    speaker: s.speaker,
    script: s.script,
    status: 'review' as const,
    end: Math.min(x.end, s.end)
  }))
  const spans = t.spans.flatMap(([a, b]) =>
    b <= s.start || a >= s.end
      ? [[a, b]]
      : [...(a < s.start ? [[a, s.start]] : []), ...(b > s.end ? [[s.end, b]] : [])]
  )
  return update(
    { ...t, spans: [...spans, ...replacement.spans].sort((a, b) => a[0] - b[0]) as Transcript['spans'] },
    t.segments.flatMap((x) => (x === s ? rows : [x]))
  )
}
export function references(p: Project, t: Transcript) {
  const d = active(p).narration
  if (t.script?.trim())
    return t.script
      .split(/\n+|(?<=[.!?。！？])\s+/)
      .filter(Boolean)
      .map((text, i) => ({
        id: String(i),
        text,
        display: text,
        spoken: text,
        time: undefined as number | undefined,
        take: undefined as string | undefined
      }))
  const origin = seconds(d?.placed?.origin ?? 0, sequenceSettings(p).frameRate)
  return (
    d?.segments.map((s) => {
      const stamp = d.placed?.timing.find((a) => a.id === s.id)
      return {
        id: s.id,
        text: s.text,
        display: s.reading?.display ?? s.text,
        spoken: s.reading?.spoken ?? s.spoken ?? s.text,
        time: stamp ? origin + stamp.start / 48000 : undefined,
        take: stamp?.take
      }
    }) ?? []
  )
}
