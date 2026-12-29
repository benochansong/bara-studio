import { ui55 } from '../i18n/labels'
import { useState, useEffect } from 'react'
import type { TimelineClip as Clip, FrameRate } from '../../../shared/project'
import { useLabel } from '../components/engine/state'
export function Preview({ c, rate, n }: { c: Clip; rate: FrameRate; n: number }) {
  const [url, set] = useState(''),
    l = useLabel()
  useEffect(() => {
    if (!c.remap) return
    const id = crypto.randomUUID()
    let live = true,
      src = ''
    set('')
    const timer = setTimeout(async () => {
      const v = await window.studio
        ?.timeProxy({
          id,
          clip: c,
          rate,
          start: c.startFrame + n,
          count: Math.min(c.durationFrames - n, 150, Math.ceil((3 * rate.num) / rate.den))
        })
        .catch(() => null)
      if (live)
        set(
          v
            ? (src = URL.createObjectURL(
                new Blob([v], { type: c.type === 'audio' ? 'audio/wav' : 'video/mp4' })
              ))
            : 'error'
        )
    }, 320)
    return () => {
      live = false
      clearTimeout(timer)
      if (src) URL.revokeObjectURL(src)
      else void window.studio?.timeProxy({ cancel: id })
    }
  }, [c, rate, n])
  if (!url) return <p>{l(...ui55.time.uiPreparingFrames)}</p>
  if (url === 'error') return <p>{l(...ui55.time.uiPreviewUnavailableCheckFFmpegAndMedia)}</p>
  return c.type === 'audio' ? <audio controls src={url} /> : <video controls muted src={url} />
}
