import { FilterBank, coefficients } from '../fx/filters'
import { bell, makeFX } from '../fx/model'
import { voice } from '../fx/presets'
import { db, reduction } from '../fx/dynamics'
import { voiceModes, source, target, type Program, type DuckingConfig as Config } from './model'
import { gainReduction, fillCurve } from './envelope'
import type { Channel } from '../mixer/schema'
export function enhance(c: Channel, p: Program) {
  const cfg = p.config,
    r = cfg.roles.find((a) => a.id === c.id)
  if (c.id === 'MASTER' && cfg.limit)
    return {
      ...c,
      inserts: [
        ...c.inserts,
        {
          ...makeFX('limiter', { ceiling: cfg.ceiling, threshold: cfg.ceiling }),
          id: 'auto-limit',
          truePeak: true,
          inputGainDb: p.mixerAdjustments
            .filter((a) => a.id === 'MASTER' && a.startSample === 0 && a.endSample === p.length)
            .reduce((s, x) => s + x.gain, 0)
        }
      ]
    }
  if (!r || !source(r) || r.kind === 'important' || cfg.enhancement === 'Off') return c
  const v = voice([0, 0, 1, 8, 3, 4, 5, 6, 11, 7, 2][voiceModes.indexOf(cfg.enhancement)])
  const rack = [
    v[0],
    v[1],
    v[2],
    makeFX('gate'),
    v.find((f) => f.type === 'deEsser') ?? makeFX('deEsser'),
    makeFX('reduce'),
    v.at(-1)!
  ]
  return {
    ...c,
    inserts: [
      ...c.inserts,
      ...[0, 5, 3, 1, 2, 4, 6]
        .filter((i) => cfg.wet[i])
        .map((i) => ({ ...rack[i], id: 'auto-' + i, wet: cfg.wet[i] }))
    ]
  }
}
export const live = (p: Program) => p.config.mode === 'external' || p.config.mode === 'internal'
export function dependencies(p: Program, id: string) {
  if (!p.config.enabled || !live(p) || !p.config.roles.some((r) => r.id === id && target(r))) return []
  return p.config.mode === 'internal'
    ? [id]
    : p.duckingRelationships.filter((x) => x.target === id && x.depth).map((x) => x.source)
}
export class Detector {
  private filter = new FilterBank()
  private power = 0
  private env = 0
  private held = 0
  readonly bank
  constructor(
    readonly c: Config,
    readonly hz: number
  ) {
    const type = c.detectionFilter
    this.bank = (
      type === 'off'
        ? []
        : type === 'voice'
          ? [bell(140, 0, 0.707, 'highPass'), bell(5000, 0, 0.707, 'lowPass')]
          : [{ ...bell(c.frequency, c.filterGain, c.q, type), slope: c.slope }]
    ).flatMap((b) => coefficients(b, hz))
  }
  process(x: Float32Array, cap: number) {
    const { c, hz } = this,
      ms = (v: number) => (v * hz) / 1000
    const atk = 1 - Math.exp(-1 / ms(c.attackMs)),
      rel = 1 - Math.exp(-1 / ms(c.releaseMs)),
      rms = 1 - Math.exp(-1 / ms(c.windowMs)),
      hold = Math.round(ms(c.holdMs)),
      p = { threshold: c.sideThreshold, ratio: c.ratio, knee: c.knee }
    const curve = new Float32Array(x.length / 2)
    this.filter.process(x, this.bank)
    for (let i = 0; i < x.length; i += 2) {
      const v = Math.max(Math.abs(x[i]), Math.abs(x[i + 1]))
      this.power += (v * v - this.power) * rms
      const d = Math.min(
        cap,
        c.maximumReductionDb,
        reduction(db(c.detector === 'peak' ? v : Math.sqrt(this.power)), p)
      )
      if (d >= this.env) {
        this.held = hold
        this.env += (d - this.env) * atk
      } else if (this.held > 0) this.held--
      else this.env += (d - this.env) * rel
      curve[i / 2] = this.env
    }
    return curve
  }
}
export type ReductionMeter = {
  id: string
  at: number
  input: number
  output: number
  side: number
  current: number
  max: number
  average: number
  recovery: number
}
export type Trace = (id: string, at: number, values: Float32Array, listen: Float32Array) => void
export class AutoDuckingEngine {
  metering = true
  private detectors = new Map<string, Detector>()
  private eq = new Map<string, FilterBank>()
  private keys = new Map<string, Float32Array>()
  meters: ReductionMeter[] = []
  trace?: Trace
  listen?: string
  readonly look: number
  constructor(
    readonly p: Program,
    readonly hz: number
  ) {
    this.look = Math.round((hz * p.config.lookaheadMs) / 1000)
  }
  reset() {
    this.detectors.clear()
    this.eq.clear()
  }
  begin() {
    this.keys.clear()
    this.meters = []
  }
  end(id: string, base: number, end: Map<string, number>) {
    const src = dependencies(this.p, id)
    return src.length ? Math.max(base, ...src.map((k) => end.get(k) ?? base)) + this.look : base
  }
  adjustClip(id: string, data: Float32Array, at: number) {
    const adjustments = this.p.mixerAdjustments.filter((a) => a.clipId === id)
    if (!adjustments.length) return
    for (let i = 0; i < data.length; i += 2) {
      const n = ((at + i / 2) * this.p.hz) / this.hz
      let v = 0
      for (const a of adjustments)
        if (n >= a.startSample && n < a.endSample)
          v += a.gain * (a.fade ? Math.min(1, (n - a.startSample) / a.fade, (a.endSample - n) / a.fade) : 1)
      const g = gainReduction(-Math.min(48, v))
      data[i] *= g
      data[i + 1] *= g
    }
  }
  private dynamic(id: string, x: Float32Array, curve: Float32Array) {
    let bank = this.eq.get(id)
    if (!bank) this.eq.set(id, (bank = new FilterBank()))
    const c = this.p.config,
      mode = c.selective
    const pairs =
      mode === 'multiBand'
        ? [
            [c.low, c.bandQ],
            [c.center, c.bandQ],
            [c.high, c.bandQ]
          ]
        : mode === 'range'
          ? [[Math.sqrt(c.low * c.high), Math.min(20, Math.sqrt(c.low * c.high) / (c.high - c.low))]]
          : mode === 'voiceBand'
            ? [[1300, 0.45]]
            : [[c.center, c.bandQ]]
    for (let i = 0; i < curve.length; i += 32) {
      const d = curve[Math.min(curve.length - 1, i + 16)]
      bank.process(
        x.subarray(i * 2, i * 2 + 64),
        pairs.flatMap(([f, q]) => coefficients(bell(f, -d, q), this.hz))
      )
    }
  }
  process(
    id: string,
    x: Float32Array,
    start: number,
    base: number,
    end: Map<string, number>,
    align: (key: string, data: Float32Array, delay: number) => Float32Array
  ) {
    const { p, hz } = this,
      c = p.config,
      r = c.roles.find((x) => x.id === id),
      scale = p.hz / hz,
      shift = end.get(id)!,
      n = start - shift,
      size = x.length / 2
    const inRange = (a: { id: string; startSample: number; endSample: number }) =>
      a.id === id && a.endSample >= n * scale && a.startSample < (n + size) * scale
    const levels = [
      ...p.levelingAdjustments.filter(inRange),
      ...p.mixerAdjustments.filter(
        (a) =>
          !a.clipId &&
          inRange(a) &&
          !(id === 'MASTER' && c.limit && a.startSample === 0 && a.endSample === p.length)
      )
    ]
    const trim =
      (r?.trim ?? 0) + (r && source(r) && r.kind !== 'important' && c.enhancement !== 'Off' ? c.output : 0)
    if (levels.length || trim) {
      const gains = new Float32Array(size).fill(trim)
      for (const a of levels) {
        for (
          let i = Math.max(0, Math.ceil(a.startSample / scale - n));
          i < Math.min(size, a.endSample / scale - n);
          i++
        ) {
          const t = (n + i) * scale
          gains[i] +=
            a.gain * (a.fade ? Math.min(1, (t - a.startSample) / a.fade, (a.endSample - t) / a.fade) : 1)
        }
      }
      for (let i = 0; i < size; i++) {
        const g = gainReduction(-Math.min(48, gains[i]))
        x[2 * i] *= g
        x[2 * i + 1] *= g
      }
    }
    if (!r) return
    if (source(r)) {
      if (live(p) || this.listen || this.metering) this.keys.set(id, x.slice())
      return
    }
    if (!target(r)) return
    const env = p.generatedEnvelopes.find((e) => e.targetTrackId === id)
    const curve = new Float32Array(size),
      listen = new Float32Array(x.length)
    const links = p.duckingRelationships.filter((a) => a.target === id)
    if (live(p) || this.listen) {
      const sources = c.mode === 'internal' ? [id] : links.map((l) => l.source)
      const priority = new Uint8Array(size).fill(5)
      for (const k of sources) {
        const link = links.find((a) => a.source === k),
          key = JSON.stringify([k, id]),
          rank = c.roles.find((y) => y.id === k)?.priority ?? 4
        let d = this.detectors.get(key)
        if (!d) this.detectors.set(key, (d = new Detector(c, hz)))
        const data = k === id ? x : (this.keys.get(k) ?? new Float32Array(x.length))
        const pcm = align(
          'key/' + key,
          data,
          Math.max(0, shift - (live(p) ? this.look : 0) - (k === id ? base : (end.get(k) ?? 0)))
        ).slice()
        const gain = d.process(pcm, link?.depth ?? c.maximumReductionDb)
        for (let i = 0; i < pcm.length; i++) listen[i] += pcm[i]
        for (let i = 0; i < size; i++) {
          const v = gain[i]
          if (c.combine === 'priority' && v > 0.01 && rank < priority[i]) {
            priority[i] = rank
            curve[i] = v
          } else if (c.combine === 'weighted')
            curve[i] = Math.min(c.maximumReductionDb, curve[i] + v * (link?.weight ?? 1))
          else if (c.combine !== 'priority' || rank === priority[i])
            curve[i] = Math.max(curve[i], v * (c.combine === 'custom' ? (link?.weight ?? 1) : 1))
        }
      }
    }
    if (this.metering && !live(p) && !this.listen)
      for (const link of links) {
        const a = this.keys.get(link.source)
        if (a) for (let i = 0; i < a.length; i++) listen[i] += a[i]
      }
    if (shift > base) x.set(align('duck/' + id, x, shift - base))
    if (!live(p) && env?.enabled) fillCurve(curve, env.points, n, scale, c.maximumReductionDb)
    for (const a of p.protections.filter(inRange)) {
      const b = Math.max(0, Math.ceil(a.startSample / scale - n)),
        e = Math.min(size, Math.ceil(a.endSample / scale - n))
      if (
        a.priority === 0 ||
        links.every((l) => (c.roles.find((y) => y.id === l.source)?.priority ?? 1) >= a.priority)
      )
        curve.fill(0, b, e)
    }
    this.trace?.(id, n, curve, listen)
    const step = Math.round(hz / 10),
      input = this.metering ? x.slice() : x
    if (c.selective !== 'full') this.dynamic(id, x, curve)
    else {
      let previous = 0,
        g = 1
      for (let i = 0; i < size; i++) {
        if (previous !== curve[i]) {
          previous = curve[i]
          g = gainReduction(previous)
        }
        if (g !== 1) {
          x[i * 2] *= g
          x[i * 2 + 1] *= g
        }
      }
    }
    if (this.metering)
      for (let i = 0; i < size; i += step) {
        const e = Math.min(i + step, size)
        let before = 0,
          after = 0,
          max = 0,
          sum = 0,
          side = 0
        for (let j = i; j < e; j++) {
          before = Math.max(before, Math.abs(input[2 * j]), Math.abs(input[2 * j + 1]))
          after = Math.max(after, Math.abs(x[2 * j]), Math.abs(x[2 * j + 1]))
          side = Math.max(side, Math.abs(listen[2 * j]), Math.abs(listen[2 * j + 1]))
          max = Math.max(max, curve[j])
          sum += curve[j]
        }
        const current = curve[e - 1]
        this.meters.push({
          id,
          at: n + i,
          input: db(before),
          output: db(after),
          side: db(side),
          max,
          average: sum / (e - i),
          current,
          recovery: 1 - current / Math.max(0.001, current, env?.appliedReductionDb || c.maximumReductionDb)
        })
      }
    if (this.listen === id) x.set(listen)
  }
}
