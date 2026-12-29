import { peakLatency } from './interSample'
import { z } from 'zod'
import { filters, slopes, registry, isAdvanced, fftSizes, initial, type Kind } from './registry'
import type { Effect, Lane } from '../mixer/schema'
export const band = z.strictObject({
  type: z.enum(filters),
  frequency: z.number().min(20).max(20000),
  gain: z.number().min(-24).max(24),
  q: z.number().min(0.1).max(30),
  slope: z.literal(slopes),
  enabled: z.boolean(),
  bypass: z.boolean()
})
export type Band = z.infer<typeof band>
export const bell = (frequency: number, gain = 0, q = 1, type: Band['type'] = 'bell'): Band => ({
  type,
  frequency,
  gain,
  q,
  slope: 12,
  enabled: true,
  bypass: false
})
export const eqBands = () => [60, 120, 250, 500, 1000, 3200, 6500, 10000].map((f) => bell(f))
export const profile = z
  .strictObject({
    schemaVersion: z.literal(1),
    hz: z.int().min(8000).max(192000),
    size: z.literal(fftSizes),
    window: z.literal('Hann'),
    duration: z.number().positive(),
    confidence: z.number().min(0).max(1),
    power: z.array(z.number().nonnegative()).max(16385)
  })
  .refine((v) => v.power.length === v.size / 2 + 1)
export type Profile = z.infer<typeof profile>
export const ir = z.strictObject({
  name: z.string().max(255),
  hz: z.int().min(8000).max(192000),
  data: z.array(z.number().min(-8).max(8)).min(1).max(192000)
})
export type IR = z.infer<typeof ir>
export const extras = {
  padding: z.int().min(0).max(48).optional(),
  truePeak: z.boolean().optional(),
  anticipationMs: z.number().min(0).max(25).optional(),
  params: z.record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9]{0,31}$/), z.number()).optional(),
  bands: z.array(band).min(1).max(16).optional(),
  inputGainDb: z.number().min(-60).max(24).optional(),
  outputGainDb: z.number().min(-60).max(24).optional(),
  profile: profile.optional(),
  ir: ir.optional(),
  presetId: z.string().max(255).optional(),
  quality: z.enum(['standard', 'high']).optional(),
  range: z
    .strictObject({ start: z.number().nonnegative(), end: z.number().positive() })
    .refine((x) => x.end > x.start)
    .optional()
}
export function validEffect(f: {
  type: string
  padding?: number
  truePeak?: boolean
  anticipationMs?: number
  params?: Record<string, number>
  bands?: Band[]
  ir?: IR
  profile?: Profile
}) {
  if (
    (f.padding !== undefined && f.type !== 'deClick') ||
    (f.truePeak !== undefined && f.type !== 'limiter') ||
    (f.anticipationMs !== undefined && f.type !== 'compressor') ||
    (f.ir && f.type !== 'convolution') ||
    (f.profile && f.type !== 'reduce') ||
    (f.bands && f.type !== 'parametric')
  )
    return false
  if (!isAdvanced(f.type)) return f.params === undefined
  const defs = registry[f.type]
  return (
    !!f.params &&
    (f.type !== 'parametric' || !!f.bands) &&
    Object.keys(f.params).length === Object.keys(defs).length &&
    Object.entries(defs).every(([k, d]) => {
      const v = f.params![k]
      return (
        Number.isFinite(v) &&
        v >= d.min &&
        v <= d.max &&
        ((!d.options && d.step !== 1) || Number.isInteger(v))
      )
    })
  )
}
export function makeFX(type: Kind, p: Record<string, number> = {}, wet?: number): Effect {
  const mix =
    type === 'room' || type === 'convolution'
      ? 22
      : ['stereoDelay', 'slap', 'multiTap', 'echo', 'pingPong', 'filtered'].includes(type)
        ? 27
        : ['flanger', 'chorus', 'phaser'].includes(type)
          ? 45
          : 100
  return {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    type,
    latencySamples: 0,
    value: 0,
    enabled: true,
    bypass: false,
    wet: wet ?? mix,
    params: { ...initial(type), ...p },
    bands: type === 'parametric' ? eqBands() : undefined,
    inputGainDb: 0,
    outputGainDb: 0,
    quality: 'high'
  }
}
export function latency(f: Effect, hz: number) {
  if (!f.enabled || f.bypass) return 0
  const p = f.params!
  if (f.type === 'compressor') return Math.round(((f.anticipationMs ?? 0) * hz) / 1000)
  if (f.type === 'limiter') return Math.round((p.lookahead * hz) / 1000) + (f.truePeak ? peakLatency : 0)
  if (f.type === 'reduce') return fftSizes[p.fft]
  if (f.type === 'deClick') return p.length + 1 + (f.padding ?? 0)
  if (f.type === 'convolution') return 512
  return 0
}
export function tail(f: Effect, hz: number) {
  if (!f.enabled || f.bypass) return 0
  const p = f.params
  if (!p) return f.type === 'delay' ? Math.round((hz * f.value) / 1000) : 0
  if (f.type === 'room') return Math.ceil(hz * (p.decay + p.preDelay / 1000 + 0.12))
  if (f.type === 'convolution') return Math.ceil(hz * (f.ir ? f.ir.data.length / f.ir.hz : 0.65))
  if ('time' in p && 'sync' in p) {
    const repeats = p.feedback ? Math.ceil(Math.log(0.0001) / Math.log(Math.min(0.94, p.feedback / 100))) : 1
    return Math.min(8 * hz, Math.ceil((hz * repeats * Math.max(delayMs(p), delayMs(p, true))) / 1000))
  }
  return Math.ceil(hz * Math.min(3, p.release ? p.release / 500 : 0.25))
}
export function delayMs(p: Record<string, number>, right = false) {
  return p.sync
    ? Math.min(2000, (240000 / p.bpm / 2 ** (p.sync - 1)) * [1, 1.5, 2 / 3][p.rhythm])
    : right
      ? p.right
      : p.time
}
export const effectPath = (id: string, key: string) => 'fx/' + id + ':' + key
export function removeBandLanes(lanes: Lane[], removed: { effect: string; index: number }) {
  const prefix = effectPath(removed.effect, '')
  return lanes.flatMap((l) => {
    if (!l.path.startsWith(prefix)) return [l]
    const [n, key] = l.path.slice(prefix.length).split('.')
    if (!key || +n < removed.index) return [l]
    if (+n === removed.index) return []
    return [{ ...l, path: prefix + (+n - 1) + '.' + key }]
  })
}
export function autoKeys(f: Effect) {
  if (!isAdvanced(f.type)) return []
  return [
    'wet',
    'inputGainDb',
    'outputGainDb',
    ...Object.entries(registry[f.type])
      .filter(([, d]) => d.auto)
      .map(([k]) => k),
    ...(f.bands?.flatMap((_, i) => ['frequency', 'gain', 'q'].map((k) => i + '.' + k)) ?? [])
  ]
}
export function paramValue(f: Effect, k: string) {
  if (k === 'wet' || k === 'inputGainDb' || k === 'outputGainDb') return f[k] ?? 0
  const [i, key] = k.split('.')
  if (key) return f.bands![+i][key as 'frequency' | 'gain' | 'q']
  return f.params![k]
}
export function paramLimits(f: Effect, k: string): [number, number] {
  if (k === 'wet') return [0, 100]
  if (k.endsWith('GainDb')) return [-60, 24]
  if (k.includes('.')) return k.endsWith('.q') ? [0.1, 30] : k.endsWith('.gain') ? [-24, 24] : [20, 20000]
  const d = registry[f.type as Kind]?.[k]
  if (!d || !d.auto) throw Error('missing')
  return [d.min, d.max]
}
export function setParam(f: Effect, k: string, v: number): Effect {
  if (k === 'wet' || k === 'inputGainDb' || k === 'outputGainDb') return { ...f, [k]: v }
  const [i, key] = k.split('.')
  return key
    ? { ...f, bands: f.bands!.map((b, n) => (n === +i ? { ...b, [key]: v } : b)) }
    : { ...f, params: { ...f.params, [k]: v } }
}
