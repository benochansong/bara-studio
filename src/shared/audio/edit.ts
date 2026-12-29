import { frameToSample, sampleToFrame, convert, sourceAt, bounds, type Clock } from './clock'
import { baseSettings, type Clip, type Curve, type Settings, type Point } from './model'
import { clamp, envelope, pointAt } from './dsp'
const uid = () => crypto.randomUUID()
export function edit(c: Clip, k: Clock, patch: Partial<Settings> = {}): Clip {
  const e = baseSettings(c, k.sampleRate),
    hz = k.sampleRate
  const base =
    e.hz === hz
      ? e
      : {
          ...e,
          hz,
          head: convert(e.head ?? 0, e.hz, hz),
          tail: convert(e.tail ?? 0, e.hz, hz),
          sync: e.sync === undefined ? undefined : convert(e.sync, e.hz, hz),
          inHandle: e.inHandle === undefined ? undefined : convert(e.inHandle, e.hz, hz),
          outHandle: e.outHandle === undefined ? undefined : convert(e.outHandle, e.hz, hz),
          silences: e.silences
            ?.map(([a, b]): [number, number] => [convert(a, e.hz, hz), convert(b, e.hz, hz)])
            .filter(([a, b]) => a < b),
          points: e.points
            ?.map((p) => pointAt(p, e.hz, hz))
            .filter((p, i, a) => p.sample !== a[i + 1]?.sample)
        }
  return { ...c, audio: { ...c.audio, edit: { ...base, ...patch } } }
}
export function position(c: Clip, k: Clock, start: number, end: number) {
  if (start < 0 || start >= end || !Number.isSafeInteger(start) || !Number.isSafeInteger(end))
    throw Error('range')
  const hz = k.sampleRate,
    r = k.frameRate,
    at = (n: number) => frameToSample(n, r, hz)
  const a = Math.floor(sampleToFrame(start, r, hz)),
    b = Math.max(a + 1, Math.ceil(sampleToFrame(end, r, hz)))
  const first = at(a) > start ? a - 1 : a,
    last = at(b) < end ? b + 1 : b
  return edit({ ...c, startFrame: first, durationFrames: last - first }, k, {
    head: start - at(first),
    tail: at(last) - end
  })
}
export function move(c: Clip, k: Clock, start: number) {
  const b = bounds(c, k),
    v = position(c, k, start, start + b.length)
  if (c.linkedGroupId) v.audio.edit!.sync = (c.audio.edit?.sync ?? 0) + start - b.start
  return v
}
export function setFade(
  c: Clip,
  k: Clock,
  side: 'in' | 'out',
  samples: number,
  curve: Curve = { type: 'linear' }
) {
  const hz = k.sampleRate,
    v = edit(c, k, side === 'in' ? { inCurve: curve } : { outCurve: curve })
  const other = side === 'in' ? c.audio.fadeOut : c.audio.fadeIn
  v.audio[side === 'in' ? 'fadeIn' : 'fadeOut'] =
    clamp(Math.round(samples), 0, Math.max(0, bounds(c, k).length - Math.round((other ?? 0) * hz))) / hz
  return v
}
function sliced(points: Point[] | undefined, a: number, b: number) {
  if (!points?.length) return undefined
  const kept = points
    .filter((p) => p.sample >= a && p.sample < b)
    .map((p) => ({ ...p, sample: p.sample - a }))
  for (const x of new Set([a, b - 1]))
    if (!kept.some((p) => p.sample === x - a))
      kept.push({ id: uid(), sample: x - a, valueDb: envelope(points, x), mode: 'linear' })
  return kept.sort((p, q) => p.sample - q.sample)
}
export function trim(c: Clip, k: Clock, a: number, b: number, at = bounds(c, k).start + a) {
  const hz = k.sampleRate,
    box = bounds(c, k),
    e = edit(c, k).audio.edit!
  if (c.remap || a < 0 || b > box.length || a >= b) throw Error('range')
  const speed = c.playbackRate ?? 1,
    base = sourceAt(c, k)
  const start = base + (a * speed) / hz,
    end = Math.min(c.sourceSeconds?.end ?? Infinity, base + (b * speed) / hz)
  if (end <= start) throw Error('range')
  const v = position(c, k, at, at + b - a)
  v.audio.edit = {
    ...v.audio.edit!,
    points: sliced(e.points, a, b),
    silences: e.silences
      ?.map(([x, y]): [number, number] => [Math.max(a, x) - a, Math.min(b, y) - a])
      .filter(([x, y]) => x < y)
  }
  if (a) {
    v.audio.fadeIn = 0
    delete v.audio.edit.crossIn
    delete v.audio.edit.inHandle
  }
  if (b < box.length) {
    v.audio.fadeOut = 0
    delete v.audio.edit.crossOut
    delete v.audio.edit.outHandle
  }
  v.audio.fadeIn = Math.min(v.audio.fadeIn ?? 0, (b - a) / hz)
  v.audio.fadeOut = Math.min(v.audio.fadeOut ?? 0, (b - a) / hz - v.audio.fadeIn)
  sourceRange(v, k, start, end)
  return v
}
function sourceRange(v: Clip, k: Clock, start: number, end: number) {
  const r = v.sourceRate ?? k.frameRate
  v.sourceSeconds = { start, end }
  v.sourceInFrame = Math.max(0, Math.floor((start * r.num) / r.den + 1e-7))
  v.sourceOutFrame = Math.max(v.sourceInFrame + 1, Math.ceil((end * r.num) / r.den - 1e-7))
}
export function split(c: Clip, k: Clock, n: number, micro = 0) {
  const b = bounds(c, k)
  let a = trim(c, k, 0, n),
    z = trim(c, k, n, b.length)
  z.id = uid()
  if (micro > 0) {
    a = setFade(a, k, 'out', micro)
    z = setFade(z, k, 'in', micro)
  }
  return [a, z]
}
export type Cross = {
  samples: number
  align: 'start' | 'center' | 'end'
  curve: Curve
  incoming?: number
  outgoing?: number
  policy: 'shorten' | 'adjust' | 'skip' | 'cancel'
}
export function crossfade(left: Clip, right: Clip, k: Clock, limit: number, o: Cross) {
  const a = bounds(left, k),
    b = bounds(right, k),
    hz = k.sampleRate
  if (
    left.trackId !== right.trackId ||
    left.remap ||
    right.remap ||
    (left.playbackRate ?? 1) !== 1 ||
    (right.playbackRate ?? 1) !== 1 ||
    a.end !== b.start ||
    left.audio.edit?.locked ||
    right.audio.edit?.locked
  )
    throw Error('adjacent')
  const head = Math.min(
    Math.round(sourceAt(right, k) * hz),
    a.length - Math.round((left.audio.fadeIn ?? 0) * hz)
  )
  const tail = Math.min(
    Math.round((limit - sourceAt(left, k)) * hz) - a.length,
    b.length - Math.round((right.audio.fadeOut ?? 0) * hz)
  )
  let before = o.align === 'start' ? 0 : o.align === 'end' ? o.samples : Math.floor(o.samples / 2),
    after = o.samples - before
  if (before > head || after > tail) {
    if (o.policy === 'skip') return []
    if (o.policy === 'cancel') throw Error('handles')
    if (o.policy === 'adjust') {
      before = clamp(before, Math.max(0, o.samples - tail), head)
      after = o.samples - before
    } else {
      const f = Math.min(1, before ? head / before : 1, after ? tail / after : 1)
      before = Math.floor(before * f)
      after = Math.floor(after * f)
    }
  }
  const samples = before + after
  if (samples < 1 || before < 0 || after < 0 || before > head || after > tail) throw Error('handles')
  const id = uid()
  const l = setFade(position(left, k, a.start, a.end + after), k, 'out', samples, {
    ...o.curve,
    level: o.outgoing
  })
  const r = setFade(position(right, k, b.start - before, b.end), k, 'in', samples, {
    ...o.curve,
    level: o.incoming
  })
  r.audio.edit!.silences = r.audio.edit!.silences?.map(([a, b]) => [a + before, b + before])
  l.audio.edit!.outHandle = after
  r.audio.edit!.inHandle = before
  l.audio.edit!.crossOut = id
  r.audio.edit!.crossIn = id
  r.audio.edit!.points = r.audio.edit!.points?.map((p) => ({ ...p, sample: p.sample + before }))
  sourceRange(l, k, sourceAt(left, k), sourceAt(left, k) + (a.length + after) / hz)
  sourceRange(r, k, sourceAt(right, k) - before / hz, sourceAt(right, k) + b.length / hz)
  return [l, r]
}
export function removeCrossfade(left: Clip, right: Clip, k: Clock) {
  const l = edit(left, k),
    r = edit(right, k),
    a = bounds(l, k),
    b = bounds(r, k)
  if (
    l.trackId !== r.trackId ||
    !l.audio.edit?.crossOut ||
    l.audio.edit.crossOut !== r.audio.edit?.crossIn ||
    a.end <= b.start
  )
    throw Error('adjacent')
  if (l.audio.edit.locked || r.audio.edit.locked) throw Error('locked')
  const overlap = a.end - b.start
  const before = r.audio.edit.inHandle ?? Math.floor(overlap / 2)
  const after = l.audio.edit.outHandle ?? overlap - before
  if (Math.abs(before + after - overlap) > 1) throw Error('handles')
  const x = trim(l, k, 0, a.length - overlap + before),
    y = trim(r, k, before, b.length)
  x.audio.fadeOut = 0
  y.audio.fadeIn = 0
  delete x.audio.edit!.crossOut
  delete x.audio.edit!.outHandle
  delete y.audio.edit!.crossIn
  delete y.audio.edit!.inHandle
  return [x, y]
}
export function rangeGain(c: Clip, k: Clock, a: number, z: number, delta: number) {
  const v = edit(c, k),
    e = v.audio.edit!,
    total = bounds(v, k).length
  if (e.locked) throw Error('locked')
  if (!Number.isFinite(delta) || a < 0 || a >= z || z > total || !Number.isInteger(a) || !Number.isInteger(z))
    throw Error('range')
  const points = new Map(e.points?.map((p) => [p.sample, p]))
  for (const sample of [a - 1, a, z - 1, z]) {
    if (sample >= 0 && sample < total && !points.has(sample))
      points.set(sample, { id: uid(), sample, valueDb: envelope(e.points, sample), mode: 'linear' })
  }
  e.points = [...points.values()]
    .sort((p, q) => p.sample - q.sample)
    .map((p) => (p.sample >= a && p.sample < z ? { ...p, valueDb: clamp(p.valueDb + delta, -120, 24) } : p))
  e.bypass = false
  return v
}
export function cutRanges(
  c: Clip,
  k: Clock,
  ranges: [number, number][],
  mode: 'mute' | 'lift' | 'remove' | 'shorten' | 'natural',
  keep = 0
) {
  const b = bounds(c, k),
    clips: Clip[] = []
  let cursor = 0,
    skip = 0
  const add = (a: number, z: number, muted = false) => {
    if (a >= z) return
    const v = trim(c, k, a, z, b.start + a - skip)
    if (clips.length) v.id = uid()
    if (muted) v.audio.muted = true
    clips.push(v)
  }
  for (const [a, z] of ranges) {
    if (a < cursor || z > b.length || a >= z) throw Error('range')
    const length = z - a,
      retain =
        mode === 'natural'
          ? Math.round(k.sampleRate * (length / k.sampleRate >= 2 ? 0.5 : 0.4))
          : mode === 'shorten'
            ? keep
            : 0
    if (retain >= length) continue
    add(cursor, a + retain)
    if (mode === 'mute') add(a, z, true)
    else if (mode !== 'lift') skip += length - retain
    cursor = z
  }
  add(cursor, b.length)
  return { clips, skip }
}
export function allowedOverlap(a: Clip, b: Clip, k: Clock) {
  const x = bounds(a, k),
    y = bounds(b, k)
  return (
    x.end <= y.start ||
    !!(
      a.audio.edit?.crossOut &&
      a.audio.edit.crossOut === b.audio.edit?.crossIn &&
      x.start <= y.start &&
      x.end <= y.end &&
      x.end - y.start <= Math.round(Math.min(a.audio.fadeOut ?? 0, b.audio.fadeIn ?? 0) * k.sampleRate)
    )
  )
}
