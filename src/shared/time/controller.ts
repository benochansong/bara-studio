import type { TimelineClip as Clip } from '../project'
import { sliceMotion } from '../animation/commands'
import { defaults, mapping, type Mapping } from './model'
import { range, calculateOutputDuration, validateTimeMapping, cycle } from './mapping'
export function migrate(c: Clip, fps: number) {
  if (c.remap) return c.remap
  const m = defaults(c.durationFrames)
  m.rate = c.playbackRate ?? 1
  m.audio = c.preservePitch === false ? 'varispeed' : 'pitch'
  if (c.holdSeconds !== undefined) {
    m.mode = 'freeze'
    m.anchor = Math.max(0, c.holdSeconds - range(c, fps).start)
  }
  return m
}
export function resize(c: Clip, n: number): Clip {
  if (!Number.isSafeInteger(n) || n < 1 || n > 1e9) throw Error('invalidRange')
  return {
    ...c,
    durationFrames: n,
    animation: c.animation ? sliceMotion(c.animation, 0, n) : undefined,
    ...(c.type === 'image' ? { sourceInFrame: 0, sourceOutFrame: n } : {})
  }
}
export function source(c: Clip, fps: number, start: number, end: number): Clip {
  const { sr } = range(c, fps)
  if (!(start >= 0 && end > start)) throw Error('timeRange')
  return {
    ...c,
    sourceSeconds: { start, end },
    sourceInFrame: Math.floor(start * sr + 1e-7),
    sourceOutFrame: Math.max(Math.floor(start * sr + 1e-7) + 1, Math.ceil(end * sr - 1e-7))
  }
}
export function change(
  c: Clip,
  fps: number,
  limit: number,
  settings: Mapping,
  frames: number,
  gap?: number,
  repeats?: number
) {
  const parsed = mapping.safeParse(settings)
  if (!parsed.success) throw Error('speedLimit')
  const m = parsed.data
  let b = range(c, fps)
  if (
    m.mode === 'constant' &&
    m.offset &&
    c.remap?.mode === 'constant' &&
    !m.inserts?.length &&
    m.rate !== c.remap.rate
  ) {
    const old = c.remap
    const a = (old.offset * old.rate) / fps,
      z = a + (c.durationFrames * old.rate) / fps
    const start = old.reverse ? Math.max(b.start, b.end - z) : b.start + a
    const end = old.reverse ? b.end - a : Math.min(b.end, b.start + z)
    c = source(c, fps, start, end)
    b = range(c, fps)
    m.offset = 0
  }
  const len = (b.end - b.start) * fps
  let n = frames
  if (['constant', 'lapse'].includes(m.mode) && !m.inserts?.length && !m.offset) {
    if (m.policy === 'timeline') {
      n = c.durationFrames
      const want = (n * m.rate) / fps
      if (want > limit - b.start + 1e-7) {
        if (m.end === 'cancel') throw Error('timeRange')
        if (m.end === 'shorten') n = Math.max(1, Math.floor(((limit - b.start) * fps) / m.rate))
        if (m.end === 'reduce') m.rate = ((limit - b.start) * fps) / n
      }
      c = source(c, fps, b.start, Math.min(limit, b.start + want))
    } else if (m.policy === 'gap' || m.policy === 'target') {
      n = m.policy === 'gap' ? (gap ?? frames) : frames
      m.rate = len / n
    } else n = calculateOutputDuration(b, m.rate)
  } else if ((m.mode === 'loop' || m.mode === 'ping') && repeats) {
    const r = cycle(m, b)
    n = r.period * repeats + (m.mode === 'ping' ? 1 : m.crossfade)
  }
  b = range(c, fps)
  if (!mapping.safeParse(m).success) throw Error('speedLimit')
  validateTimeMapping(m, b, n, limit)
  return {
    ...resize(c, n),
    remap: m,
    holdSeconds: undefined,
    holdMode: undefined,
    holdTrackIds: undefined,
    playbackRate: undefined,
    preservePitch: undefined
  }
}
