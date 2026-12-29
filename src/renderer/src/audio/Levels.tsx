import { ui55 } from '../i18n/labels'
import { useState, useEffect, useRef } from 'react'
import { useAudio } from './playback'
import { gainToDb } from '../../../shared/audio/dsp'
import { useLabel } from '../components/engine/state'
import { program } from '../preview/transport'
export function Levels() {
  const [target, choose] = useState('mix'),
    [range, setRange] = useState(60),
    [decay, setDecay] = useState(24)
  const [hold, set] = useState([-Infinity, -Infinity])
  const [v, level] = useState([-Infinity, -Infinity])
  const { meters: m, deviceRate, underruns } = useAudio(),
    l = useLabel()
  const data = !m ? null : target === 'clip' ? m.clip : target === 'track' ? m.track : m.mix
  const vol = program.use((x) => (x.muted ? 0 : x.volume / 100))
  const mul = target === 'master' ? vol : 1
  const latest = useRef([0, 0])
  useEffect(() => {
    const peaks = [gainToDb((data?.left ?? 0) * mul), gainToDb((data?.right ?? 0) * mul)]
    latest.current = peaks
    set((x) => peaks.map((n, i) => Math.max(n, x[i])))
    level((x) => peaks.map((n, i) => Math.max(n, x[i])))
  }, [data, mul])
  useEffect(() => {
    const timer = setInterval(
      () => level((old) => old.map((v, i) => Math.max(latest.current[i], v - decay / 10))),
      100
    )
    return () => clearInterval(timer)
  }, [decay])
  const pos = (x: number) => Math.min(100, Math.max(0, 100 + (100 * x) / range)) + '%'
  return (
    <div className="aud-level">
      <div className="aud-bar">
        <select
          aria-label={l(...ui55.audio.uiMeterSource)}
          value={target}
          onChange={(e) => {
            choose(e.target.value)
            set([-Infinity, -Infinity])
            level([-Infinity, -Infinity])
          }}
        >
          {['clip', 'track', 'mix', 'master'].map((x, i) => (
            <option key={x} value={x}>
              {l(...ui55.audio.uiClipTrackMixMonitor).split(',')[i]}
            </option>
          ))}
        </select>
        <select
          aria-label={l(...ui55.audio.uiMeterRange)}
          value={range}
          onChange={(e) => setRange(+e.target.value)}
        >
          {[60, 48, 24].map((x) => (
            <option key={x} value={x}>
              −{x}
            </option>
          ))}
        </select>
        <select
          aria-label={l(...ui55.audio.uiDecay)}
          value={decay}
          onChange={(e) => setDecay(+e.target.value)}
        >
          {[12, 24, 48].map((x) => (
            <option value={x} key={x}>
              {x}/s
            </option>
          ))}
        </select>
        <button onClick={() => set([-Infinity, -Infinity])} title={l(...ui55.audio.uiResetPeakHold)}>
          ↺
        </button>
      </div>
      {v.map((n, i) => (
        <div className="aud-meter" key={i} data-clip={hold[i] >= 0}>
          <span>{i ? 'R' : 'L'}</span>
          <div>
            <b style={{ left: pos(n) }} />
            <i style={{ left: pos(gainToDb((i ? (data?.rmsR ?? 0) : (data?.rmsL ?? 0)) * mul)) }} />
            <u style={{ left: pos(hold[i]) }} />
          </div>
          <output>{Number.isFinite(hold[i]) ? hold[i].toFixed(1) : '−∞'}</output>
        </div>
      ))}
      <small>
        {deviceRate ? deviceRate / 1000 + ' kHz · ' : ''}dBFS　RMS ▏　{l(...ui55.audio.uiLate)} {underruns}
      </small>
    </div>
  )
}
