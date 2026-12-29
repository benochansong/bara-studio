import { db } from './dynamics'
import { spectrum } from './fft'
import { makeFX as fx } from './model'
import { voice, modes } from './presets'
import type { Effect } from '../mixer/schema'
export function analyze(x: Float32Array, hz: number) {
  if (!x.length || x.length % 2) throw Error('empty')
  let peak = 0,
    l = 0,
    r = 0,
    clips = 0,
    silent = 0
  const levels: number[] = [],
    hop = Math.round(hz * 0.05) * 2
  for (let i = 0; i < x.length; i += hop) {
    let sum = 0
    const end = Math.min(i + hop, x.length)
    for (let j = i; j < end; j += 2) {
      const a = x[j],
        b = x[j + 1]
      if (!Number.isFinite(a + b)) throw Error('nonfinite')
      l += a * a
      r += b * b
      sum += a * a + b * b
      peak = Math.max(peak, Math.abs(a), Math.abs(b))
      clips += Number(Math.abs(a) >= 1) + Number(Math.abs(b) >= 1)
    }
    const rms = db(Math.sqrt(sum / (end - i)))
    levels.push(rms)
    if (rms < -60) silent++
  }
  levels.sort((a, b) => a - b)
  const quantile = (q: number) => levels[Math.floor(q * levels.length)]
  const n = 8192,
    energy = new Float64Array(n / 2 + 1)
  let count = 0
  for (let i = 0; i <= Math.max(0, x.length / 2 - n); i += n / 2)
    for (let c = 0; c < 2; c++) {
      const bins = spectrum(x, n, 0, c, i)
      count++
      for (let k = 0; k < bins.length; k++) energy[k] += 10 ** (bins[k] / 10)
    }
  function power(from: number, to: number) {
    let sum = 0
    for (
      let k = Math.max(0, Math.ceil((from * n) / hz));
      k < Math.min(energy.length, Math.ceil((to * n) / hz));
      k++
    )
      sum += energy[k]
    return 10 * Math.log10(Math.max(1e-18, sum / (count * 3)))
  }
  function humScore(f: number) {
    const w = Math.max(2, hz / n)
    const delta =
      power(f - w, f + w) - Math.max(-95, power(f - 4 * w, f - 2 * w), power(f + 2 * w, f + 4 * w))
    return Math.min(1, Math.max(0, (delta - 4) / 22)) * Math.min(1, x.length / (hz * 2))
  }
  const a = humScore(50),
    b = humScore(60)
  return {
    peak: db(peak),
    rms: db(Math.sqrt((l + r) / x.length)),
    balance: db(Math.sqrt((r + 1e-15) / (l + 1e-15))),
    clips,
    silence: silent / levels.length,
    noise: quantile(0.1),
    range: quantile(0.95) - quantile(0.1),
    low: power(20, 90),
    mid: power(90, 4000),
    high: power(4000, 9000),
    air: power(9000, 20000),
    hum: a > b ? 50 : 60,
    confidence: Math.max(a, b)
  }
}
export type Analysis = ReturnType<typeof analyze>
export function enhance(a: Analysis, mode = 0, strength = 1): Effect[] {
  if (a.peak < -75) return []
  const chain: Effect[] = [],
    base = voice(mode)
  if (a.low > a.mid - 23 || mode === 2) chain.push(base[0])
  if (a.confidence > 0.6) chain.push(fx('deHum', { frequency: a.hum }))
  if ((a.noise > -63 && a.range > 9) || mode === 13)
    chain.push(
      fx('reduce', {
        noise: Math.max(-92, Math.min(-22, a.noise - 3)),
        reduction: Math.min(20, 7 * strength)
      })
    )
  if (a.range > 18 && a.noise > -68)
    chain.push(fx('expander', { threshold: Math.max(-70, Math.min(-30, a.noise + 4)), range: 9 * strength }))
  const eq = base.find((f) => f.type === 'parametric')!
  chain.push({ ...eq, bands: eq.bands?.map((b) => ({ ...b, gain: b.gain * strength })) })
  if (a.range > 8 || mode === 2) {
    const comp = base.find((f) => f.type === 'compressor')!
    chain.push({
      ...comp,
      params: {
        ...comp.params,
        threshold: Math.max(-48, Math.min(-10, a.rms + 3)),
        ratio: 1 + (comp.params!.ratio - 1) * strength
      }
    })
  }
  if (a.high > a.mid - 19 || mode === 2) chain.push(fx('deEsser', { range: 4 * strength }))
  chain.push(fx('limiter'))
  chain[0].inputGainDb = Math.max(-9, Math.min(9, -5 - a.peak))
  return chain.map((f) => ({ ...f, presetId: modes[mode] }))
}
