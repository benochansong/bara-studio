import type { Beat, Profile, Signal, Signature } from './model'
const clamp = (n: number) => Math.max(0, Math.min(1, n))
const size = 48 * 27 * 3
export function signature(rgb: Uint8Array): Signature {
  const shape = Array<number>(36).fill(0),
    color = [0, 0, 0]
  let luma = 0,
    edge = 0,
    xsum = 0,
    prev = 0
  for (let i = 0; i < size; i += 3) {
    const x = (i / 3) % 48,
      y = Math.floor(i / 144)
    const v = (rgb[i] * 0.299 + rgb[i + 1] * 0.587 + rgb[i + 2] * 0.114) / 255
    for (let k = 0; k < 3; k++) color[k] += rgb[i + k] / (255 * 1296)
    const d = x ? Math.abs(prev - v) : 0
    luma += v
    edge += d
    xsum += d * x
    prev = v
    shape[Math.floor(y / 9) * 12 + Math.floor(x / 4)] += v / 36
  }
  return {
    rgb: color,
    luma: luma / 1296,
    shape,
    edge: edge / 1296,
    center: edge ? xsum / (48 * edge) : 0.5,
    motion: 0
  }
}
const distance = (a: number[], b: number[]) => a.reduce((s, n, i) => s + Math.abs(n - b[i]), 0) / a.length
export function difference(a: Signature, b: Signature) {
  return clamp(
    distance(a.rgb, b.rgb) * 0.42 +
      distance(a.shape, b.shape) * 0.43 +
      Math.abs(a.edge - b.edge) * 0.6 +
      Math.abs(a.center - b.center) * 0.15
  )
}
export function visual(data: Uint8Array, hz: number, sensitivity: number) {
  const frames: Signature[] = [],
    cuts: Signal['boundaries'] = []
  for (let i = 0; i + size <= data.length; i += size) frames.push(signature(data.subarray(i, i + size)))
  const threshold = 0.36 - 0.29 * sensitivity
  let run = 0,
    skip = 0
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1],
      b = frames[i],
      d = difference(a, b)
    b.motion = d
    if (i < skip) continue
    if (d > threshold) {
      const flash = frames[i + 1] && difference(a, frames[i + 1]) < threshold * 0.28
      cuts.push({ at: i / hz, score: clamp(0.6 + d), type: flash ? 'Flash' : 'Hard' })
      skip = i + (flash ? 2 : 1)
      run = 0
    } else if (d > 0.008) {
      run++
      if (run >= Math.max(3, hz * 0.2) && difference(frames[i - run], b) > threshold) {
        cuts.push({
          at: (i - run / 2) / hz,
          score: 0.71,
          type: Math.min(b.luma, frames[i - run].luma) < 0.09 ? 'Fade' : 'Dissolve'
        })
        run = 0
        skip = i + Math.round(hz / 3)
      }
    } else run = 0
  }
  return {
    heads: frames.slice(0, 16),
    boundaries: cuts,
    first: frames[0],
    last: frames.at(-1),
    frames: frames.length
  }
}
const db = (n: number) => 20 * Math.log10(Math.max(n, 1e-6))
// Goertzel band energy at 200 Hz intervals in a 10 ms block.
function bands(pcm: Float32Array, start: number) {
  const out = []
  for (let k = 1; k <= 18; k++) {
    const a = 2 * Math.cos((Math.PI * k) / 20)
    let u = 0,
      v = 0
    for (let j = start; j < start + 80; j++) {
      const w = pcm[j] + a * u - v
      v = u
      u = w
    }
    out.push(Math.sqrt(Math.max(0, u * u + v * v - a * u * v)) / 80)
  }
  return out
}
export function audio(data: Float32Array, p: Profile) {
  const rms: number[] = [],
    peaks: number[] = [],
    flux: number[] = [],
    beats: Beat[] = [],
    silence: Signal['silence'] = []
  let last = Array<number>(18).fill(0)
  for (let i = 0; i + 80 <= data.length; i += 80) {
    let power = 0,
      peak = 0
    for (let j = i; j < i + 80; j++) {
      power += data[j] ** 2
      peak = Math.max(peak, Math.abs(data[j]))
    }
    const next = bands(data, i)
    rms.push(db(Math.sqrt(power / 80)))
    peaks.push(db(peak))
    flux.push(next.reduce((s, v, k) => s + Math.max(0, v - last[k]), 0))
    last = next
  }
  const floor = [...rms].sort((a, b) => a - b)[Math.floor(rms.length * 0.12)] ?? -120
  const gate = Math.min(p.threshold, Math.max(-68, floor + 6))
  let start = -1
  for (let i = 0; i <= rms.length; i++) {
    if (rms[i] < gate && peaks[i] < gate + 6) {
      if (start < 0) start = i
    } else if (start >= 0) {
      const a = start / 100 + p.after,
        b = i / 100 - p.before
      if (i - start >= p.pause * 100 && b > a && start && i < rms.length)
        silence.push({ start: a, end: b, locked: false, reason: 'Quiet' })
      start = -1
    }
    if (i === rms.length) break
    const base = flux.slice(Math.max(0, i - 25), i).reduce((s, v) => s + v, 0) / 25
    if (
      peaks[i] > -50 &&
      flux[i] > 0.002 + base * 2.5 &&
      flux[i] >= (flux[i - 1] ?? 0) &&
      flux[i] >= (flux[i + 1] ?? 0) &&
      i - (beats.at(-1)?.at ?? -30) >= 22
    )
      beats.push({
        at: i,
        strong: beats.length % 4 === 0,
        confidence: clamp(flux[i] / (flux[i] + base + 0.002))
      })
  }
  return { floor, rms, silence, beats: beats.map((b) => ({ ...b, at: b.at / 100 })) }
}
export function tempo(beats: Beat[], fps: number) {
  const a = beats.map((b) => b.at)
  const steps = a
    .slice(1)
    .map((n, i) => n - a[i])
    .filter((n) => n > 0.21 * fps && n < 2 * fps)
    .sort((a, b) => a - b)
  if (steps.length < 2) return 0
  const median = steps[Math.floor(steps.length / 2)],
    near = steps.filter((n) => Math.abs(n - median) <= Math.max(1, median * 0.12))
  return near.length < steps.length * 0.5 ? 0 : (60 * fps * near.length) / near.reduce((a, b) => a + b)
}
export type Block = {
  id: string
  at: number
  fps: number
  hz: number
  profile: Profile
  kind: 'voice' | 'music' | 'picture'
  data: Uint8Array
}
export function analyzeBlock(b: Block): Signal {
  const { at, id, fps, hz, profile, data } = b,
    frame = (t: number) => at + Math.round(fps * t)
  const sig: Signal = {
    id,
    frames: 0,
    energy: [],
    boundaries: [],
    beats: [],
    silence: [],
    bpm: 0,
    floor: -120
  }
  if (b.kind === 'picture') {
    const v = visual(data, hz, profile.sensitivity)
    return {
      ...sig,
      ...v,
      heads: v.heads.map((value, i) => ({ offset: Math.round((i * fps) / hz), value })),
      boundaries: v.boundaries.map((c) => ({ ...c, at: frame(c.at) }))
    }
  }
  const a = audio(new Float32Array(data.buffer, data.byteOffset, Math.floor(data.length / 4)), profile)
  sig.floor = a.floor
  sig.frames = a.rms.length
  for (let i = 0; i < a.rms.length; i += 25)
    sig.energy.push(clamp(1 + Math.max(...a.rms.slice(i, i + 25)) / 80))
  if (b.kind === 'voice')
    sig.silence = a.silence
      .map((r) => ({ ...r, start: at + Math.ceil(r.start * fps), end: at + Math.floor(r.end * fps) }))
      .filter((r) => r.end > r.start)
  else {
    sig.beats = a.beats.map((v) => ({ ...v, at: frame(v.at) }))
    sig.bpm = tempo(a.beats, 1)
  }
  return sig
}
