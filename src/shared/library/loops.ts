import { position, setFade } from '../audio/edit'
import { type Clock, bounds } from '../audio/clock'
import type { Clip } from '../audio/model'
import { initialTransform } from '../project'
import { makeEffect } from '../mixer/schema'
import { seconds, nameOf, tempo, type Item } from './model'
export const strategies = [
  'Trim',
  'Loop',
  'Crossfade',
  'Beat',
  'Manual',
  'Candidate',
  'Intro + Outro',
  'Stretch',
  'Combine'
] as const
export type Strategy = (typeof strategies)[number]
export type Layer = { gain: number; pan: number; width: number; offset: number; random: boolean }
export type AmbientLayer = Layer & {
  sourceId?: string
  loop?: [number, number]
  fadeIn?: number
  fadeOut?: number
  outputId?: string
}
export type Fit = Layer & {
  strategy: Strategy
  fadeIn: number
  fadeOut: number
  cross: number
  pitch: boolean
  speedLimit: number
  from: number
  to: number
  repeat: number
}
export function audioClip(
  k: Clock,
  a: Item,
  trackId: string,
  start: number,
  length: number,
  from: number,
  o: Layer,
  tag: string,
  rate = 1,
  pitch = true
): Clip {
  const fps = k.frameRate.num / k.frameRate.den,
    end = from + (length * rate) / k.sampleRate
  if (from < 0 || end > seconds(a) + 1 / k.sampleRate || length < 1) throw Error('range')
  const first = Math.floor(from * fps)
  return position(
    {
      id: crypto.randomUUID(),
      type: 'audio',
      name: nameOf(a).slice(0, 255),
      assetId: a.asset.id,
      trackId,
      startFrame: 0,
      durationFrames: 1,
      sourceInFrame: first,
      sourceOutFrame: Math.max(first + 1, Math.ceil(end * fps)),
      sourceSeconds: { start: from, end },
      transform: { ...initialTransform },
      metadata: { library: a.id, event: tag },
      enabled: true,
      effects: [],
      keyframes: [],
      ...(rate === 1 ? {} : { playbackRate: rate, preservePitch: pitch }),
      audio: {
        gainDb: o.gain,
        pan: o.pan,
        muted: false,
        ...(o.width === 100 ? {} : { rack: [{ ...makeEffect('width'), value: o.width }] })
      }
    },
    k,
    start,
    start + length
  )
}
// These clips already include the overlap in their source ranges. Store it as the outgoing handle.
export function bridge(clips: Clip[], clip: Clip, k: Clock) {
  const i = clips.length - 1,
    prev = clips[i]
  if (prev) {
    const a = bounds(prev, k),
      b = bounds(clip, k),
      overlap = a.end - b.start
    if (overlap > 0) {
      if (overlap > a.length - Math.round((prev.audio.fadeIn ?? 0) * k.sampleRate) || overlap > b.length)
        throw Error('handles')
      const id = crypto.randomUUID()
      const left = setFade(prev, k, 'out', overlap, { type: 'power' })
      clip = setFade(clip, k, 'in', overlap, { type: 'power' })
      Object.assign(left.audio.edit!, { crossOut: id, outHandle: overlap })
      Object.assign(clip.audio.edit!, { crossIn: id, inHandle: 0 })
      clips[i] = left
    }
  }
  clips.push(clip)
}
export function fit(
  k: Clock,
  a: Item,
  track: string,
  start: number,
  end: number,
  o: Fit,
  random: () => number,
  tag: string
) {
  const hz = k.sampleRate,
    at = (s: number) => Math.round(s * hz),
    total = at(seconds(a)),
    bpm = tempo(a)
  let [x, y] =
    o.strategy === 'Candidate' ? (a.summary?.suggested ?? [0, seconds(a)]) : (a.note.loop ?? [0, seconds(a)])
  if (o.strategy === 'Trim' || o.strategy === 'Stretch' || o.from || o.to) {
    x = o.from
    y = o.to || seconds(a)
  }
  if (o.strategy === 'Beat') {
    if (!bpm) throw Error('BPM')
    x = a.note.beats?.find((b) => b.at >= x)?.at ?? x
    y = x + (Math.floor(((y - x) * bpm) / 60 + 1e-8) * 60) / bpm
  }
  const lo = at(x),
    hi = at(y),
    size = hi - lo,
    keep = o.strategy === 'Intro + Outro'
  if (size < 1 || lo < 0 || hi > total || end < start) throw Error('range')
  const fade = ['Trim', 'Stretch', 'Loop', 'Beat'].includes(o.strategy)
    ? 0
    : Math.min(at(o.cross), Math.floor(size / 4))
  if (o.repeat) end = start + (size - fade) * o.repeat + fade + (keep ? total - size : 0)
  const clips: Clip[] = []
  let pos = start,
    from = keep
      ? 0
      : lo +
        Math.min(Math.floor(size * 0.45), at(o.offset) + (o.random ? Math.floor(size * random() * 0.4) : 0))
  while (pos < end) {
    if (clips.length >= 5000) throw Error('limit')
    let len = Math.min(hi - from, end - pos),
      rate = 1
    if (keep && end - pos <= total - from) {
      len = end - pos
      if (from === 0 && len < total) {
        const head = Math.min(hi, Math.floor(len / 2))
        if (head > fade && len > 2 * fade) {
          bridge(clips, audioClip(k, a, track, pos, head, 0, o, tag), k)
          pos += head - fade
          len = end - pos
        }
      }
      from = total - len
    }
    if (o.strategy === 'Stretch') {
      rate = (hi - from) / (end - pos)
      if (Math.abs(1 - rate) > o.speedLimit / 100 + 1e-8 || rate < 0.25 || rate > 4) throw Error('speed')
      len = end - pos
    }
    bridge(clips, audioClip(k, a, track, pos, len, from / hz, o, tag, rate, o.pitch), k)
    pos += len
    if (pos >= end || o.strategy === 'Trim') break
    pos -= Math.min(fade, Math.floor(len / 3))
    from = lo
  }
  if (!clips.length) throw Error('range')
  clips[0] = setFade(clips[0], k, 'in', Math.min(at(o.fadeIn), Math.floor(bounds(clips[0], k).length / 3)))
  const last = clips.length - 1
  clips[last] = setFade(
    clips[last],
    k,
    'out',
    Math.min(at(o.fadeOut), Math.floor(bounds(clips[last], k).length / 3))
  )
  return clips
}
