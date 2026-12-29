import { useT as useLocaleText } from '../../i18n'
import { clipTime } from '../../../../shared/time/mapping'
import { useEffect, useRef } from 'react'
import { useProcessing } from '../../features/media'
import { sampleFrame, useEngine } from '../engine/state'
import { assetUrl } from '../../../../shared/media'
import type { MediaAsset, TimelineClip, FrameRate } from '../../../../shared/project'
import { assetRate } from '../../preview/provider'
import { frameCache } from '../../preview/render'
import { framesToSeconds } from '../../features/time'
import { usePreferencesStore } from '../../stores/preferences'

const queue = new Set<() => Promise<void>>()
let busy = 0
function pump() {
  while (busy < 2 && queue.size) {
    const job = queue.values().next().value!
    queue.delete(job)
    busy++
    void job().finally(() => {
      busy--
      pump()
    })
  }
}
function Frame({ asset, time }: { asset: MediaAsset; time: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const native = useEngine((s) => s.state.caps.status === 'ready')
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!
    const key = JSON.stringify(['strip-v1', asset.id, asset.thumbnailKey, asset.modifiedAt, time, 160, 90])
    const controller = new AbortController(),
      signal = controller.signal
    let video: HTMLVideoElement | undefined
    const job = async () => {
      const cached = frameCache.get(key)
      if (cached) {
        ctx.drawImage(cached, 0, 0)
        return
      }
      if (native && !signal.aborted) {
        try {
          const frame = new Image()
          frame.crossOrigin = 'anonymous'
          frame.src = await sampleFrame(asset.id, time, signal)
          await frame.decode()
          if (signal.aborted) return
          ctx.drawImage(frame, 0, 0, 160, 90)
          const bitmap = await createImageBitmap(canvas)
          if (signal.aborted) bitmap.close()
          else frameCache.put(key, bitmap, 160 * 90 * 4)
          return
        } catch {
          if (signal.aborted) return
        }
      }
      const el = (video = document.createElement('video'))
      const wait = (event: string) =>
        new Promise<void>((resolve, reject) => {
          el.addEventListener(event, () => resolve(), { once: true, signal })
          el.addEventListener('error', () => reject(), { once: true, signal })
          signal.addEventListener('abort', () => reject(), { once: true })
        })
      const timeout = window.setTimeout(() => controller.abort(), 8000)
      try {
        el.muted = true
        el.crossOrigin = 'anonymous'
        el.preload = 'auto'
        const ready = wait('loadeddata')
        el.src = assetUrl(asset.id, asset.thumbnailKey)
        await ready
        if (time > 0) {
          const done = wait('seeked')
          el.currentTime = Math.min(el.duration - 0.001, time + 0.0001)
          await done
        }
        if (signal.aborted) return
        const k = Math.min(160 / el.videoWidth, 90 / el.videoHeight),
          w = el.videoWidth * k,
          h = el.videoHeight * k
        ctx.drawImage(el, (160 - w) / 2, (90 - h) / 2, w, h)
        const bitmap = await createImageBitmap(canvas)
        if (signal.aborted) bitmap.close()
        else frameCache.put(key, bitmap, 160 * 90 * 4)
      } catch {
        /* leave unavailable samples blank */
      } finally {
        clearTimeout(timeout)
        el.removeAttribute('src')
        el.load()
        video = undefined
      }
    }
    const delay = window.setTimeout(() => {
      queue.add(job)
      pump()
    }, 120)
    return () => {
      clearTimeout(delay)
      controller.abort()
      queue.delete(job)
      video?.pause()
      ctx.clearRect(0, 0, 160, 90)
    }
  }, [asset, time, native])
  return <canvas ref={ref} width={160} height={90} />
}
export function Filmstrip({
  clip,
  asset,
  rate,
  width,
  height,
  first,
  last
}: {
  clip: TimelineClip
  asset: MediaAsset
  rate: FrameRate
  width: number
  height: number
  first: number
  last: number
}) {
  const uiText55 = useLocaleText()

  const ready = useProcessing((s) => s.tasks[asset.id] === 'ready')
  const pref = usePreferencesStore((p) => p.thumbnails)
  const mode = pref === 'thumbStart' && width >= 680 ? (width >= 1350 ? 'filmstrip' : 'thumbBoth') : pref
  if (mode === 'off' || height < 40 || width < 65 || clip.type === 'audio' || asset.preview !== 'supported')
    return null
  const size = Math.min(130, ((height - 22) * 16) / 9, width)
  const sr = clip.sourceRate ?? assetRate(asset, rate)
  const n =
    mode === 'filmstrip'
      ? Math.max(1, Math.floor(width / size))
      : mode === 'thumbBoth' && width >= 2 * size
        ? 2
        : 1
  const stride = mode === 'filmstrip' ? width / n : Math.max(size, width - size)
  const begin = Math.max(0, Math.floor(first / stride)),
    end = Math.min(n, Math.ceil(last / stride))
  return (
    <>
      {Array.from({ length: Math.max(0, end - begin) }, (_, i) => {
        const j = i + begin
        const offset =
          mode === 'thumbBoth' && j ? clip.durationFrames - 1 : Math.floor((j * clip.durationFrames) / n)
        const time = clip.remap
          ? clipTime(clip, rate.num / rate.den, offset)
          : (clip.sourceSeconds?.start ?? framesToSeconds(clip.sourceInFrame, sr)) +
            framesToSeconds(offset, rate) * (clip.playbackRate ?? 1)
        return (
          <span key={j} style={{ position: 'absolute', top: 20, bottom: 2, left: j * stride, width: size }}>
            {asset.type === 'image' ? (
              ready &&
              asset.thumbnailKey && (
                <img
                  alt={uiText55('aPreview')}
                  loading="lazy"
                  src={assetUrl(asset.id, asset.thumbnailKey, 'thumb')}
                />
              )
            ) : (
              <Frame asset={asset} time={clip.holdSeconds ?? time} />
            )}
          </span>
        )
      })}
    </>
  )
}
