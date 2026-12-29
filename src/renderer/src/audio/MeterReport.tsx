import { ui55 } from '../i18n/labels'
import type { Loudness } from '../../../shared/audio/ipc'
import { useLabel } from '../components/engine/state'
import './master.css'
const sig = (x: number | null | undefined) => (x == null ? '—' : x.toFixed(1))
const db = (x?: number) => (x ? sig(20 * Math.log10(x)) : '−∞')
export function MeterReport({ data: d, jump }: { data: Loudness; jump?: (at: number) => void }) {
  const l = useLabel(),
    rows = d.history ?? []
  const line = (key: 'short' | 'momentary') =>
    rows.map((r, i) => i + ',' + Math.max(0, Math.min(60, -(r[key] ?? -60)))).join(' ')
  return (
    <div className="master-report">
      {!d.peak && <strong>{l(...ui55.audio.uiDigitalSilence)}</strong>}
      <b>
        {sig(d.integrated)} LUFS　{sig(d.truePeak)} dBTP
      </b>
      <dl>
        {[
          [l(...ui55.audio.uiShortMomentary), sig(d.short) + ' / ' + sig(d.momentary) + ' LUFS'],
          [l(...ui55.audio.uiLoudnessRange), sig(d.range) + ' LU'],
          [l(...ui55.audio.uiPeakRMS), db(d.peak) + ' / ' + db(d.rms) + ' dBFS'],
          [l(...ui55.audio.uiBelow80DBFS), (d.silenceSeconds ?? 0).toFixed(3) + ' s'],
          [l(...ui55.audio.uiClippedSampleFrames), String(d.clips ?? 0)]
        ].map(([key, value]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {rows.length > 1 && (
        <>
          <svg
            viewBox={'0 0 ' + (rows.length - 1) + ' 60'}
            preserveAspectRatio="none"
            role="img"
            aria-label={l(...ui55.audio.uiLoudnessOverTime)}
          >
            {[12, 24, 36, 48].map((y) => (
              <line key={y} stroke="#34383f" x1={0} x2={rows.length} y1={y} y2={y} />
            ))}
            <polyline points={line('momentary')} stroke="#4285FF" />
            <polyline points={line('short')} stroke="#42B883" />
          </svg>
          <small>
            0 – {rows.at(-1)?.at}s　<span style={{ color: '#80afff' }}>{l(...ui55.audio.uiMomentary)}</span> /{' '}
            <span style={{ color: '#42B883' }}>{l(...ui55.audio.uiShort)}</span> ·{' '}
            {l(...ui55.audio.uiMaxPerBin)}
          </small>
        </>
      )}
      {!!d.clipTimes?.length && (
        <div className="master-peaks">
          {d.clipTimes.map((at) =>
            jump ? (
              <button key={at} onClick={() => jump(at)}>
                ↗ {at.toFixed(3)} s
              </button>
            ) : (
              <span key={at}>{at.toFixed(3)} s </span>
            )
          )}
        </div>
      )}
    </div>
  )
}
