import { ui55 } from '../i18n/labels'
import { useEffect, useState } from 'react'
import { useLabel } from '../components/engine/state'
import { workNames, useWork } from './work'
export function WorkList() {
  const rows = useWork((s) => s.rows),
    l = useLabel(),
    [time, tick] = useState(Date.now)
  const active = rows.some((r) => !r.end)
  useEffect(() => {
    if (!active) return
    const id = setInterval(() => tick(Date.now()), 1000)
    return () => clearInterval(id)
  }, [active])
  if (!rows.length) return null
  return (
    <details open={active}>
      <summary>
        {l(...ui55.audio.uiAudioAIJobs)} · {rows.length}
      </summary>
      <div style={{ maxHeight: 210, overflow: 'auto' }}>
        {rows.map((r) => {
          const seconds = Math.max(0, ((r.end ?? time) - r.start) / 1000),
            pct = r.progress
          const eta =
            !!pct && pct < 100 && r.status === 'running' ? Math.ceil((seconds * (100 - pct)) / pct) : null
          return (
            <div key={r.id} className="engLine">
              <strong>{l(workNames.types[r.kind][0], workNames.types[r.kind][1])}</strong>
              <span>
                {l(workNames.states[r.status][0], workNames.states[r.status][1])} · {seconds.toFixed(1)} s
              </span>
              {!r.end && <progress max={100} value={pct} />}
              {pct != null && <span>{Math.floor(pct)}%</span>}
              {eta != null && (
                <small>
                  {l(...ui55.common.uiRemaining)} ≈ {eta} s
                </small>
              )}
              {r.detail && <small>{r.detail}</small>}
              {r.pause && (
                <button onClick={() => r.pause!(r.status !== 'paused')}>
                  {r.status === 'paused' ? l(...ui55.common.uiResume) : l(...ui55.audio.uiPauseAfterItem)}
                </button>
              )}
              {r.cancel && <button onClick={r.cancel}>{l(...ui55.common.uiCancel)}</button>}
            </div>
          )
        })}
      </div>
    </details>
  )
}
