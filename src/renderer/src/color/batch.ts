import { analyze, average, type Frame } from '../../../shared/color/analysis'
import { assetUrl } from '../../../shared/media'
import { sequenceSettings } from '../../../shared/project'
import { uid, type Stats } from '../../../shared/color/model'
import { layer, mediaTime } from '../preview/provider'
import { createColorPlan, previewColorPlan, type Request } from '../../../shared/color/plan'
import type { Sample } from '../../../shared/color/auto'
import { set, get, now, cancel, rev, saveLib, project, type Target } from './state'
import type { Request as FileRequest } from '../../../shared/color/files'
import { session } from './runtime'
export async function file(request: FileRequest) {
  const r = await window.studio?.colorFile(request)
  if (r?.error) throw Error(r.error)
  if (r?.saved) set({ message: 'saved' })
  return r
}
export function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
export function reduced(media: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement, max = 256) {
  const w =
    media instanceof HTMLVideoElement
      ? media.videoWidth
      : media instanceof HTMLImageElement
        ? media.naturalWidth
        : media.width
  const h =
    media instanceof HTMLVideoElement
      ? media.videoHeight
      : media instanceof HTMLImageElement
        ? media.naturalHeight
        : media.height
  if (!w || !h) throw Error('empty')
  const k = Math.min(1, max / Math.max(w, h))
  const c = canvas(Math.max(1, Math.round(k * w)), Math.max(1, Math.round(k * h)))
  c.getContext('2d')!.drawImage(media, 0, 0, c.width, c.height)
  return c
}
export function pixels(c: HTMLCanvasElement) {
  return c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
}
async function image(url: string) {
  const im = new Image()
  im.crossOrigin = 'anonymous'
  im.src = url
  await im.decode()
  return im
}
export async function capture(kind: string, assetId?: string) {
  const { p, frame, lib } = now()
  const a = p.mediaAssets.find((a) => a.id === assetId)
  const result = kind === 'import' ? await file({ op: 'open', kind: 'image' }) : null
  if (kind === 'import' && !result?.image) return
  const src = a
    ? await image(assetUrl(a.id, a.thumbnailKey))
    : result?.image
      ? await image(result.image)
      : kind === 'before'
        ? session.before
        : session.after
  if (!src || project() !== p) return
  const c = reduced(src, 384),
    stats = analyze(pixels(c), true, get().region).stats
  if (!stats.count) throw Error('empty')
  const id = uid()
  saveLib({
    refs: [
      {
        id,
        name: a?.name ?? result?.name ?? 'F ' + frame,
        favorite: false,
        stats,
        preview: c.toDataURL('image/png'),
        assetId,
        frame
      },
      ...lib.refs
    ]
  })
  set({ ref: id })
}
function wait(v: HTMLVideoElement, event: string, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const guard = new AbortController(),
      options = { signal: guard.signal, once: true }
    const finish = (ok = false) => {
      clearTimeout(timer)
      guard.abort()
      if (ok) resolve()
      else reject(Error('media'))
    }
    const timer = setTimeout(() => finish(), 12000)
    signal.addEventListener('abort', () => finish(), options)
    v.addEventListener(event, () => finish(true), options)
    v.addEventListener('error', () => finish(), options)
  })
}
async function sampleClip(v: Target, id: string, run: (f: Frame) => Promise<Stats>, signal: AbortSignal) {
  const c = v.all.find((x) => x.c.id === id)?.c
  const a = v.p.mediaAssets.find((x) => x.id === c?.assetId)
  if (!a || !c) throw Error('media')
  const url = assetUrl(a.id, a.thumbnailKey)
  if (c.type === 'image') return [{ frame: 0, stats: await run(pixels(reduced(await image(url)))) }]
  const r = sequenceSettings(v.p).frameRate,
    l = layer(c, a, r, true),
    video = document.createElement('video'),
    out: Sample[] = []
  try {
    video.crossOrigin = 'anonymous'
    video.muted = true
    video.preload = 'auto'
    const ready = wait(video, 'loadeddata', signal)
    video.src = url
    await ready
    const count = Math.min(
      c.durationFrames,
      Math.max(5, Math.min(28, Math.ceil((c.durationFrames * r.den) / r.num / 1.5)))
    )
    for (let i = 0; i < count; i++) {
      signal.throwIfAborted()
      const frame = Math.floor((c.durationFrames * (i + 0.5)) / count),
        time = Math.max(0, Math.min(video.duration - 0.001, mediaTime(l, c.startFrame + frame, r)))
      if (Math.abs(video.currentTime - time) > 0.0001) {
        const seek = wait(video, 'seeked', signal)
        video.currentTime = time
        await seek
      }
      out.push({ frame, stats: await run(pixels(reduced(video))) })
    }
    return out
  } finally {
    video.removeAttribute('src')
    video.load()
  }
}
export async function generate(q: Request, bars: boolean) {
  cancel()
  const job = new AbortController(),
    { signal } = job
  const v = now(),
    revision = rev(),
    frames = new Map<string, Sample[]>()
  const worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' })
  const run = (f: Frame) =>
    new Promise<Stats>((resolve, reject) => {
      signal.throwIfAborted()
      const abort = () => reject(Error('cancel'))
      signal.addEventListener('abort', abort, { once: true })
      worker.onmessage = (e) => {
        signal.removeEventListener('abort', abort)
        resolve(e.data)
      }
      worker.onerror = () => {
        signal.removeEventListener('abort', abort)
        reject(Error('worker'))
      }
      worker.postMessage({ f, bars, area: get().region }, [f.data.buffer as ArrayBuffer])
    })
  set({ job, busy: 0.001 })
  try {
    if (!['same', 'preset', 'lut'].includes(q.method)) {
      const ids = new Set(q.ids)
      if (q.method === 'selected' && v.c) ids.add(v.c.id)
      for (const id of ids) {
        signal.throwIfAborted()
        try {
          frames.set(id, await sampleClip(v, id, run, signal))
        } catch {
          frames.set(id, [])
        }
        if (signal.aborted) return
        set({ busy: frames.size / ids.size })
      }
      if (q.method === 'selected' && v.c) {
        const s = frames.get(v.c.id)
        if (!s?.length) throw Error('reference')
        q.ref = average(s.map((x) => x.stats))
      }
    }
    signal.throwIfAborted()
    if (revision !== rev()) throw Error('stale')
    const plan = createColorPlan(v.p, revision, q, frames)
    const preview = plan.validationResult ? previewColorPlan(v.p, revision, plan) : undefined
    set({ plan, preview, view: 'after' })
  } catch (e) {
    if (!signal.aborted) throw e
  } finally {
    worker.terminate()
    if (get().job === job) set({ busy: 0, job: undefined })
  }
}
