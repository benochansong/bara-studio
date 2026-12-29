import type { MediaAsset } from '../../../shared/project'
export type Observations = {
  seeks: number
  averageSeekLatency: number | null
  previewPerformance: number | null
  decodePerformance: number | null
  drawMs: number | null
  layers: number
}
export const empty = (): Observations => ({
  seeks: 0,
  averageSeekLatency: null,
  previewPerformance: null,
  decodePerformance: null,
  drawMs: null,
  layers: 0
})
export function mediaRevision(a: MediaAsset) {
  return JSON.stringify([
    a.id,
    a.absolutePath,
    a.bytes,
    a.modifiedAt,
    a.thumbnailKey,
    a.streams?.v,
    a.streams?.a
  ])
}
// Store only aggregate observations. Frame callbacks measure playback throughput, not maximum decoder throughput.
export class ObservationsByMedia {
  private samples = new Map<string, Observations>()
  get(a: MediaAsset) {
    return this.samples.get(mediaRevision(a)) ?? empty()
  }
  private entry(a: MediaAsset) {
    const k = mediaRevision(a),
      s = this.samples.get(k) ?? empty()
    this.samples.delete(k)
    if (this.samples.size >= 512) this.samples.delete(this.samples.keys().next().value!)
    this.samples.set(k, s)
    return s
  }
  seek(a: MediaAsset, ms: number) {
    if (!Number.isFinite(ms) || ms < 0) return
    const s = this.entry(a)
    s.seeks++
    s.averageSeekLatency = (s.averageSeekLatency ?? 0) + (ms - (s.averageSeekLatency ?? 0)) / s.seeks
  }
  playback(a: MediaAsset, fps: number, videoFps: number | null, draw: number, layers: number) {
    if (!Number.isFinite(fps) || fps < 0 || !Number.isFinite(draw)) return
    const s = this.entry(a)
    s.previewPerformance = fps
    s.decodePerformance = videoFps
    s.drawMs = draw
    s.layers = layers
  }
}
export const telemetry = new ObservationsByMedia()
