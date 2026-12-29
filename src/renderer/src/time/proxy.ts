import type { Layer } from '../preview/provider'
import type { FrameRate } from '../../../shared/project'
const chunks = new WeakMap<Layer, Layer>()
export function segment(l: Layer, n: number, r: FrameRate) {
  if (!l.remapped) return l
  const prev = chunks.get(l)
  if (prev && prev.start <= n && prev.end > n) return prev
  const length = Math.min(300, Math.ceil((5 * r.num) / r.den)),
    first = l.visibleStart ?? l.start
  const start = first + Math.floor((n - first) / length) * length
  const next = {
    ...l,
    start,
    end: Math.min(l.end, start + length),
    speed: 1,
    offset: 0,
    hold: undefined,
    proxy: true
  }
  chunks.set(l, next)
  return next
}
type Flight = { id: string; ready: Promise<Blob | null>; refs: number; done: boolean }
export class Proxies {
  private cache = new Map<string, Flight>()
  clear() {
    for (const f of this.cache.values()) if (!f.done) void window.studio?.timeProxy({ cancel: f.id })
    this.cache.clear()
  }
  async load(l: Layer, r: FrameRate, signal?: AbortSignal) {
    const c = l.remapped!
    const key = JSON.stringify([
      l.asset.modifiedAt,
      l.asset.thumbnailKey,
      c.assetId,
      c.type,
      c.sourceInFrame,
      c.sourceOutFrame,
      c.sourceSeconds,
      c.sourceRate,
      c.streams,
      c.startFrame,
      c.durationFrames,
      c.holdSeconds,
      c.remap,
      l.start,
      l.end,
      r
    ])
    let entry = this.cache.get(key)
    if (!entry) {
      const id = crypto.randomUUID()
      const ready = window
        .studio!.timeProxy({ id, rate: r, clip: c, start: l.start, count: l.end - l.start })
        .then((bytes) =>
          bytes ? new Blob([bytes], { type: l.audioOnly ? 'audio/wav' : 'video/mp4' }) : null
        )
        .catch(() => null)
      entry = { id, ready, refs: 0, done: false }
      this.cache.set(key, entry)
      const f = entry
      void ready.then((blob) => {
        f.done = true
        if (!blob && this.cache.get(key) === f) this.cache.delete(key)
        for (const [k, v] of this.cache) {
          if (this.cache.size <= 6) break
          if (v.done) this.cache.delete(k)
        }
      })
    }
    const f = entry
    f.refs++
    signal?.addEventListener(
      'abort',
      () => {
        if (!--f.refs && !f.done) {
          this.cache.delete(key)
          void window.studio?.timeProxy({ cancel: f.id })
        }
      },
      { once: true }
    )
    return f.ready
  }
}
