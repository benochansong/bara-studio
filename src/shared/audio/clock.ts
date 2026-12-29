import type { FrameRate, ProjectSettings } from '../project'
import { evaluate, range } from '../time/mapping'
import type { Clip } from './model'
export const audioTimeToSample = (seconds: number, hz: number) => Math.max(0, Math.round(seconds * hz))
export const sampleToAudioTime = (n: number, hz: number) => n / hz
export function frameToSample(n: number, r: FrameRate, hz: number) {
  const product = n * r.den * hz
  if (Number.isSafeInteger(product)) return Math.round(product / r.num)
  if (!Number.isInteger(n)) return Math.round(product / r.num)
  return Number((BigInt(n) * BigInt(r.den) * BigInt(hz) + BigInt(Math.floor(r.num / 2))) / BigInt(r.num))
}
export const sampleToFrame = (n: number, r: FrameRate, hz: number) => (n * r.num) / (hz * r.den)
export const convert = (n: number, from: number, to: number) => Math.round((n * to) / from)
export type Clock = Pick<ProjectSettings, 'frameRate' | 'sampleRate'>
export function bounds(c: Clip, clock: Clock, hz: number = clock.sampleRate) {
  const e = c.audio.edit,
    at = (n: number) => frameToSample(n, clock.frameRate, hz)
  const start = at(c.startFrame) + convert(e?.head ?? 0, e?.hz ?? hz, hz)
  const end = at(c.startFrame + c.durationFrames) - convert(e?.tail ?? 0, e?.hz ?? hz, hz)
  return { start, end, length: Math.max(0, end - start) }
}
export function sourceAt(c: Clip, clock: Clock) {
  const r = c.sourceRate ?? clock.frameRate
  return c.sourceSeconds?.start ?? (c.sourceInFrame * r.den) / r.num
}
export function audioPosition(c: Clip, clock: Clock, n: number) {
  const fps = clock.frameRate.num / clock.frameRate.den,
    t = n / clock.sampleRate
  if (c.remap) {
    const q = evaluate(c.remap, range(c, fps), t * fps, true)
    return {
      time: q.time,
      silent: !q.speed || (q.speed < 0 && !c.remap.reverseAudio) || c.remap.audio === 'mute',
      speed: q.speed
    }
  }
  return {
    time: sourceAt(c, clock) + t * (c.playbackRate ?? 1),
    silent: c.holdSeconds !== undefined,
    speed: c.playbackRate ?? 1
  }
}
export const scheduleAudioPlayback = (sample: number, base: number, hz: number, anchor: number, speed = 1) =>
  anchor + (sample - base) / (hz * speed)
export const synchronizeAudioVideo = (time: number, base: number, hz: number, anchor: number, speed = 1) =>
  base + Math.round((time - anchor) * hz * speed)
