import type { Options, Capabilities } from '../engine'
export const profiles = [
  'automatic',
  'low',
  'balanced',
  'fast',
  'quality',
  '4k',
  'long',
  'shorts',
  'motion',
  'ai',
  'amf',
  'nvenc',
  'qsv',
  'cpu',
  'custom'
] as const
export type Profile = (typeof profiles)[number]
export type VideoDevice = Options['device']
export const pressures = ['normal', 'elevated', 'high', 'critical'] as const
export function pressure(free: number, total: number) {
  const ratio = free / Math.max(total, 1)
  return free < 512 || ratio < 0.03
    ? 'critical'
    : free < 1536 || ratio < 0.08
      ? 'high'
      : ratio < 0.16
        ? 'elevated'
        : 'normal'
}
export function concurrency(workers: number, free: number, total: number) {
  const n = pressure(free, total)
  return n === 'critical' || n === 'high' ? 1 : n === 'elevated' ? Math.min(2, workers) : workers
}
export type TestRecord = {
  width: number
  height: number
  fps: number
  frames: number
  elapsedMs: number
  testedAt: number
  verified: boolean
  reason?: string
}
export function pickEncoder(o: Options, c: Capabilities, codec: string) {
  const soft = o.video === 'dnxhr' ? 'dnxhd' : o.video
  const allowed =
    o.quality !== 'twoPass' &&
    o.quality !== 'lossless' &&
    o.pixel === 'yuv420p' &&
    ['h264', 'hevc', 'av1'].includes(codec)
  const candidates: VideoDevice[] = o.device === 'auto' ? ['amf', 'nvenc', 'qsv'] : [o.device]
  const tested = allowed
    ? candidates.filter(
        (d) =>
          d !== 'cpu' &&
          c.runtime[codec + '_' + d] === 'supported' &&
          c.tests?.[codec + '_' + d]?.verified !== false
      )
    : []
  const time = (k: string) => c.tests?.[codec + '_' + k]?.elapsedMs ?? Infinity
  if (o.device === 'auto') tested.sort((a, b) => time(a) - time(b))
  const selected = tested[0] ? codec + '_' + tested[0] : soft
  return {
    selected,
    soft,
    hardware: !!tested.length,
    reason: o.device === 'cpu' ? 'manual' : !allowed ? 'format' : tested.length ? 'tested' : 'unavailable'
  }
}
export type RenderPerformance = {
  prepareMs?: number
  selected?: string
  decodeMs: number
  composeMs: number
  pipeMs: number
  encodeMs: number
  validationMs: number
  nativeStillCount: number
  stillHits: number
  fallbackEvents: string[]
  peakRssMiB: number
  hardwareDecodeFrames: number
}
export type ProxyOptimizationContext = {
  mediaId: string
  sourcePath: string
  sourceRevision: string
  sourceResolution: [number, number]
  sourceFrameRate: number | null
  sourceCodec: string | null
  sourceBitDepth: number | null
  sourceDuration: number | null
  decodePerformance: number | null
  averageSeekLatency: number | null
  previewPerformance: number | null
  hardwareDecodeAvailable: boolean
  estimatedMemoryCost: number
  proxyRecommended: boolean
  preferredProxyResolution: [number, number]
  preferredProxyCodec: string
  cacheKey: string
  cacheStatus: 'none' | 'ready' | 'stale'
}
