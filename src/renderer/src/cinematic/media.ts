import { assetUrl } from '../../../shared/media'
import { clipTime } from '../../../shared/time/mapping'
import type { MediaAsset } from '../../../shared/project'
import type { Scene } from '../../../shared/cinematic/analyze'
import { type CameraSubject, type Tracking } from '../../../shared/cinematic/schema'
import { follow, detect, type ProxyFrame } from '../../../shared/cinematic/vision'
import type { Picture } from '../preview/render'
function wait(el: HTMLVideoElement, event: string, signal: AbortSignal) {
  return new Promise<void>((ok, no) => {
    signal.throwIfAborted()
    const timer = setTimeout(fail, 15000)
    function finish() {
      clearTimeout(timer)
      el.removeEventListener(event, end)
      el.removeEventListener('error', fail)
      signal.removeEventListener('abort', fail)
    }
    function end() {
      finish()
      ok()
    }
    function fail() {
      finish()
      no(Error('decode'))
    }
    signal.addEventListener('abort', fail, { once: true })
    el.addEventListener(event, end)
    el.addEventListener('error', fail)
  })
}
export async function open(m: MediaAsset, signal: AbortSignal) {
  const url = assetUrl(m.id, m.thumbnailKey)
  signal.throwIfAborted()
  if (m.type === 'image') {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.src = url
    await img.decode()
    signal.throwIfAborted()
    return img
  }
  const v = document.createElement('video')
  v.muted = true
  v.crossOrigin = 'anonymous'
  v.preload = 'auto'
  signal.addEventListener(
    'abort',
    () => {
      v.pause()
      v.removeAttribute('src')
      v.load()
    },
    { once: true }
  )
  const ready = wait(v, 'loadeddata', signal)
  v.src = url
  await ready
  return v
}
export async function seek(pic: Picture, time: number, signal: AbortSignal) {
  if (pic instanceof HTMLVideoElement) {
    const t = Math.max(0, Math.min(pic.duration - 0.001, time))
    if (pic.seeking || Math.abs(t - pic.currentTime) > 0.0001) {
      const ready = wait(pic, 'seeked', signal)
      pic.currentTime = t
      await ready
    }
  }
  signal.throwIfAborted()
  return pic
}
export function proxy(pic: Picture, max = 240): ProxyFrame {
  const w = pic instanceof HTMLImageElement ? pic.naturalWidth : pic.videoWidth,
    h = pic instanceof HTMLImageElement ? pic.naturalHeight : pic.videoHeight
  const c = document.createElement('canvas'),
    scale = max / Math.max(w, h)
  c.width = Math.max(1, Math.round(w * scale))
  c.height = Math.max(1, Math.round(h * scale))
  const ctx = c.getContext('2d')!
  ctx.drawImage(pic, 0, 0, c.width, c.height)
  return ctx.getImageData(0, 0, c.width, c.height)
}
export class Analyzer {
  private cache = new Map<string, CameraSubject[]>()
  async read(r: Scene, fps: number, signal: AbortSignal) {
    const key = r.sourceKey,
      hit = this.cache.get(key)
    if (hit) {
      this.cache.delete(key)
      this.cache.set(key, hit)
      return structuredClone(hit)
    }
    const control = new AbortController(),
      stop = AbortSignal.any([signal, control.signal])
    let worker: Worker | undefined
    try {
      const img = await open(r.m!, stop),
        frame = proxy(await seek(img, clipTime(r.c, fps, 0), stop))
      let found: CameraSubject[]
      try {
        worker = new Worker(new URL('./detect.worker.ts', import.meta.url), { type: 'module' })
        const bg = worker
        found = await new Promise<CameraSubject[]>((ok, no) => {
          bg.onmessage = (e) => ok(e.data)
          bg.onerror = () => no(Error('worker'))
          stop.addEventListener('abort', () => no(Error('cancel')), { once: true })
          bg.postMessage(frame)
        })
      } catch {
        stop.throwIfAborted()
        found = detect(frame)
      }
      this.cache.set(key, found)
      if (this.cache.size > 160) this.cache.delete(this.cache.keys().next().value!)
      return structuredClone(found)
    } finally {
      control.abort()
      worker?.terminate()
    }
  }
}
export async function track(
  r: Scene,
  fps: number,
  n: number,
  subjects: CameraSubject[],
  k: Tracking,
  direction: 'Both' | 'Forward' | 'Backward',
  signal: AbortSignal,
  progress: (n: number) => void
) {
  const pic = await open(r.m!, signal),
    duration = r.c.durationFrames,
    steps = Math.min(3000, Math.ceil((duration / fps) * 10)),
    time = (i: number) => clipTime(r.c, fps, i)
  const times = Array.from({ length: steps + 1 }, (_, j) => time(Math.round((j * (duration - 1)) / steps)))
  return follow(
    times,
    time(n),
    direction,
    subjects,
    k,
    async (t) => proxy(await seek(pic, t, signal)),
    signal,
    (i) => progress(i / (steps + 1))
  )
}
