import type { Analysis, Beat, Section } from './model'
import { spectrum } from '../fx/fft'
const db = (v: number) => 20 * Math.log10(Math.max(1e-8, v))
const clamp = (v: number) => Math.min(1, Math.max(0, v))
const round = (v: number) => Math.round(v * 100) / 100
export function grid(bpm: number, length: number, first = 0) {
  if (!Number.isFinite(bpm) || bpm < 10 || bpm > 500 || !Number.isFinite(length) || first < 0)
    throw Error('range')
  return Array.from(
    { length: Math.min(30000, Math.max(0, Math.ceil(((length - first) * bpm) / 60))) },
    (_, i) => ({ at: first + (i * 60) / bpm, confidence: 0, strong: false })
  )
}
export function tapTempo(taps: number[]) {
  const t = taps.slice(-9),
    gaps = t
      .slice(1)
      .map((v, i) => v - t[i])
      .filter((v) => v >= 0.12 && v <= 6)
      .sort((a, b) => a - b)
  if (gaps.length < 2) return
  return round(60 / gaps[gaps.length >> 1])
}
function detect(level: number[], step: number) {
  const flux = level.map((x, i) => Math.max(0, x - (level[i - 1] ?? 0)))
  let max = 0
  for (const f of flux) max = Math.max(max, f)
  const peaks: { at: number; weight: number }[] = []
  for (let i = 0; i < flux.length; i++) {
    const f = flux[i]
    if (f < Math.max(0.0002, max * 0.065) || f < (flux[i - 1] ?? 0) || f <= (flux[i + 1] ?? 0)) continue
    let avg = 0
    for (let j = Math.max(i - 16, 0); j < i; j++) avg += level[j] / 16
    if (level[i] < avg * 1.32 || f < avg * 0.55) continue
    const last = peaks.at(-1)
    if (last && i * step - last.at < 0.095) {
      if (f <= last.weight) continue
      peaks.pop()
    }
    let start = i
    while (start > Math.max(0, i - 3) && level[start - 1] > Math.max(0.0001, avg * 1.35, f * 0.075)) start--
    peaks.push({ at: start * step, weight: f })
  }
  const onsets = peaks.map(({ at, weight }) => ({
    at,
    confidence: weight / (max || 1),
    strong: weight >= max * 0.7
  }))
  const buckets = new Map<number, number[]>()
  for (let i = 0; i < peaks.length; i++)
    for (let j = i + 1; j < Math.min(i + 5, peaks.length); j++) {
      const dt = peaks[j].at - peaks[i].at
      if (dt > 1.35) break
      if (dt < 0.27) continue
      const key = Math.round(dt / 0.02)
      const list = buckets.get(key) ?? [0, 0]
      list[0] += 1 / (j - i)
      list[1] += dt / (j - i)
      buckets.set(key, list)
    }
  const candidates = Array.from(buckets.values()).sort(([a], [b]) => b - a)
  const approx = candidates[0]?.[1] / candidates[0]?.[0]
  const near = peaks
    .slice(1)
    .map((v, i) => v.at - peaks[i].at)
    .filter((v) => Math.abs(v - approx) < 0.02)
  const dt = near.length ? near.reduce((a, b) => a + b, 0) / near.length : approx
  const score = dt
    ? peaks.reduce((sum, v, i) => {
        if (!i) return sum
        const gap = v.at - peaks[i - 1].at,
          delta = Math.abs(gap - dt)
        return sum + (delta < 0.025 ? 1 : Math.abs(gap - 2 * dt) < 0.025 ? 0.45 : 0)
      }, 0) / Math.max(1, peaks.length - 1)
    : 0
  const confidence = clamp(score * Math.min(1, (peaks.length - 1) / 7))
  const bpm = confidence >= 0.54 && peaks.length >= 5 ? round(60 / dt) : undefined
  // Keep reliable local pulses when a song switches tempo. A single BPM is only a dominant estimate.
  const beats: Beat[] = onsets.filter((v, i, a) => {
    const gaps = a
      .slice(Math.max(0, i - 4), i + 5)
      .map((v, j, s) => (j ? v.at - s[j - 1].at : 0))
      .slice(1)
    const local = a[i + 1] ? a[i + 1].at - v.at : v.at - (a[i - 1]?.at ?? v.at)
    return (
      (local >= 0.27 && local <= 1.35 && gaps.filter((d) => Math.abs(d - local) < 0.019).length >= 4) ||
      !!(bpm && (!i || Math.abs(v.at - a[i - 1].at - dt) < 0.04 || v.strong))
    )
  })
  const alternatives = bpm
    ? [...new Set([bpm / 2, bpm * 2, ...candidates.slice(1, 4).map(([n, t]) => round((60 * n) / t))])].filter(
        (x) => Math.abs(x - bpm) > 2 && x >= 20 && x <= 500
      )
    : []
  return { beats, onsets, bpm, confidence, interval: bpm ? 60 / bpm : undefined, alternatives }
}
function tonal(pcm: Float32Array, hz: number) {
  const n = 4096,
    weights = Array<number>(12).fill(0)
  for (let i = 0; i + n <= pcm.length / 2; i += Math.max(n, Math.ceil(pcm.length / 160))) {
    const bins = spectrum(pcm, n, 0, -1, i)
    for (let j = 1; j < bins.length - 1; j++) {
      const f = (j * hz) / n
      if (f < 55 || f > 2500 || bins[j] < -62 || bins[j] < bins[j - 1] || bins[j] < bins[j + 1]) continue
      weights[Math.round(69 + 12 * Math.log2(f / 440)) % 12] += 10 ** (bins[j] / 20)
    }
  }
  const total = weights.reduce((a, b) => a + b)
  const keys = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
  const scores = Array.from({ length: 24 }, (_, i) => {
    const root = i % 12,
      minor = i >= 12
    const w = (n: number) => weights[(root + n) % 12]
    return {
      name: keys[root] + (minor ? 'm' : ''),
      value:
        (w(0) + 0.83 * w(7) + 0.75 * w(minor ? 3 : 4) + 0.3 * w(2) + 0.24 * w(5) + 0.2 * w(minor ? 8 : 9)) /
        (total || 1)
    }
  }).sort((a, b) => b.value - a.value)
  const keyConfidence = clamp((scores[0].value - scores[1].value) * 6) * clamp(scores[0].value * 2 - 0.5)
  return { keyConfidence, key: keyConfidence >= 0.16 ? scores[0].name : undefined }
}
function structure(levels: number[], duration: number, step: number) {
  const sections: Section[] = [],
    w = Math.max(1, Math.round(Math.min(4, duration / 6) / step)),
    rows: number[] = []
  for (let i = 0; i < levels.length; i += w) {
    const part = levels.slice(i, i + w)
    rows.push(db(Math.sqrt(part.reduce((a, b) => a + b * b, 0) / part.length)))
  }
  const top = Math.max(...rows)
  for (let i = 0; i < rows.length; i++) {
    const v = rows[i],
      prev = rows[i - 1] ?? v
    const name =
      v < -60
        ? 'Silence'
        : !i
          ? 'Intro'
          : i === rows.length - 1
            ? 'Outro'
            : prev - v > 9
              ? 'Drop candidate'
              : v - prev > 6
                ? 'Build up'
                : v < top - 14
                  ? 'Break'
                  : v < top - 7
                    ? 'Low energy'
                    : i >= 4 &&
                        rows
                          .slice(0, i - 2)
                          .some((q, j) => Math.abs(v - q) < 0.4 && Math.abs(prev - rows[j - 1]) < 0.45)
                      ? 'Repeated section'
                      : v >= top - 2
                        ? 'High energy'
                        : 'Main'
    const start = i * w * step,
      end = Math.min(duration, (i + 1) * w * step)
    if (start >= end) continue
    if (sections.at(-1)?.name === name) sections.at(-1)!.end = end
    else sections.push({ start, end, name })
  }
  return sections
}
export function analyzeMusic(pcm: Float32Array, hz: number): Analysis {
  const n = pcm.length / 2,
    hop = Math.max(1, Math.round(hz * 0.005)),
    step = hop / hz,
    duration = n / hz
  if (!Number.isInteger(n) || !n || !Number.isFinite(hz) || hz < 8000) throw Error('range')
  const wave = Array<number>(1024).fill(0),
    levels: number[] = [],
    silence: [number, number][] = []
  let peak = 0,
    peakTime = 0,
    square = 0,
    quiet = -1
  for (let i = 0; i < n; i += hop) {
    let sum = 0
    const end = Math.min(i + hop, n)
    for (let j = i; j < end; j++) {
      const a = pcm[2 * j],
        b = pcm[2 * j + 1],
        v = Math.max(Math.abs(a), Math.abs(b))
      if (v > peak) {
        peak = v
        peakTime = j / hz
      }
      const k = Math.floor((j * 1024) / n)
      wave[k] = Math.max(wave[k], v)
      sum += a * a + b * b
    }
    square += sum
    const value = Math.sqrt(sum / (2 * (end - i)))
    levels.push(value)
    if (value < 0.002 && quiet < 0) quiet = i
    if ((value >= 0.002 || end === n) && quiet >= 0) {
      if (end - quiet >= hz * 0.2) silence.push([quiet / hz, end / hz])
      quiet = -1
    }
  }
  if (!Number.isFinite(square)) throw Error('invalid')
  const hits = detect(levels, step),
    sorted = levels.slice().sort((a, b) => a - b)
  const rms = db(Math.sqrt(square / pcm.length)),
    energy = Math.round(clamp((rms + 55) / 45) * 100)
  const near = (t: number) => {
    let best = Math.max(0, Math.min(n - 1, Math.round(t * hz))),
      cost = Infinity
    for (let j = Math.max(0, best - 256), end = Math.min(n, best + 256); j < end; j++) {
      const v = Math.abs(pcm[2 * j]) + Math.abs(pcm[2 * j + 1]) + Math.abs(j / hz - t) * 0.002
      if (v < cost) {
        best = j
        cost = v
      }
    }
    return best / hz
  }
  let suggested: [number, number] | undefined
  if (duration > 1 && peak > 0.0002) {
    let a = duration * 0.08,
      b = duration * 0.92
    if (hits.beats.length >= 9) {
      a = hits.beats[0].at
      b = hits.beats[Math.floor((hits.beats.length - 1) / 4) * 4].at
    } else {
      let score = Infinity
      for (let i = 0; i < Math.min(20, Math.floor(levels.length / 8)); i++) {
        const l = levels[Math.floor(levels.length * 0.09) + i],
          r = levels[Math.floor(levels.length * 0.9) - i]
        if (Math.abs(l - r) < score && l > peak * 0.01) {
          score = Math.abs(l - r)
          a = duration * 0.09 + i * step
          b = duration * 0.9 - i * step
        }
      }
    }
    suggested = [near(a), near(b)]
  }
  return {
    version: 1,
    start: 0,
    duration,
    peak: db(peak),
    rms,
    peakTime,
    dynamic: db(sorted[Math.floor(0.95 * levels.length)]) - db(sorted[Math.floor(0.1 * levels.length)]),
    energy,
    sections: structure(levels, duration, step),
    wave,
    silence,
    suggested,
    ...hits,
    ...tonal(pcm, hz)
  }
}
