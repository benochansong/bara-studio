import type { TimelineClip as Clip } from '../project'
import { curve, upper } from './curves'
import type { Mapping } from './model'
export type Range = { start: number; end: number; sr: number; fps: number }
export function range(c: Clip, fps: number): Range {
  const sr = c.sourceRate ? c.sourceRate.num / c.sourceRate.den : fps
  return {
    start: c.sourceSeconds?.start ?? c.sourceInFrame / sr,
    end: c.sourceSeconds?.end ?? c.sourceOutFrame / sr,
    sr,
    fps
  }
}
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const mod = (x: number, d: number) => x - Math.floor(x / d + 1e-10) * d
export function calculateOutputDuration(b: Range, rate: number) {
  return Math.max(1, Math.round(((b.end - b.start) * b.fps) / rate))
}
export function cycle(m: Mapping, b: Range) {
  const count = (b.end - b.start) * b.fps
  const size = m.mode === 'ping' ? Math.max(0, count - b.fps / b.sr) : count
  const forward = Math.max(1, Math.round(size / m.rate)),
    back = Math.max(1, Math.round(size / m.back))
  return { forward, back, period: m.mode === 'ping' ? forward + back + 2 * m.hold : forward - m.crossfade }
}
type Point = { value: number; speed: number; blend?: number; weight?: number }
function mapped(m: Mapping, b: Range, n: number, audio = false): Point {
  const { start, end, sr, fps } = b,
    len = end - start,
    last = Math.max(0, len - (audio ? 0 : 1 / sr))
  let t = n + m.offset
  for (const h of m.inserts ?? []) {
    if (n + m.offset < h.at) break
    if (n + m.offset < h.at + h.length) return { value: h.source, speed: 0 }
    if (!h.replace) t -= h.length
  }
  if (m.mode === 'freeze') return { value: m.anchor, speed: 0 }
  let value = 0,
    speed = m.rate,
    blend: number | undefined,
    weight: number | undefined
  if (m.mode === 'time' || m.mode === 'speed') {
    const p = curve(m.keys).at(t, m.mode === 'time', fps)
    value = p.value + (m.mode === 'speed' ? m.anchor : 0)
    speed = p.speed
  } else if (m.mode === 'ping' || m.mode === 'loop') {
    const { period, forward, back } = cycle(m, b)
    const f = mod(t, period)
    if (m.mode === 'loop') {
      const x = t >= forward ? mod(t - forward, period) + m.crossfade : t
      value = (x * len) / forward
      speed = (len * fps) / forward
      if (m.crossfade && x >= period) {
        blend = ((x - period) * len) / forward
        weight = (x - period) / m.crossfade
      }
    } else {
      const second = f >= forward + m.hold,
        d = second ? back : forward
      const u = clamp((second ? f - forward - m.hold : f) / d, 0, 1)
      const eased = u + m.turn * (u * u * (3 - 2 * u) - u)
      value = last * (second ? 1 - eased : eased)
      speed = u >= 1 ? 0 : ((last * fps) / d) * (1 + m.turn * (6 * u * (1 - u) - 1)) * (second ? -1 : 1)
    }
  } else value = (t * m.rate) / fps
  if (m.end === 'loop') value = mod(value, len)
  if (m.end === 'hold' && (value >= len || value < 0)) {
    speed = 0
    value = value < 0 ? 0 : last
  }
  if (m.reverse) {
    value = last - value
    speed = -speed
    if (blend !== undefined) blend = last - blend
  }
  return { value, speed, blend, weight }
}
export function evaluate(m: Mapping, b: Range, n: number, audio = false) {
  const q = mapped(m, b, n, audio)
  const absolute = (v: number) =>
    clamp(b.start + v, b.start, Math.max(b.start, b.end - (audio ? 1 / 48000 : 1e-9)))
  return {
    time: absolute(q.value),
    speed: q.speed,
    secondary: q.blend === undefined ? undefined : absolute(q.blend),
    weight: q.weight
  }
}
export const evaluateSourceTime = (m: Mapping, b: Range, n: number) => evaluate(m, b, n).time
export const evaluateSpeedAtFrame = (m: Mapping, b: Range, n: number) => mapped(m, b, n).speed
export const evaluateSpeedAtTime = (m: Mapping, b: Range, seconds: number) =>
  evaluateSpeedAtFrame(m, b, seconds * b.fps)
export function sampleFrameAtTime(pts: ArrayLike<number>, time: number, b: Range, nearest = false) {
  const first = Math.max(0, upper(pts, b.start + 1e-8) - 1),
    last = upper(pts, b.end - 1e-8) - 1
  if (last < first) throw Error('invalidRange')
  const i = clamp(upper(pts, time + 1e-8) - 1, first, last),
    j = Math.min(i + 1, last)
  const gap = pts[j] - pts[i],
    t = gap <= 0 ? 0 : clamp((time - pts[i]) / gap, 0, 1)
  return { a: nearest && t >= 0.5 ? j : i, b: j, t, gap }
}
export function evaluateSourceFrame(m: Mapping, b: Range, n: number, pts?: ArrayLike<number>) {
  const time = evaluateSourceTime(m, b, n),
    nearest = m.interpolation.method === 'nearest'
  return pts
    ? sampleFrameAtTime(pts, time, b, nearest).a
    : Math.min(Math.ceil(b.end * b.sr - 1e-8) - 1, Math.floor(time * b.sr + 1e-8 + (nearest ? 0.5 : 0)))
}
export function clipTime(c: Clip, fps: number, n: number) {
  const b = range(c, fps)
  return (
    c.holdSeconds ??
    (c.remap ? evaluateSourceTime(c.remap, b, n) : b.start + (n * (c.playbackRate ?? 1)) / fps)
  )
}
export function animationFrame(c: Clip, fps: number, n: number, camera = false) {
  const m = c.remap
  if (!m) return n
  if (camera && c.camera?.direction) return n
  const policy = camera && m.camera !== 'inherit' ? m.camera : m.animation
  if (policy === 'fit') return (n * (m.originalFrames - 1)) / Math.max(1, c.durationFrames - 1)
  if (policy === 'reverse') return m.originalFrames - 1 - n
  if (policy === 'timeline') return n
  const b = range(c, fps)
  return (evaluateSourceTime(m, b, n) - b.start) * fps
}
export function calculateRequiredSourceRange(m: Mapping, b: Range, duration: number) {
  const positions = [0, duration - 1]
  if (m.mode === 'loop' || m.mode === 'ping' || m.end === 'loop') return { min: b.start, max: b.end - 1e-9 }
  let shift = -m.offset
  for (const h of m.inserts ?? []) {
    const x = h.at - m.offset
    positions.push(x - 1, x, x + h.length - 1, x + h.length)
    if (!h.replace) shift += h.length
  }
  for (let i = 0; i < m.keys.length; i++) {
    const k = m.keys[i],
      next = m.keys[i + 1]
    for (const adj of new Set([-m.offset, shift])) {
      positions.push(k.frame + adj, k.frame - 1 + adj)
      if (m.mode === 'speed' && next && next.value * k.value < 0) {
        let a = k.frame,
          z = next.frame
        for (let j = 0; j < 35; j++) {
          const mid = (a + z) / 2
          if (curve(m.keys).at(mid, false, b.fps).speed * k.value >= 0) a = mid
          else z = mid
        }
        positions.push(a + adj)
      }
    }
  }
  let min = Infinity,
    max = -Infinity
  for (const n of positions)
    if (n >= 0 && n < duration) {
      const v = b.start + mapped(m, b, n).value
      min = Math.min(min, v)
      max = Math.max(max, v)
    }
  return { min, max }
}
export function validateTimeMapping(m: Mapping, b: Range, duration: number, limit = b.end) {
  const { min, max } = calculateRequiredSourceRange(m, b, duration)
  if (
    !Number.isSafeInteger(duration) ||
    duration < 1 ||
    duration > 1e9 ||
    !(b.end > b.start && b.start >= 0 && b.end <= limit + 1e-6 && b.sr > 0 && b.fps > 0)
  )
    throw Error('invalidRange')
  if (m.mode === 'loop' && m.crossfade * 2 > cycle(m, b).forward) throw Error('loopRange')
  if (
    m.mode === 'time' &&
    m.offset + duration - 1 >
      m.keys.at(-1)!.frame + (m.inserts ?? []).reduce((s, h) => s + (h.replace ? 0 : h.length), 0) &&
    m.end === 'cancel'
  )
    throw Error('timeRange')
  if (
    (m.mode === 'freeze' && m.anchor >= b.end - b.start) ||
    m.inserts?.some((h) => h.source >= b.end - b.start)
  )
    throw Error('timeRange')
  // The final sampled frame can still be visible for a fraction of its display interval.
  if (
    m.end !== 'hold' &&
    m.end !== 'loop' &&
    (min < b.start - (m.reverse ? 1 / b.sr : 0) - 1e-7 || max >= b.end - 1e-10)
  )
    throw Error('timeRange')
  return { min, max }
}
export function calculateAvailableHandles(c: Clip, fps: number, limit: number) {
  const m = c.remap!,
    b = range(c, fps)
  if (m.mode === 'freeze' || m.mode === 'ping' || m.mode === 'loop') return { head: Infinity, tail: Infinity }
  // Curves do not promise velocity outside their authored samples.
  if (m.keys.length || m.inserts?.length)
    return { head: m.offset, tail: Math.max(0, (m.keys.at(-1)?.frame ?? 0) - m.offset - c.durationFrames) }
  const step = m.rate / fps,
    head = (m.reverse ? limit - b.end : b.start) / step + m.offset
  const tail = (m.reverse ? b.end : limit - b.start) / step - m.offset - c.durationFrames
  return { head: Math.max(0, Math.floor(head + 1e-7)), tail: Math.max(0, Math.floor(tail + 1e-7)) }
}
export function mapSourceTimeToTimelineRanges(
  m: Mapping,
  b: Range,
  duration: number,
  start: number,
  end: number
) {
  const out: { start: number; end: number }[] = []
  for (let n = 0; n < duration; n++) {
    const t = evaluateSourceTime(m, b, n)
    if (t + 1e-9 >= start && t < end - 1e-9) {
      const last = out.at(-1)
      if (last?.end === n) last.end++
      else out.push({ start: n, end: n + 1 })
    }
  }
  return out
}
