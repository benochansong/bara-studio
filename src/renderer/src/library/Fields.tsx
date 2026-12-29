import { ui55 } from '../i18n/labels'
import { korean } from './labels'
import { useLabel } from '../components/engine/state'
import { nameOf, type Item } from '../../../shared/library/model'
import { seconds } from '../../../shared/library/model'
import { usePlayer, seek, mark, listen, stop, volume } from './player'
import { useSounds, stage } from './state'
import { Pause, Play, Square, SkipForward, SkipBack, Repeat, Volume2, VolumeX, ListPlus } from 'lucide-react'
export function Num({
  label,
  value,
  change,
  min = 0,
  max = 86400,
  step = 0.01,
  disabled = false
}: {
  label: string
  value: number
  change: (n: number) => void
  min?: number
  max?: number
  step?: number
  disabled?: boolean
}) {
  return (
    <label>
      {label}
      <input
        key={value}
        disabled={disabled}
        type="number"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        defaultValue={value}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        onBlur={(e) => {
          const n = +e.currentTarget.value
          if (Number.isFinite(n)) change(Math.max(min, Math.min(max, step === 1 ? Math.round(n) : n)))
        }}
      />
    </label>
  )
}
export function Pick<T extends string>({
  label,
  value,
  list,
  change,
  names
}: {
  label: string
  value: T
  list: readonly T[]
  change: (v: T) => void
  names?: readonly string[]
}) {
  const l = useLabel()
  return (
    <label>
      {label}
      <select aria-label={label} value={value} onChange={(e) => change(e.target.value as T)}>
        {list.map((v, i) => (
          <option key={v} value={v}>
            {names?.[i] ?? (v ? l(v, korean(v)) : '—')}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Check({
  value,
  label,
  change
}: {
  value: boolean
  label: string
  change: (v: boolean) => void
}) {
  return (
    <label className="sl-check">
      <input type="checkbox" checked={value} onChange={(e) => change(e.target.checked)} />
      {label}
    </label>
  )
}
export const duration = (s: number) => Math.floor(s / 60) + ':' + (s % 60).toFixed(2).padStart(5, '0')
export const labelKind = (s: string) =>
  (
    ({
      'Sound Effects': '효과음',
      Ambience: '환경음',
      Music: '음악',
      Voice: '음성',
      Foley: '폴리',
      Other: '기타',
      Generated: '자체 생성',
      Local: '로컬',
      Project: '프로젝트',
      Folder: '폴더'
    }) as Record<string, string>
  )[s] ?? s
export function Wave({ data }: { data?: number[] }) {
  if (!data?.length) return <span className="sl-emptywave">—</span>
  const top = data.map((x, i) => i + ',' + (50 - 48 * Math.min(1, x))).join(' ')
  const bottom = data
    .map((x, i) => i + ',' + (50 + 48 * Math.min(1, x)))
    .reverse()
    .join(' ')
  return (
    <svg className="sl-wave" viewBox={'0 0 ' + (data.length - 1) + ' 100'} preserveAspectRatio="none">
      <polygon points={top + ' ' + bottom} fill="currentColor" />
    </svg>
  )
}
export function Scrub({ a }: { a: Item }) {
  const analysis = useSounds((s) => s.analysis),
    short = useSounds((s) => (s.detail?.id === a.id ? s.detail.thumbnail : undefined)),
    policy = useSounds((s) => s.db.prefs.policy),
    s = usePlayer(),
    l = useLabel(),
    d = seconds(a)
  const x = (n: number) => (100 * n) / d + '%',
    at = (e: React.PointerEvent) => {
      const b = e.currentTarget.getBoundingClientRect()
      return Math.min(d, Math.max(0, (d * (e.clientX - b.left)) / b.width))
    }
  const beats = a.note.beats ?? analysis?.beats ?? []
  return (
    <div
      className="sl-scrub"
      title={l(...ui55.library.uiScrubShiftSetsInAltSets)}
      onPointerDown={(e) => {
        const n = at(e)
        if (e.shiftKey) return mark('from', n)
        if (e.altKey) return mark('to', n)
        e.currentTarget.setPointerCapture(e.pointerId)
        seek(a, policy, n, true)
      }}
      onPointerMove={(e) => {
        if (
          e.currentTarget.hasPointerCapture(e.pointerId) &&
          e.timeStamp - Number(e.currentTarget.dataset.last ?? 0) > 130
        ) {
          seek(a, policy, at(e), true)
          e.currentTarget.dataset.last = String(e.timeStamp)
        }
      }}
    >
      <div
        style={{
          left: x(analysis?.start ?? a.summary?.start ?? 0),
          width: x(analysis?.duration ?? a.summary?.duration ?? d)
        }}
      >
        {analysis || a.summary || a.thumbnail || short ? (
          <Wave data={analysis?.wave ?? a.summary?.wave ?? a.thumbnail?.wave ?? short?.wave} />
        ) : (
          <span>{l(...ui55.library.uiAnalyzeToShowWaveform)}</span>
        )}
      </div>
      {beats.slice(0, 600).map((b, i) => (
        <i key={i} style={{ left: x(b.at), opacity: b.strong ? 0.95 : 0.32 }} />
      ))}
      <b style={{ left: x(s.from), right: x(d - (s.to || d)) }} />
      <i style={{ left: x(s.current), background: 'white', height: '100%' }} />
    </div>
  )
}
export function Player({ a, step }: { a?: Item; step: (v: number) => void }) {
  const s = usePlayer(),
    l = useLabel(),
    prefs = useSounds((v) => v.db.prefs)
  if (!a) return <footer>{l(...ui55.library.uiSelectASoundToAuditionEnter)}</footer>
  return (
    <footer>
      <button title={l(...ui55.library.uiPrevious)} onClick={() => step(-1)}>
        <SkipBack />
      </button>
      <button
        aria-label={l(...ui55.library.uiAudition)}
        data-testid="sl-play"
        className="primary"
        aria-pressed={s.playing}
        onClick={() => void listen(a, prefs.policy)}
      >
        {s.playing ? <Pause /> : <Play />}
      </button>
      <button title={l(...ui55.common.uiStop2)} onClick={() => stop(true)}>
        <Square />
      </button>
      <button title={l(...ui55.common.uiNext)} onClick={() => step(1)}>
        <SkipForward />
      </button>
      <button
        title={l(...ui55.common.uiLoop)}
        aria-pressed={s.loop}
        onClick={() => volume({ loop: !s.loop })}
      >
        <Repeat />
      </button>
      <strong className="sl-name">{nameOf(a)}</strong>
      <time>
        {s.error || (s.waiting ? '…' : duration(s.current))} / {duration(seconds(a))}
      </time>
      <input
        aria-label={l(...ui55.common.uiSeek)}
        className="sl-seek"
        type="range"
        min={0}
        max={seconds(a)}
        step={0.001}
        value={s.current}
        onChange={(e) => seek(a, prefs.policy, +e.target.value)}
      />
      <button onClick={() => mark('from')}>I {s.from.toFixed(2)}</button>
      <button onClick={() => mark('to')}>O {(s.to || seconds(a)).toFixed(2)}</button>
      <button title={l(...ui55.library.uiClearSelection)} onClick={() => volume({ from: 0, to: 0 })}>
        ×
      </button>
      <button title={l(...ui55.library.uiMutePreview)} onClick={() => volume({ muted: !s.muted })}>
        {s.muted ? <VolumeX /> : <Volume2 />}
      </button>
      <input
        aria-label={l(...ui55.library.uiPreviewVolume)}
        type="range"
        style={{ width: 70 }}
        min={0}
        max={1}
        step={0.01}
        value={s.volume}
        onChange={(e) => volume({ volume: +e.target.value })}
      />
      <button className="primary" data-testid="sl-add" onClick={() => void stage([a], 'Insert')}>
        <ListPlus />
        {l(...ui55.library.uiAtPlayhead)}
      </button>
    </footer>
  )
}
