import { type Item, seconds } from '../../shared/library/model'
import { preview, safe } from './assets'
export function thumbnail(pcm: Float32Array | Int16Array, hz = 48000) {
  const wave = new Array<number>(64).fill(0)
  let peak = 0,
    peakTime = 0
  const scale = pcm instanceof Float32Array ? 1 : 1 / 32768
  for (let i = 0; i < pcm.length; i += 2) {
    const v = Math.max(Math.abs(pcm[i]), Math.abs(pcm[i + 1])) * scale
    if (v > peak) {
      peak = v
      peakTime = i / (2 * hz)
    }
    const k = Math.floor((i * wave.length) / pcm.length)
    wave[k] = Math.max(wave[k], v)
  }
  return { wave: wave.map((v) => Math.round(v * 10000) / 10000), peakTime }
}
export class Audition {
  private cache = new Map<string, Float32Array>()
  private size = 0
  private readonly limit = 16 * 1024 * 1024
  clear() {
    this.cache.clear()
    this.size = 0
  }
  async read(a: Item, ff: string, start: number, length: number, signal: AbortSignal) {
    await safe(a)
    const key = JSON.stringify([
      a.asset.absolutePath,
      a.asset.modifiedAt,
      a.asset.bytes,
      a.asset.streams?.a,
      start,
      Math.min(length, seconds(a) - start)
    ])
    const cached = this.cache.get(key)
    if (cached) {
      this.cache.delete(key)
      this.cache.set(key, cached)
      return cached
    }
    const pcm = await preview(a, ff, start, length, signal)
    signal.throwIfAborted()
    if (pcm.byteLength > this.limit || this.cache.has(key)) return pcm
    while (this.size + pcm.byteLength > this.limit && this.cache.size) {
      const first = this.cache.keys().next().value!
      this.size -= this.cache.get(first)!.byteLength
      this.cache.delete(first)
    }
    this.cache.set(key, pcm)
    this.size += pcm.byteLength
    return pcm
  }
}
