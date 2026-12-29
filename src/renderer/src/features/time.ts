import type { FrameRate } from '../../../shared/project'
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max))
export function fps(rate: FrameRate) {
  return rate.num / rate.den
}

export const broadcast = [24000, 30000, 60000].map((num) => ({ num, den: 1001 }))
export function rational(value: number) {
  return (
    broadcast.find((r) => Math.abs(value - fps(r)) < 0.001) ??
    (Number.isInteger(value) ? { num: value, den: 1 } : { num: Math.round(value * 100000), den: 100000 })
  )
}
export const clampFrame = (n: number, count: number) =>
  clamp(Number.isNaN(n) ? 0 : Math.round(n), 0, Math.max(0, count - 1))
export const framesToSeconds = (frame: number, r: FrameRate) => (frame * r.den) / r.num
export const secondsToFrames = (seconds: number, r: FrameRate) => Math.round((seconds * r.num) / r.den)
export const containingFrame = (seconds: number, r: FrameRate) => Math.floor((seconds * r.num) / r.den + 1e-6)
export const convertFrameRate = (n: number, from: FrameRate, to: FrameRate) =>
  secondsToFrames(framesToSeconds(n, from), to)
export function dropCount(rate: FrameRate) {
  return rate.num * 1001 === 30000 * rate.den ? 2 : rate.num * 1001 === 60000 * rate.den ? 4 : 0
}
export function framesToTimecode(frame: number, rate: FrameRate, drop = false) {
  const base = Math.round(fps(rate)),
    d = drop ? dropCount(rate) : 0
  let n = Math.max(0, Math.round(frame))
  if (d) {
    const ten = base * 600 - 9 * d
    const minutes = Math.max(0, Math.floor(((n % ten) - d) / (base * 60 - d)))
    n += d * (9 * Math.floor(n / ten) + minutes)
  }
  const sec = Math.floor(n / base)
  const pad = (x: number) => String(x).padStart(2, '0')
  return (
    [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60].map(pad).join(':') +
    (d ? ';' : ':') +
    pad(n % base)
  )
}
export const timecode = framesToTimecode
export function timecodeToFrames(input: string, rate: FrameRate, drop = false): number | null {
  const base = Math.round(fps(rate)),
    d = drop ? dropCount(rate) : 0
  const s = input.trim()
  const match = /^(\d{2,7}):(\d\d):(\d\d)([:;])(\d{2,3})$/.exec(s)
  if (!match && !/^\d{1,8}$/.test(s)) return null
  if (match && ((match[4] === ';' && !d) || (match[5].length > 2 && base <= 100))) return null
  const [h, m, sec, f] = match
    ? [match[1], match[2], match[3], match[5]].map(Number)
    : s.padStart(8, '0').match(/../g)!.map(Number)
  if (m >= 60 || sec >= 60 || f >= base || (m % 10 !== 0 && sec === 0 && f < d)) return null
  const total = h * 60 + m
  return (total * 60 + sec) * base + f - d * (total - Math.floor(total / 10))
}
export const secondsToTimecode = (seconds: number, r: FrameRate, drop = false) =>
  timecode(secondsToFrames(seconds, r), r, drop)
export const formatDuration = (count: number, r: FrameRate, drop = false) => timecode(count, r, drop)
export function ticks(start: number, width: number, px: number, end: number, rate: FrameRate) {
  const base = Math.round(fps(rate))
  const step =
    [1, 2, 5, 10, ...[1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600].map((s) => s * base)].find(
      (v) => v * px >= 86
    ) ?? 3600 * base
  const minor = step % 5 === 0 ? step / 5 : step % 2 === 0 ? step / 2 : step
  const result = []
  const max = Math.min(end, Math.ceil((start + width) / px))
  for (let f = Math.max(0, Math.floor(start / px / minor) * minor); f <= max; f += minor) {
    const tc = timecode(f, rate)
    result.push({
      x: f * px,
      label:
        f % step === 0
          ? step < base
            ? tc.slice(3)
            : f >= 3600 * base
              ? tc.slice(0, 8)
              : tc.slice(3, 8)
          : null
    })
  }
  return result
}
