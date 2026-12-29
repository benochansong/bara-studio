import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useEffect, useMemo, useState } from 'react'
import { assetUrl } from '../../../shared/media'
import { initialTransform, sequenceSettings } from '../../../shared/project'
import { calculateCameraTransform, calculateVisibleBounds } from '../../../shared/camera/optics'
import { imageCamera } from '../../../shared/imageGen/motion'
import type { Shot } from '../../../shared/storyboard/model'
import type { Result } from '../../../shared/imageGen/model'
import { project } from './state'
import { useLabel } from '../components/engine/state'
export function Motion({
  r,
  motion,
  frames,
  fit,
  focus
}: {
  r: Result
  motion: Shot['motion']
  frames: number
  fit: 'fit' | 'fill'
  focus: [number, number]
}) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    [f, scrub] = useState(0),
    [playing, play] = useState(false),
    frame = sequenceSettings(project()),
    fps = frame.frameRate.num / frame.frameRate.den
  const cam = useMemo(
    () => imageCamera(motion, frames, frame, fps, 'preview', fit, focus),
    [motion, frames, frame, fps, fit, focus]
  )
  useEffect(() => {
    if (!playing) return
    let req = 0
    const start = performance.now()
    function tick() {
      const frame = Math.floor(((performance.now() - start) * fps) / 1000)
      scrub(Math.min(frames - 1, frame))
      if (frame >= frames - 1) play(false)
      else req = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(req)
  }, [playing, fps, frames])
  const v = calculateCameraTransform(initialTransform, cam, f, fps, r, frame),
    covered = calculateVisibleBounds(v, r, frame).covered
  return (
    <>
      <div
        className="ig-motion"
        style={{
          width: Math.min((44 * frame.width) / frame.height, 160) + 'vh',
          aspectRatio: frame.width + '/' + frame.height
        }}
      >
        <img
          alt={uiText55('aPreview')}
          className="ig-hero"
          src={assetUrl(r.media, null)}
          style={{
            transform:
              'translate(' +
              (100 * v.x) / frame.width +
              '%,' +
              (100 * v.y) / frame.height +
              '%) rotate(' +
              v.rotation +
              'deg) scale(' +
              v.scaleX / 100 +
              ',' +
              v.scaleY / 100 +
              ')'
          }}
        />
        <span />
      </div>
      <div className="vp-bar">
        <button onClick={() => play(!playing)}>
          {playing ? l(...ui55.common.uiPause2) : l(...ui55.imageGen.uiMotionPreview)}
        </button>
        <input
          type="range"
          value={f}
          min="0"
          max={frames - 1}
          onChange={(e) => {
            play(false)
            scrub(+e.target.value)
          }}
        />
        <small>
          {(f / fps).toFixed(2)} / {(frames / fps).toFixed(2)}s · {v.scaleX.toFixed(1)}% ·{' '}
          {covered ? l(...ui55.imageGen.uiCheckEdgeCrop) : l(...ui55.imageGen.uiExposedEdges)}
        </small>
      </div>
    </>
  )
}
