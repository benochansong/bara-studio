import { assetUrl } from '../../../shared/media'
import type { MediaAsset } from '../../../shared/project'

function wait(el: HTMLElement, event: string, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(fail, 12000)
    function cleanup() {
      window.clearTimeout(timer)
      el.removeEventListener(event, ok)
      el.removeEventListener('error', fail)
      signal.removeEventListener('abort', fail)
    }
    function ok() {
      cleanup()
      resolve()
    }
    function fail() {
      cleanup()
      reject(Error('Media decode failed'))
    }
    el.addEventListener(event, ok)
    el.addEventListener('error', fail)
    signal.addEventListener('abort', fail, { once: true })
  })
}
export function thumbnail(el: HTMLImageElement | HTMLVideoElement, width: number, height: number) {
  const canvas = document.createElement('canvas')
  const ratio = Math.min(320 / width, 180 / height)
  canvas.width = Math.max(1, Math.round(width * ratio))
  canvas.height = Math.max(1, Math.round(height * ratio))
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(el, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/png')
}
export async function analyze(a: MediaAsset, signal: AbortSignal) {
  if (a.type === 'subtitle' || a.preview === 'unsupported') return { asset: a }
  const el = a.type === 'image' ? new Image() : document.createElement(a.type === 'audio' ? 'audio' : 'video')
  el.crossOrigin = 'anonymous'
  const metadata = { ...a.metadata }
  let image: string | undefined
  try {
    const ready = wait(el, el instanceof HTMLImageElement ? 'load' : 'loadedmetadata', signal)
    if (el instanceof HTMLMediaElement) {
      el.preload = 'auto'
      el.muted = true
    }
    el.src = assetUrl(a.id, a.thumbnailKey)
    await ready
    if (el instanceof HTMLMediaElement && Number.isFinite(el.duration)) metadata.duration = el.duration
    if (el instanceof HTMLVideoElement) {
      metadata.width = el.videoWidth
      metadata.height = el.videoHeight
      if (!el.videoWidth) throw Error('No picture')
      const at = Math.min(1, (metadata.duration ?? 0) * 0.1)
      if (at > 0) {
        const seeked = wait(el, 'seeked', signal)
        el.currentTime = at
        await seeked
      } else if (el.readyState < 2) await wait(el, 'loadeddata', signal)
    }
    if (el instanceof HTMLImageElement) {
      metadata.width = el.naturalWidth
      metadata.height = el.naturalHeight
    }
    if (!(el instanceof HTMLAudioElement) && metadata.width && metadata.height) {
      metadata.aspectRatio = metadata.width / metadata.height
      image = thumbnail(el, metadata.width, metadata.height)
    }
    return { asset: { ...a, metadata, preview: 'supported' as const }, image }
  } catch {
    return { asset: { ...a, metadata, preview: 'unsupported' as const } }
  } finally {
    el.removeAttribute('src')
    if (el instanceof HTMLMediaElement) {
      el.pause()
      el.load()
    }
  }
}
