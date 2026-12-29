import { db, amp } from './dynamics'
import type { Profile } from './model'
import type { Effect } from '../mixer/schema'
import { fftSizes } from './registry'
const plans = new Map<number, ReturnType<typeof plan>>()
function plan(n: number) {
  if (n < 2 || n > 32768 || n & (n - 1)) throw Error('FFT size')
  const reverse = new Uint16Array(n),
    cos = new Float64Array(n / 2),
    sin = new Float64Array(n / 2)
  for (let i = 0; i < n; i++) {
    reverse[i] = (reverse[i >> 1] >> 1) | (((i & 1) * n) / 2)
    if (i < n / 2) {
      cos[i] = Math.cos((2 * Math.PI * i) / n)
      sin[i] = Math.sin((2 * Math.PI * i) / n)
    }
  }
  return { reverse, cos, sin }
}
export function fft(r: Float64Array, j: Float64Array, inverse = false) {
  const n = r.length
  let cfg = plans.get(n)
  if (!cfg) {
    cfg = plan(n)
    plans.set(n, cfg)
  }
  const { reverse, cos, sin } = cfg
  for (let i = 0; i < n; i++) {
    const k = reverse[i]
    if (k > i) {
      const t = r[i],
        u = j[i]
      r[i] = r[k]
      r[k] = t
      j[i] = j[k]
      j[k] = u
    }
  }
  for (let m = 1; m < n; m *= 2) {
    const step = n / (2 * m)
    for (let base = 0; base < n; base += m * 2)
      for (let i = base, b = 0; i < base + m; i++, b += step) {
        const c = cos[b],
          s = inverse ? sin[b] : -sin[b],
          k = i + m,
          x = c * r[k] - s * j[k],
          y = s * r[k] + c * j[k]
        r[k] = r[i] - x
        j[k] = j[i] - y
        r[i] += x
        j[i] += y
      }
  }
  if (inverse)
    for (let i = 0; i < n; i++) {
      r[i] /= n
      j[i] /= n
    }
}
export function windowAt(i: number, n: number, kind: number) {
  const w = (2 * Math.PI * i) / n,
    c = Math.cos(w)
  switch (kind) {
    case 0:
      return 0.5 - 0.5 * c
    case 1:
      return 0.54 - 0.46 * c
    case 2:
      return 0.42 - 0.5 * c + 0.08 * Math.cos(w * 2)
    case 3:
      return 0.35875 - 0.48829 * c + 0.14128 * Math.cos(w * 2) - 0.01168 * Math.cos(3 * w)
    default:
      return 1
  }
}
export function spectrum(x: Float32Array, n: number, kind = 0, ch = -1, start = 0) {
  const r = new Float64Array(n),
    j = new Float64Array(n)
  let sum = 0
  for (let i = 0; i < n; i++) {
    const w = windowAt(i, n, kind),
      index = (i + start) * 2
    sum += w
    r[i] = ((ch < 0 ? (x[index] + x[index + 1]) * 0.5 : x[index + ch]) || 0) * w
  }
  fft(r, j)
  return Float32Array.from({ length: n / 2 + 1 }, (_, k) =>
    db((Math.hypot(r[k], j[k]) * (k > 0 && k < n / 2 ? 2 : 1)) / sum)
  )
}
// Analysis and synthesis both use sqrt(periodic Hann). At half-hop the two squared windows sum to unity.
class WindowFFT {
  r: Float64Array
  j: Float64Array
  win: Float64Array
  constructor(readonly n: number) {
    this.r = new Float64Array(n)
    this.j = new Float64Array(n)
    this.win = Float64Array.from({ length: n }, (_, i) => Math.sin((Math.PI * i) / n))
  }
  analyze(x: Float32Array, c: number, start: number) {
    for (let i = 0; i < this.n; i++) this.r[i] = (x[(i + start) * 2 + c] || 0) * this.win[i]
    this.j.fill(0)
    fft(this.r, this.j)
  }
  power(k: number) {
    return ((this.r[k] ** 2 + this.j[k] ** 2) * 2) / this.n
  }
}
export function capture(x: Float32Array, hz: number, size: Profile['size']): Profile {
  if (x.length < 2) throw Error('empty')
  const w = new WindowFFT(size),
    power = Array<number>(size / 2 + 1).fill(0)
  let count = 0
  for (let i = 0; i <= Math.max(0, x.length / 2 - size); i += size / 2)
    for (let c = 0; c < 2; c++) {
      w.analyze(x, c, i)
      count++
      for (let k = 0; k < power.length; k++) power[k] += w.power(k)
    }
  return {
    schemaVersion: 1,
    hz,
    size,
    window: 'Hann',
    duration: x.length / (2 * hz),
    confidence: Math.min(1, count / 64),
    power: power.map((v) => v / count)
  }
}
export class Reducer {
  private window?: WindowFFT
  private input = new Float32Array(0)
  private out = new Float32Array(0)
  private gain: Float64Array[] = []
  private noise: Float64Array[] = []
  private prefix = new Float64Array(0)
  private index = 0
  private count = 0
  process(x: Float32Array, f: Effect, hz: number) {
    const p = f.params!,
      n = fftSizes[p.fft],
      m = n / 2
    if (this.window?.n !== n) {
      this.window = new WindowFFT(n)
      this.out = new Float32Array(n * 2)
      this.input = new Float32Array(n * 2)
      this.prefix = new Float64Array(m + 2)
      this.gain = [new Float64Array(m + 1), new Float64Array(m + 1)]
      this.noise = [new Float64Array(m + 1), new Float64Array(m + 1)]
      this.index = this.count = 0
    }
    const { input, out, window: w } = this
    for (let i = 0; i < x.length; i++) {
      input[n + this.index] = x[i]
      x[i] = out[this.index]
      if (++this.index < n) continue
      this.index = 0
      out.copyWithin(0, n)
      out.fill(0, n)
      const smooth = Math.min(0.995, p.temporal / 100),
        minGain = amp(Math.max(p.floor, -p.reduction)),
        ref = amp(p.noise) ** 2
      for (let c = 0; c < 2; c++) {
        const prefix = this.prefix,
          noise = this.noise[c],
          gain = this.gain[c]
        w.analyze(input, c, 0)
        for (let k = 0; k <= m; k++) {
          const v = w.power(k),
            pr = f.profile
          const base = pr ? (pr.power[Math.round((((k * hz) / n) * pr.size) / pr.hz)] ?? ref) : ref
          if (!this.count || !p.adaptive) noise[k] = base
          else
            noise[k] = Math.max(
              base * 0.2,
              Math.min(base * 16, noise[k] + (v - noise[k]) * (v < noise[k] ? 0.1 : 0.0002))
            )
          const raw = Math.max(
            minGain,
            Math.sqrt(Math.max(0, 1 - (p.sensitivity * noise[k]) / Math.max(v, 1e-20)))
          )
          prefix[k + 1] = prefix[k] + raw
        }
        for (let k = 0; k <= m; k++) {
          const l = Math.max(0, k - p.frequencySmooth),
            r = Math.min(m + 1, k + p.frequencySmooth + 1)
          const a = (prefix[r] - prefix[l]) / (r - l)
          const g = (gain[k] = p.reduction === 0 ? 1 : this.count ? smooth * gain[k] + (1 - smooth) * a : a)
          w.r[k] *= g
          w.j[k] *= g
          if (k > 0 && k < m) {
            w.r[n - k] *= g
            w.j[n - k] *= g
          }
        }
        fft(w.r, w.j, true)
        for (let k = 0; k < n; k++) out[2 * k + c] += w.r[k] * w.win[k]
      }
      input.copyWithin(0, n)
      this.count++
    }
  }
}
