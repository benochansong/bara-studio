import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useLayoutEffect, useRef, useState } from 'react'
import { Pause, Play, Repeat, Volume2, VolumeX } from 'lucide-react'
import { sequenceSettings, type Project } from '../../../shared/project'
import { PreviewEngine } from '../preview/engine'
import { Transport } from '../preview/transport'
import { SequenceProvider } from '../preview/provider'
import { CanvasRenderer } from '../preview/render'
import { frameLimit } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { useText } from './labels'
import type { DirectorPlan } from '../../../shared/director/plan'

function Surface({
  p,
  offline,
  clock,
  follower,
  name
}: {
  p: Project
  offline: string[]
  clock: Transport
  follower?: boolean
  name: string
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    host = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const t = follower ? new Transport('program') : clock,
      k = sequenceSettings(p),
      at = clock.get().frame
    t.configure(null, frameLimit(p), k.frameRate, k.width, k.height, true)
    if (follower) t.set({ muted: true })
    const engine = new PreviewEngine(
      t,
      new SequenceProvider(p, !follower),
      new CanvasRenderer(ref.current!, false),
      host.current!,
      new Set(offline),
      k
    )
    t.seek(at)
    const off = follower
      ? clock.use.subscribe((s, last) => {
          if (s.frame !== last.frame) t.seek(s.frame)
        })
      : undefined
    return () => {
      off?.()
      t.pause()
      engine.dispose()
    }
  }, [p, offline, clock, follower])
  return (
    <div className="dir-screen">
      <canvas ref={ref} />
      <div ref={host} hidden />
      <small>{name}</small>
    </div>
  )
}
type Props = {
  p: Project
  offline: string[]
  after?: Project
  clock: Transport
  d: DirectorPlan
  index: number
  select: (i: number, at?: number) => void
}
export function Monitor({ p, offline, after, clock, d, index, select }: Props) {
  const l = useLabel(),
    word = useText(),
    [view, set] = useState('Side by side'),
    [scope, range] = useState('Scene'),
    playing = clock.use((s) => s.playing),
    muted = clock.use((s) => s.muted),
    frame = clock.use((s) => s.frame),
    loop = clock.use((s) => s.loop),
    error = clock.use((s) => s.error),
    count = clock.use((s) => s.count),
    mode = after ? view : 'Original',
    dual = mode === 'Side by side' || mode === 'Split screen',
    rows = d.scenes,
    scene = rows[index]
  function repeat(s: string) {
    const list = rows.filter(
      (r) => s === 'All' || (s === 'Scene' ? r.index === index : r.chapter === scene?.chapter)
    )
    const start = list[0]?.start ?? 0,
      end = Math.min(count, list.at(-1)?.end ?? 0)
    if (end <= start) return
    clock.set({ loop: 'range', inFrame: start, outFrame: end })
    clock.seek(start)
    clock.play()
  }
  return (
    <div className="dir-stage">
      <div className="dir-row">
        <div className="dir-group">
          {['Original', 'Directed', 'Side by side', 'Split screen'].map((k) => (
            <button
              key={k}
              disabled={!after && k !== 'Original'}
              aria-pressed={mode === k}
              onClick={() => set(k)}
            >
              {word(k)}
            </button>
          ))}
        </div>
        <button onClick={() => set(mode === 'Original' ? 'Directed' : 'Original')} disabled={!after}>
          A/B
        </button>
      </div>
      <div className={'dir-surfaces' + (mode === 'Split screen' ? ' split' : '')}>
        {dual && (
          <Surface key="before" p={p} name={word('Original')} clock={clock} offline={offline} follower />
        )}
        <Surface
          key="after"
          p={mode === 'Original' ? p : after!}
          name={word(mode === 'Original' ? 'Original' : 'Directed')}
          clock={clock}
          offline={offline}
        />
        {error && <em>{l(...ui55.director.uiCheckPreviewMedia)}</em>}
      </div>
      <div className="dir-row dir-transport">
        <button
          title={l(...ui55.director.uiPlayPause)}
          data-testid="dir-play"
          disabled={!count}
          onClick={() => clock.toggle()}
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <button title={l(...ui55.common.uiMute)} onClick={() => clock.set({ muted: !muted })}>
          {muted ? <VolumeX /> : <Volume2 />}
        </button>
        <span>
          {frame} / {count} f
        </span>
        <input
          aria-label={l(...ui55.common.uiSeek)}
          type="range"
          min={0}
          max={Math.max(0, count - 1)}
          value={frame}
          onChange={(e) => {
            const f = +e.target.value
            select(
              rows.findIndex((s) => s.start <= f && s.end > f),
              f
            )
          }}
        />
        <select
          aria-label={l(...ui55.director.uiLoopRange)}
          value={scope}
          onChange={(e) => {
            range(e.target.value)
            clock.loop('off')
          }}
        >
          {['Scene', 'Chapter', 'All'].map((k) => (
            <option key={k} value={k}>
              {word(k)}
            </option>
          ))}
        </select>
        <button
          title={l(...ui55.director.uiLoopSelection)}
          aria-pressed={loop === 'range'}
          onClick={() => (loop === 'range' ? clock.loop('off') : repeat(scope))}
        >
          <Repeat />
        </button>
      </div>
    </div>
  )
}

export function Graph({ d, clock, index, select }: Pick<Props, 'd' | 'clock' | 'index' | 'select'>) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    word = useText(),
    [k, set] = useState(0),
    [zoom, z] = useState(1),
    frame = clock.use((s) => s.frame)
  const names = [
    'Emotional arc',
    'Rhythm',
    'Duration',
    'Visual intensity',
    'Audio intensity',
    'Information density'
  ]
  const rows = d.scenes,
    max = Math.max(1, ...rows.map((s) => s.end)),
    scale = 1000 / max,
    values = rows.map(
      (s) =>
        [
          s.analysis.intensity,
          s.analysis.cutRate,
          ((s.end - s.start) * d.seconds) / Math.max(1, clock.get().count),
          Math.max(0, ...s.cameras.map((c) => c.strength)),
          Math.abs(Number(s.actions.find((a) => a.method === 'music')?.after ?? 0)),
          s.analysis.density
        ][k]
    ),
    roof = Math.max([100, 10, 1, 100, 6, 100][k], ...values),
    unit = ['', '/min', 's', '', ' dB', ''][k]
  return (
    <section className="dir-graph">
      <div className="dir-row">
        <select value={k} onChange={(e) => set(+e.target.value)} aria-label={l(...ui55.director.uiGraph)}>
          {names.map((n, i) => (
            <option key={n} value={i}>
              {word(n)}
            </option>
          ))}
        </select>
        <span>
          {values[index]?.toFixed(1)}
          {unit} · {l(...ui55.director.uiDirectionEstimates)}
        </span>
        <button aria-label={uiText55('aZoomOut')} onClick={() => z(Math.max(1, zoom / 2))}>
          −
        </button>
        {zoom}×
        <button aria-label={uiText55('aZoomIn')} onClick={() => z(Math.min(32, zoom * 2))}>
          +
        </button>
      </div>
      <div className="dir-plot">
        <svg width={100 * zoom + '%'} height="84" viewBox="0 0 1000 84" preserveAspectRatio="none">
          {[18, 36, 54].map((y) => (
            <path key={y} d={'M0 ' + y + ' H1000'} stroke="#30333c" />
          ))}
          <polyline
            points={rows
              .map((r, i) => ((r.start + r.end) * scale) / 2 + ',' + (62 - (values[i] * 56) / roof))
              .join(' ')}
            fill="none"
            stroke="#80afff"
            strokeWidth={1.8}
            vectorEffect="non-scaling-stroke"
          />
          {rows.map((r, i) => (
            <g key={r.id} onClick={() => select(i)}>
              <rect
                x={r.start * scale}
                y={66}
                height={13}
                width={Math.max(0.3, (r.end - r.start) * scale - 0.9)}
                fill={
                  i === index ? '#4285ff' : r.locked ? '#585b65' : r.warnings.length ? '#775d39' : '#31586d'
                }
              />
              <rect
                x={r.start * scale}
                width={Math.max(0.5, (r.end - r.start) * scale)}
                height="84"
                fill={i === index ? '#4285ff26' : 'transparent'}
              >
                <title>
                  {i + 1} · {word(r.analysis.emotion)} · {values[i].toFixed(1)}
                  {unit} · {r.start}–{r.end} f
                </title>
              </rect>
            </g>
          ))}
          <path
            d={'M' + frame * scale + ' 0v84'}
            stroke="#ffcf83"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />
        </svg>
      </div>
    </section>
  )
}
