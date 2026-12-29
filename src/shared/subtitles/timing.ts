import type { FrameRate } from '../project'
import { clusters, revise, cutRuns } from '../titles/rich'
import { byTime, uuid, type Cue, type Track, type Word } from './model'
export const fps = (r: FrameRate) => r.num / r.den
export const seconds = (n: number, r: FrameRate) => (n * r.den) / r.num
export const frame = (s: number, r: FrameRate) => Math.round((s * r.num) / r.den)
export const fromMS = (ms: number, r: FrameRate) => Math.round((ms * r.num) / (1000 * r.den))
export const toMS = (n: number, r: FrameRate) => Math.round((n * r.den * 1000) / r.num)
export function sourceMS(c: Cue, r: FrameRate, last = false) {
  const old = last ? c.original?.endMs : c.original?.startMs,
    n = last ? c.endFrame : c.startFrame
  if (old !== undefined && fromMS(old, r) === n) return old
  if (
    last &&
    c.original &&
    c.startFrame === fromMS(c.original.startMs, r) &&
    n === c.startFrame + 1 &&
    fromMS(c.original.endMs, r) === c.startFrame
  )
    return c.original.endMs
  return toMS(n, r)
}
export function time(ms: number, sep = '.') {
  const pad = (n: number, size = 2) => String(Math.floor(n)).padStart(size, '0')
  ms = Math.round(ms)
  return (
    pad(ms / 3600000) + ':' + pad((ms / 60000) % 60) + ':' + pad((ms / 1000) % 60) + sep + pad(ms % 1000, 3)
  )
}
export function readTime(s: string) {
  const m = /^(?:(\d{1,5}):)?([0-5]?\d):([0-5]\d)[,.](\d{1,3})$/.exec(s.trim())
  if (!m) throw Error('timestamp')
  return ((Number(m[1] ?? 0) * 60 + Number(m[2])) * 60 + Number(m[3])) * 1000 + Number(m[4].padEnd(3, '0'))
}
export function amount(value: string, r: FrameRate, unit: string) {
  const v = value.trim()
  if (!v) throw Error('timestamp')
  const result =
    unit === 'ms'
      ? fromMS(+v, r)
      : unit === 's'
        ? frame(+v, r)
        : unit === 'tc'
          ? fromMS(readTime(v.replace(/^[-+]/, '')), r) * (v.startsWith('-') ? -1 : 1)
          : Number(v)
  if (!Number.isSafeInteger(result)) throw Error('timestamp')
  return result
}
export const tokens = (s: string) =>
  Array.from(s.matchAll(/\S+/gu), (m) => ({
    text: m[0],
    characterStart: m.index,
    characterEnd: m.index + m[0].length
  }))
export const weight = (s: string) =>
  Math.max(
    1,
    clusters(s.trim()).length +
      tokens(s).length * 0.55 +
      (s.match(/[.,?!，。！…]/gu)?.length ?? 0) * 2 +
      (s.match(/\d+/g)?.length ?? 0) * 1.2 +
      (s.match(/\n/g)?.length ?? 0) * 4
  )
export function estimateWords(c: Cue, r: FrameRate): Word[] {
  const list = tokens(c.text),
    weights = list.map((w) => weight(w.text)),
    total = weights.reduce((a, b) => a + b, 0)
  let sum = 0
  const at = () => seconds(c.startFrame + ((c.endFrame - c.startFrame) * sum) / total, r)
  return list.map((w, i) => {
    const startTime = at()
    sum += weights[i]
    return { ...w, startTime, endTime: at(), id: uuid(), timingSource: 'Estimated' }
  })
}
export function validWords(c: Cue, r: FrameRate) {
  let end = seconds(c.startFrame, r) - 0.5 / fps(r) - 1e-6,
    index = 0
  for (const w of c.wordTimings ?? []) {
    if (
      w.startTime < end - 1e-6 ||
      w.endTime <= w.startTime ||
      w.endTime > seconds(c.endFrame + 0.5, r) + 1e-6 ||
      w.characterStart < index ||
      c.text.slice(w.characterStart, w.characterEnd) !== w.text
    )
      return false
    end = w.endTime
    index = w.characterEnd
  }
  return true
}
export function reviseCue(c: Cue, text: string) {
  if (text === c.text) return c
  const old = c.wordTimings ?? []
  let pos = 0
  const wordTimings: Word[] = []
  for (const w of old) {
    const at = text.indexOf(w.text, pos)
    if (at < 0) continue
    wordTimings.push({ ...w, characterStart: at, characterEnd: at + w.text.length })
    pos = at + w.text.length
  }
  return {
    ...c,
    text,
    metadata: { ...c.metadata, lineBreaks: undefined },
    textRuns: revise(c.text, text, c.textRuns ?? []),
    reviewed: false,
    wordTimings,
    reviewWords: !!old.length || c.reviewWords,
    original: c.original ? { ...c.original, words: undefined } : undefined
  }
}
export function splitWord(w: Word, index: number) {
  const n = index - w.characterStart
  if (n <= 0 || index >= w.characterEnd || !clusters(w.text).some((g) => g.index === n)) throw Error('word')
  const middle = w.startTime + ((w.endTime - w.startTime) * n) / w.text.length
  return [
    {
      ...w,
      text: w.text.slice(0, n),
      characterEnd: index,
      endTime: middle,
      timingSource: 'Estimated' as const
    },
    {
      ...w,
      id: uuid(),
      text: w.text.slice(n),
      characterStart: index,
      startTime: middle,
      timingSource: 'Estimated' as const
    }
  ]
}
export function mergeWords(a: Word, b: Word, text: string): Word {
  if (!b || b.characterStart < a.characterEnd || b.startTime < a.endTime) throw Error('word')
  return {
    ...a,
    text: text.slice(a.characterStart, b.characterEnd),
    endTime: b.endTime,
    characterEnd: b.characterEnd,
    timingSource: 'Manual'
  }
}
export function retime(c: Cue, r: FrameRate, startFrame: number, endFrame: number): Cue {
  if (c.locked) throw Error('locked')
  if (
    startFrame < 0 ||
    endFrame <= startFrame ||
    !Number.isSafeInteger(startFrame) ||
    !Number.isSafeInteger(endFrame)
  )
    throw Error('timestamp')
  if (startFrame === c.startFrame && endFrame === c.endFrame) return c
  const map = (t: number) =>
    Math.max(
      0,
      seconds(startFrame, r) +
        ((t - seconds(c.startFrame, r)) * (endFrame - startFrame)) / (c.endFrame - c.startFrame)
    )
  const original = c.original ?? {
    startMs: toMS(c.startFrame, r),
    endMs: toMS(c.endFrame, r),
    source: c.timingSource,
    words: c.wordTimings
  }
  return {
    ...c,
    startFrame,
    endFrame,
    original,
    timingSource: 'Manual',
    wordTimings: c.wordTimings?.map((w) => ({ ...w, startTime: map(w.startTime), endTime: map(w.endTime) }))
  }
}
export function resetTime(c: Cue, r: FrameRate) {
  const a = c.original
  if (!a) return c
  const start = fromMS(a.startMs, r)
  const q = retime(c, r, start, Math.max(start + 1, fromMS(a.endMs, r)))
  return { ...q, timingSource: a.source, wordTimings: a.words ?? q.wordTimings }
}
export function sync(list: Cue[], r: FrameRate, start: number, end: number) {
  const from = Math.min(...list.map((c) => c.startFrame)),
    to = Math.max(...list.map((c) => c.endFrame))
  if (!list.length || to <= from || end <= start || start < 0) throw Error('timestamp')
  const map = (n: number) => start + Math.round(((n - from) * (end - start)) / (to - from))
  return list.map((c) => (c.locked ? c : retime(c, r, map(c.startFrame), map(c.endFrame))))
}
export function overlap(t: Track) {
  const ids = new Set<string>()
  if (t.allowOverlap) return ids
  let prev: Cue | undefined
  for (const c of [...t.cues].sort(byTime)) {
    if (c.disabled) continue
    if (prev && prev.endFrame > c.startFrame) {
      ids.add(prev.id)
      ids.add(c.id)
    }
    if (!prev || prev.endFrame < c.endFrame) prev = c
  }
  return ids
}
export function splitCue(c: Cue, r: FrameRate, at: number, cursor?: number): Cue[] {
  if (c.locked || at <= c.startFrame || at >= c.endFrame) throw Error('timestamp')
  const glyphs = clusters(c.text)
  const approx = (c.text.length * (at - c.startFrame)) / (c.endFrame - c.startFrame)
  const next = c.wordTimings?.find((w) => w.startTime >= seconds(at, r) - 0.001)?.characterStart
  const choices = glyphs.slice(1).map((g) => g.index)
  const target = cursor ?? (next || approx)
  const pos = choices.sort((a, b) => Math.abs(a - target) - Math.abs(b - target))[0]
  if (!pos) throw Error('split')
  const a: Cue = {
    ...c,
    text: c.text.slice(0, pos),
    metadata: { ...c.metadata, lineBreaks: undefined },
    textRuns: cutRuns(c.textRuns ?? [], 0, pos),
    endFrame: at,
    original: undefined,
    wordTimings: [],
    sourceCueId: c.sourceCueId ?? c.id
  }
  const b: Cue = {
    ...a,
    id: uuid(),
    text: c.text.slice(pos),
    textRuns: cutRuns(c.textRuns ?? [], pos, c.text.length),
    wordTimings: [],
    startFrame: at,
    endFrame: c.endFrame
  }
  const boundary = seconds(at, r)
  for (const w of c.wordTimings ?? []) {
    const parts = w.characterStart < pos && w.characterEnd > pos ? splitWord(w, pos) : [w]
    for (const sub of parts) {
      const left = sub.characterStart < pos,
        v = left ? a : b
      const startTime = left ? sub.startTime : Math.max(boundary, sub.startTime),
        endTime = left ? Math.min(boundary, sub.endTime) : sub.endTime
      if (startTime >= endTime) {
        v.reviewWords = true
        continue
      }
      if (startTime !== sub.startTime || endTime !== sub.endTime) v.reviewWords = true
      v.wordTimings!.push({
        ...sub,
        startTime,
        endTime,
        characterStart: sub.characterStart - (left ? 0 : pos),
        characterEnd: sub.characterEnd - (left ? 0 : pos)
      })
    }
  }
  return [a, b]
}
export function mergeCues(cues: Cue[], r: FrameRate, maxGap = 1) {
  const sorted = [...cues].sort(byTime)
  if (sorted.length < 2 || sorted.some((c) => c.locked)) throw Error('merge')
  return sorted.slice(1).reduce((a, b) => {
    if (
      a.trackId !== b.trackId ||
      a.speakerId !== b.speakerId ||
      a.language !== b.language ||
      a.styleId !== b.styleId ||
      JSON.stringify(a.styleOverrides) !== JSON.stringify(b.styleOverrides) ||
      a.endFrame > b.startFrame ||
      seconds(b.startFrame - a.endFrame, r) > maxGap
    )
      throw Error('merge')
    const same = a.sourceCueId && a.sourceCueId === b.sourceCueId
    const prefix = a.text + (same || /\s$/.test(a.text) || /^\s/.test(b.text) ? '' : ' ')
    const n = prefix.length,
      text = prefix + b.text
    if (text.length > 10000 || text.split('\n').length > 8) throw Error('merge')
    const joined = {
      ...a,
      text,
      endFrame: b.endFrame,
      metadata: { ...a.metadata, lineBreaks: undefined },
      original: undefined,
      linkedCueIds: [...new Set([...(a.linkedCueIds ?? []), ...(b.linkedCueIds ?? [])])],
      textRuns: [
        ...(a.textRuns ?? []),
        ...(b.textRuns ?? []).map((v) => ({ ...v, start: v.start + n, end: v.end + n }))
      ],
      wordTimings: [
        ...(a.wordTimings ?? []),
        ...(b.wordTimings ?? []).map((w) => ({
          ...w,
          characterStart: w.characterStart + n,
          characterEnd: w.characterEnd + n
        }))
      ]
    }
    if (!validWords(joined, r)) throw Error('word')
    return joined
  }, sorted[0])
}
