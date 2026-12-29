import { active, sequenceSettings, type Project } from '../project'
import { freshTrack, makeCue, uuid, type Cue, type Word } from '../subtitles/model'
import { applySubtitlePlan, context, createSubtitlePlan } from '../subtitles/plan'
import { frame, seconds, time } from '../subtitles/timing'
import { segment } from '../subtitles/segment'
import { serialize, type Format } from '../subtitles/formats'
import { revision } from './transcript'
import { shown, type Transcript, type Segment } from './model'
const protect = (v: string, w: string) =>
  (/(?:\d[\d,.]*(?:[만억천년])?|RX|AI|BARA|첫|두|세|네|다섯)$/.test(v) &&
    /^(?:원|달러|kg|%|XT|\d+월|9070|반도체|STUDIO|번째)/i.test(w)) ||
  /^(?:은|는|을|를|에|로|와|과|입니다)[.!?]?$/.test(w)
function groups(s: Segment, t: Transcript) {
  const { config, mode } = t.caption,
    o = config.options
  const list: { start: number; end: number; text: string; words: Word[] }[] = []
  if (!s.words.length || s.edited != null || s.start !== s.rawStart || s.end !== s.rawEnd)
    return [{ text: shown(s), start: s.start, end: s.end, words: [] as Word[] }]
  for (const w of s.words) {
    const text = w.text.trim(),
      prev = list.at(-1),
      sep = /^\s/.test(w.text) ? ' ' : ''
    if (
      !prev ||
      (!protect(prev.text, text) &&
        (mode === 'word' ||
          ((mode === 'pause' || mode === 'custom' || mode === 'meaning') && w.start - prev.end > o.pause) ||
          (mode === 'meaning' && /[,，]$/.test(prev.text)) ||
          w.end - prev.start > (mode === 'fixed' ? config.fixed : o.max) ||
          prev.text.length + text.length + 1 > o.chars * o.lines))
    )
      list.push({ text: '', words: [], start: w.start, end: w.end })
    const row = list.at(-1)!
    if (row.text) row.text += sep
    const pos = row.text.length
    row.text += text
    row.end = w.end
    row.words.push({
      id: uuid(),
      text,
      startTime: w.start,
      endTime: w.end,
      confidence: w.confidence,
      characterStart: pos,
      characterEnd: row.text.length,
      timingSource: 'SpeechRecognition'
    })
  }
  return list
}
export function cues(p: Project, t: Transcript) {
  const r = sequenceSettings(p).frameRate,
    o = t.caption.config.options
  const end = frame(t.source.offset + t.duration, r)
  const list: Cue[] = []
  for (const s of t.segments) {
    for (const g of groups(s, t)) {
      const start = frame(g.start, r),
        last = frame(g.end, r),
        prev = list.at(-1)
      if (start >= end || (prev && start <= prev.startFrame)) throw Error('timing')
      if (prev && prev.endFrame > start) prev.endFrame = start
      const finish = Math.min(
        end,
        Math.max(start + 1, last, t.caption.mode === 'word' ? 0 : frame(g.start + o.min, r))
      )
      const c = makeCue('S1', g.text, start, finish, 'SpeechRecognition')
      c.metadata = {
        identifier: s.id,
        origin: t.id,
        lineBreaks: segment(g.text, { ...o, lines: 8, sentence: false }).flatMap((x) => x.breaks)
      }
      c.speakerId = s.speaker
      c.styleId = t.caption.style
      c.audioId = t.source.id
      c.original = { startMs: g.start * 1000, endMs: g.end * 1000, source: 'SpeechRecognition' }
      if (g.words.length) {
        c.wordTimings = g.words
        c.highlight = t.caption.highlight
      } else {
        c.reviewWords = !!s.words.length
        c.highlight = { ...t.caption.highlight, mode: 'off' }
      }
      list.push(c)
    }
  }
  return list
}
export function planCaptions(p: Project, t: Transcript, version: number) {
  if (p.id !== t.projectId || active(p).id !== t.sequenceId || revision(p, t.source) !== t.sourceRevision)
    throw Error('stale')
  const ctx = context(p, version),
    cfg = { ...t.caption.config },
    tracks = ctx.b.tracks
  const existing = tracks.find((x) => x.id === t.caption.target) ?? tracks[0]
  const fresh = !active(p).captions
  if (fresh && cfg.policy === 'new') cfg.policy = 'preserve'
  const target =
    fresh || cfg.policy === 'new'
      ? freshTrack(ctx.sequenceId, fresh ? 1 : tracks.length + 1, t.language || 'ko', fresh ? 'S1' : uuid())
      : existing
  if (!target || target.locked) throw Error('locked')
  let list = cues(p, t)
  if (cfg.policy === 'range') {
    if (!cfg.end || cfg.end <= cfg.start) throw Error('range')
    list = list.filter((c) => c.startFrame >= cfg.start && c.endFrame <= cfg.end)
  }
  if (cfg.policy === 'empty')
    list = list.filter(
      (c) => !target.cues.some((x) => c.startFrame < x.endFrame && c.endFrame > x.startFrame)
    )
  const plan = createSubtitlePlan(
    ctx,
    { ...target, labels: t.caption.labels, defaultStyleId: t.caption.style },
    list,
    cfg
  )
  if (list.some((c) => c.endFrame - c.startFrame < frame(cfg.options.min, ctx.r))) plan.warnings.push('short')
  if (list.some((c) => !c.wordTimings?.length)) plan.warnings.push('words')
  return { plan, recognitionResultId: t.id, sourceRevision: t.sourceRevision, updated: t.updated }
}
export function accept(p: Project, t: Transcript, preview: ReturnType<typeof planCaptions>, version: number) {
  if (
    t.id !== preview.recognitionResultId ||
    t.updated !== preview.updated ||
    preview.sourceRevision !== revision(p, t.source)
  )
    throw Error('stale')
  const b = applySubtitlePlan(context(p, version), preview.plan),
    s = active(p)
  for (const x of t.speakers) if (!b.speakers.some((a) => a.id === x.id)) b.speakers.push(x)
  const result = { ...t, caption: { ...t.caption, track: preview.plan.target.id } }
  return {
    ...p,
    sequences: p.sequences.map((a) => (a === s ? { ...a, captions: b, transcript: result } : a))
  }
}
export function exportText(
  p: Project,
  t: Transcript,
  format: Format,
  ids: string[],
  opt: { speaker: boolean; times: boolean; words: boolean; status: boolean; original: boolean }
) {
  const r = sequenceSettings(p).frameRate
  const rows = t.segments
    .filter((s) => !ids.length || ids.includes(s.id))
    .map((s) => ({
      id: s.id,
      ...(opt.times ? { start: s.start, end: s.end } : {}),
      ...(opt.speaker ? { speaker: t.speakers.find((a) => a.id === s.speaker)?.name ?? '' } : {}),
      text: opt.original ? s.text : shown(s),
      ...(opt.status ? { status: s.status } : {}),
      ...(opt.words ? { words: s.words } : {})
    }))
  if (!rows.length) throw Error('empty')
  if (format === 'json') return JSON.stringify({ segments: rows }, null, 2)
  if (format === 'csv') {
    const quote = (v: unknown) =>
      '"' +
      String(typeof v === 'object' ? JSON.stringify(v) : v)
        .replace(/^[=+@-]/, "'$&")
        .replaceAll('"', '""') +
      '"'
    return [Object.keys(rows[0]).join(','), ...rows.map((x) => Object.values(x).map(quote).join(','))].join(
      '\r\n'
    )
  }
  const label = (s: (typeof rows)[number]) => (s.speaker ? s.speaker + ' · ' : '') + s.text
  if (format === 'txt')
    return rows
      .map(
        (s) =>
          (s.start != null ? time(s.start * 1000) + '  ' : '') +
          label(s) +
          (s.status ? ' [' + s.status + ']' : '')
      )
      .join('\n')
  const track = freshTrack(t.sequenceId, 1, t.language || 'ko')
  track.cues = rows.map((x) => {
    const s = t.segments.find((a) => a.id === x.id)!,
      f = frame(s.start, r)
    return {
      ...makeCue(track.id, label(x), f, Math.max(f + 1, frame(s.end, r)), 'SpeechRecognition'),
      original: {
        startMs: Math.round(1000 * s.start),
        endMs: Math.round(1000 * s.end),
        source: 'SpeechRecognition' as const
      }
    }
  })
  return serialize(track, format, r)
}
export const durationOf = (p: Project, c: Cue) =>
  seconds(c.endFrame - c.startFrame, sequenceSettings(p).frameRate)
