import { db } from '../fx/dynamics'
import { FilterBank, coefficients } from '../fx/filters'
import { bell } from '../fx/model'
import type { DuckingConfig as Config, SpeechRegion as Region, AudioAutomationPlan } from './model'

export type Frame = { at: number; rms: number; peak: number; band: number; zcr: number }
export interface VoiceActivityDetector {
  push(x: Float32Array): void
  finish(id: string): Detection
}
export type Detection = {
  regions: Region[]
  stats: AudioAutomationPlan['analysisResults'][number]
  frames: Frame[]
  balance: number
}
export const isSpeech = (r: Region) => r.status === 'speech' || r.status === 'manual'
export const uid = () => crypto.randomUUID()
export function interval(
  sourceTrackId: string,
  startSample: number,
  endSample: number,
  detectionSource = 'manual'
): Region {
  return {
    id: uid(),
    sourceTrackId,
    startSample,
    endSample,
    detectionSource,
    status: 'manual',
    manuallyEdited: true,
    locked: false,
    averageLevel: -180,
    peakLevel: -180,
    confidence: 1
  }
}
export class PCMDetector implements VoiceActivityDetector {
  private filter = new FilterBank()
  private bank
  private len: number
  private hop: number
  private ring: Float64Array
  private pos = 0
  private sum = 0
  private voice = 0
  private crosses = 0
  private left = 0
  private right = 0
  private last = 0
  private highest = 0
  private peakAt = 0
  private peak = 0
  private prevPeak = 0
  private frames: Frame[] = []
  constructor(
    readonly hz: number,
    readonly c: Config,
    readonly offset = 0
  ) {
    this.len = Math.round((hz * c.windowMs) / 1000)
    this.hop = Math.round((hz * c.hopMs) / 1000)
    this.ring = new Float64Array(this.len * 3)
    this.bank = [bell(130, 0, 0.707, 'highPass'), bell(4000, 0, 0.707, 'lowPass')].flatMap((b) =>
      coefficients(b, hz)
    )
  }
  push(x: Float32Array) {
    const y = x.slice()
    this.filter.process(y, this.bank)
    for (let i = 0; i < x.length; i += 2) {
      const a = x[i],
        b = x[i + 1],
        v = (a * a + b * b) / 2,
        w = (y[i] ** 2 + y[i + 1] ** 2) / 2,
        k = (this.pos % this.len) * 3,
        z = Number(a < 0 !== this.last < 0)
      if (!Number.isFinite(v + w)) throw Error('nonfinite')
      const peak = Math.max(Math.abs(a), Math.abs(b))
      if (peak > this.highest) {
        this.highest = peak
        this.peakAt = this.offset + this.pos
      }
      this.last = a
      this.left += a * a
      this.right += b * b
      this.sum += v - this.ring[k]
      this.voice += w - this.ring[k + 1]
      this.crosses += z - this.ring[k + 2]
      this.ring[k] = v
      this.ring[k + 1] = w
      this.ring[k + 2] = z
      this.peak = Math.max(this.peak, Math.abs(a), Math.abs(b))
      if (++this.pos % this.hop === 0) this.emit()
    }
  }
  private emit() {
    const count = Math.min(this.len, this.pos)
    this.frames.push({
      at: this.offset + Math.floor((this.pos - 1) / this.hop) * this.hop,
      rms: db(Math.sqrt(Math.max(0, this.sum / count))),
      peak: db(Math.max(this.prevPeak, this.peak)),
      band: db(Math.sqrt(Math.max(0, this.voice / count))),
      zcr: this.crosses / count
    })
    this.prevPeak = this.peak
    this.peak = 0
  }
  finish(id: string): Detection {
    if (this.pos % this.hop) this.emit()
    const f = this.frames,
      c = this.c,
      dist = f.map((x) => x.rms).sort((a, b) => a - b),
      pct = (v: number) => dist[Math.floor(dist.length * v)] ?? -180
    const floor = c.noiseFloor ? pct(0.1) : -180,
      base = c.thresholdDb + (50 - c.sensitivity) * 0.3
    const threshold =
      ['adaptive', 'combined'].includes(c.detectionMode) && floor < base + 3
        ? Math.max(base, Math.min(base + 9, floor + 8))
        : base
    const regions: Region[] = [],
      wave: number[] = [],
      stride = Math.max(1, Math.ceil(f.length / 5000))
    let peak = -180,
      energy = 0,
      on = false,
      start = 0,
      smooth = 0
    const add = (i: number, j: number, active: boolean) => {
      if (j <= i) return
      let sum = 0,
        max = -180,
        likely = 0
      for (let k = i; k < j; k++) {
        const v = f[k]
        sum += 10 ** (v.rms / 10)
        max = Math.max(max, v.peak)
        if (v.band > v.rms - 9 && v.zcr < 0.38) likely++
      }
      const avg = 10 * Math.log10(sum / (j - i)),
        duration = (j - i) * c.hopMs
      const status: Region['status'] = active
        ? duration < c.minimumSpeechMs || (c.ignoreClicks && duration < 60)
          ? 'possible'
          : c.detectionMode === 'weighted' && likely < (j - i) * 0.3
            ? 'review'
            : 'speech'
        : max < -85
          ? 'silence'
          : 'noise'
      const r: Region = {
        ...interval(id, f[i].at, f[j]?.at ?? this.offset + this.pos, 'pcm/' + c.detectionMode),
        status,
        manuallyEdited: false,
        averageLevel: avg,
        peakLevel: max,
        confidence: active
          ? Math.min(1, 0.2 + (likely / (j - i)) * 0.5 + Math.max(0, avg - threshold) / 50)
          : 0
      }
      const prev = regions.at(-2),
        gap = regions.at(-1)
      if (
        c.merge &&
        isSpeech(r) &&
        prev &&
        isSpeech(prev) &&
        gap &&
        ((gap.endSample - gap.startSample) * 1000) / this.hz < c.minimumSilenceMs
      ) {
        const a = prev.endSample - prev.startSample,
          b = r.endSample - r.startSample
        prev.averageLevel =
          10 * Math.log10((10 ** (prev.averageLevel / 10) * a + 10 ** (avg / 10) * b) / (a + b))
        prev.endSample = r.endSample
        prev.peakLevel = Math.max(prev.peakLevel, max)
        regions.pop()
      } else regions.push(r)
    }
    const decay = c.smoothingMs ? Math.exp(-c.hopMs / c.smoothingMs) : 0
    for (let i = 0; i < f.length; i++) {
      const x = f[i],
        j = Math.floor(i / stride)
      wave[j] = Math.max(wave[j] ?? 0, 10 ** (x.peak / 20))
      energy += 10 ** (x.band / 10)
      peak = Math.max(peak, x.peak)
      const v =
        c.detectionMode === 'weighted'
          ? x.band
          : c.detectionMode === 'energy'
            ? 10 * Math.log10(10 ** (x.rms / 10) * this.len)
            : x.rms
      smooth = smooth * decay + (1 - decay) * 10 ** (v / 10)
      const active: boolean = 10 * Math.log10(smooth) >= threshold - (on ? c.hysteresisDb : 0)
      if (active !== on) {
        add(start, i, on)
        start = i
        on = active
      }
    }
    add(start, f.length, on)
    const rms = db(Math.sqrt((this.left + this.right) / (2 * Math.max(1, this.pos))))
    return {
      regions,
      frames: f,
      balance: Math.min(80, Math.abs(db(Math.sqrt(this.left)) - db(Math.sqrt(this.right)))),
      stats: {
        id,
        peakAt: this.peakAt,
        peak,
        rms,
        band: 10 * Math.log10(Math.max(1e-18, energy / Math.max(1, f.length))),
        threshold,
        floor,
        range: pct(0.95) - pct(0.1),
        wave
      }
    }
  }
}
export function preserve(regions: Region[], edits: Region[]) {
  const out: Region[] = []
  const grouped = new Map<string, Region[]>()
  for (const e of edits
    .filter((r) => r.locked || r.manuallyEdited)
    .sort((a, b) => a.startSample - b.startSample)) {
    const list = grouped.get(e.sourceTrackId) ?? []
    list.push(e)
    grouped.set(e.sourceTrackId, list)
    out.push(e)
  }
  for (const r of regions) {
    let start = r.startSample
    for (const e of grouped.get(r.sourceTrackId) ?? []) {
      if (e.startSample >= r.endSample) break
      if (e.endSample <= start) continue
      if (e.startSample > start) out.push({ ...r, id: uid(), startSample: start, endSample: e.startSample })
      start = Math.max(start, e.endSample)
    }
    if (start < r.endSample) out.push({ ...r, startSample: start })
  }
  return out.sort((a, b) => a.startSample - b.startSample)
}
