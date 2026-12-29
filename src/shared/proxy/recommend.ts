import type { MediaAsset } from '../project'
import type { ProxyOptimizationContext } from '../performance/policy'
import { profiles, scale } from './model'
export type Evidence = {
  averageSeekLatency: number | null
  previewPerformance: number | null
  decodePerformance: number | null
  layers: number
  drawMs: number | null
}
export function recommend(a: MediaAsset, e: Evidence, hardware: boolean, free: number, space: number) {
  const m = a.metadata,
    w = m.width ?? 0,
    h = m.height ?? 0,
    f = m.frameRate ?? 30
  const cost = w * h * 4
  const latency = e.averageSeekLatency ?? 0
  const struggling =
    (e.previewPerformance !== null && e.previewPerformance < Math.min(f, 30) * 0.8) || latency > 350
  const smooth =
    e.previewPerformance !== null &&
    e.previewPerformance >= Math.min(f, 30) * 0.95 &&
    e.averageSeekLatency !== null &&
    latency < 130
  const large = w * h >= 8000000 || (w * h >= 2000000 && f >= 50)
  const complex =
    (/hevc|h265|av1/i.test(m.codec ?? '') && !hardware) ||
    (m.bitDepth ?? 8) > 8 ||
    e.layers > 2 ||
    (e.drawMs ?? 0) > 33
  const supported =
    ['video', 'image'].includes(a.type) && w > 1 && h > 1 && !m.isAnimated && a.extension !== '.svg'
  const status = !supported
    ? 'unsupported'
    : space < Math.max(1048576, (m.duration ?? 0) * 1024000)
      ? 'space'
      : smooth
        ? 'original'
        : struggling && large
          ? 'strong'
          : struggling || large || (complex && free < 4096)
            ? 'recommended'
            : complex || w * h >= 2000000
              ? 'optional'
              : 'original'
  const size = free < 2048 ? '480' : struggling || free < 4096 ? '720' : '1080'
  const context: ProxyOptimizationContext = {
    mediaId: a.id,
    sourcePath: a.absolutePath,
    sourceRevision: a.modifiedAt,
    sourceResolution: [w, h],
    sourceFrameRate: m.frameRate,
    sourceCodec: m.codec,
    sourceBitDepth: m.bitDepth ?? null,
    sourceDuration: m.duration,
    decodePerformance: e.decodePerformance,
    averageSeekLatency: e.averageSeekLatency,
    previewPerformance: e.previewPerformance,
    hardwareDecodeAvailable: hardware,
    estimatedMemoryCost: cost,
    proxyRecommended: ['recommended', 'strong'].includes(status),
    preferredProxyResolution: scale(w, h, profiles.parse({ size })),
    preferredProxyCodec: a.type === 'image' ? 'png' : 'h264',
    cacheKey: a.thumbnailKey ?? '',
    cacheStatus: 'none'
  }
  return {
    context,
    status,
    size,
    reason: struggling ? 'delay' : smooth ? 'smooth' : large ? 'size' : complex ? 'cost' : 'light'
  } as const
}
