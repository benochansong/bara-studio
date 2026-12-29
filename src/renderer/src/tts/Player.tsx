import { ui55 } from '../i18n/labels'
import { useEffect, useRef, useState } from 'react'
import { assetUrl } from '../../../shared/media'
import { type Take } from '../../../shared/tts/model'
import { useLabel } from '../components/engine/state'
export function Player({ takes, apply }: { takes: Take[]; apply?: (t: Take) => void }) {
  const l = useLabel(),
    [idx, set] = useState(0),
    [match, level] = useState(false),
    ref = useRef<HTMLAudioElement>(null)
  const t = takes[idx] ?? takes[0]
  useEffect(() => {
    if (ref.current && t)
      ref.current.volume = match ? Math.min(...takes.map((v) => v.quality.rms)) / t.quality.rms : 1
  }, [t, match, takes])
  if (!t) return null
  return (
    <div className="v-player">
      <div className="v-line">
        {takes.map((v, i) => (
          <button key={v.id} aria-pressed={v === t} onClick={() => set(i)}>
            {String.fromCharCode(65 + i)} · {v.settings.voice}
          </button>
        ))}
        {takes.length > 1 && (
          <>
            <label>
              <input type="checkbox" checked={match} onChange={(e) => level(e.target.checked)} />
              RMS
            </label>
            {apply && <button onClick={() => apply(t)}>{l(...ui55.tts.uiUseVoice)}</button>}
          </>
        )}
      </div>
      <svg viewBox="0 0 288 26" width="100%" height="40" preserveAspectRatio="none">
        {t.quality.peaks.map((v, i) => (
          <rect x={i * 3} width={2} y={13 - 13 * v} height={Math.max(0.5, 26 * v)} key={i} fill="#9d83ff" />
        ))}
      </svg>
      <audio
        ref={ref}
        controls
        autoPlay={takes.length > 1}
        src={assetUrl(t.asset, null)}
        onEnded={() => {
          if (idx + 1 < takes.length) set(idx + 1)
        }}
      />
      <small>
        {t.settings.locale} · {t.hz} → 48000 Hz · {(t.quality.samples / 48000).toFixed(3)} s ·{' '}
        {(20 * Math.log10(t.quality.peak)).toFixed(1)} dBFS · {t.ms} ms ·{' '}
        {t.cache ? l(...ui55.common.uiCache) : t.settings.provider} · {t.cost === null ? '—' : '$' + t.cost}{' '}
        {t.quality.warnings.join(' ')}
      </small>
    </div>
  )
}
