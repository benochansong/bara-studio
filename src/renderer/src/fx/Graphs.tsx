import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState, useMemo, useRef, useEffect } from 'react'
import type { Effect } from '../../../shared/mixer/schema'
import { design, response, coefficients } from '../../../shared/fx/filters'
import { reduction, makeup } from '../../../shared/fx/dynamics'
import { bell, type Band } from '../../../shared/fx/model'
import { spectrum } from '../../../shared/fx/fft'
import { fftSizes, windows } from '../../../shared/fx/registry'
import { useLabel } from '../components/engine/state'
import type { AudioData, Result } from './listen'
import css from './FX.module.css'

export type Editor = {
  f: Effect
  hz: number
  band: number
  select: (i: number) => void
  change: (f: Effect, live?: boolean, removedBand?: number) => void
}
const colors = ['#60a5fa', '#22c55e', '#f59e0b', '#f472b6', '#2dd4bf', '#a78bfa', '#fb7185', '#c4df62']
const ticks = [20, 30, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(x, b))
const hzName = (v: number) => (v >= 1000 ? v / 1000 + 'k' : String(v))
const path = (y: (i: number) => number, n = 540) =>
  Array.from(
    { length: n + 1 },
    (_, i) => (i ? 'L' : 'M') + ((i * 720) / n).toFixed(1) + ' ' + clamp(y(i / n), -300, 600).toFixed(2)
  ).join('')
export function updateBand(f: Effect, i: number, values: Partial<Band>) {
  return { ...f, bands: f.bands?.map((b, k) => (i === k ? { ...b, ...values } : b)) }
}
export function Response({
  f,
  hz,
  band,
  select,
  change,
  before,
  after
}: Editor & { before?: Float32Array; after?: Float32Array }) {
  const [zoom, set] = useState(1),
    [cursor, read] = useState(1000),
    l = useLabel()
  const max = Math.min(20000, hz / 2 - 1),
    log = Math.log(max / 20)
  const x = (v: number) => (720 * Math.log(v / 20)) / log,
    y = (v: number) => 120 - v * 5 * zoom
  const freq = (u: number) => 20 * Math.exp(clamp(u, 0, 1) * log)
  const bank = useMemo(() => design(f, hz), [hz, f]),
    b = f.bands?.[band]
  const curve = useMemo(() => path((u) => y(response(bank, hz, freq(u)))), [bank, hz, zoom])
  const [overlay, toggle] = useState(true)
  const traces = useMemo(
    () =>
      [before, after].map((data) => {
        if (!data || !overlay) return ''
        const size = 4096,
          peak = new Float32Array(size / 2 + 1).fill(-160)
        for (let i = 0; i < Math.min(18, Math.max(1, data.length / (2 * size))); i++) {
          const bins = spectrum(data, size, 0, -1, Math.floor((i * data.length) / 36))
          for (let j = 0; j < bins.length; j++) peak[j] = Math.max(peak[j], bins[j])
        }
        return path((u) => clamp(-peak[Math.round((freq(u) * size) / hz)] * 2.4, 0, 240))
      }),
    [before, after, overlay, hz]
  )
  const soloBank = useMemo(() => (b ? coefficients(b, hz) : []), [b, hz])
  function drag(e: React.PointerEvent<SVGCircleElement>, i: number, end = false) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect()
    const frequency = Math.round(freq((e.clientX - r.left) / r.width)),
      gain = clamp(((0.5 - (e.clientY - r.top) / r.height) * 48) / zoom, -24, 24)
    const canGain = ['bell', 'lowShelf', 'highShelf'].includes(f.bands![i].type)
    change(updateBand(f, i, canGain ? { frequency, gain } : { frequency }), !end)
  }
  return (
    <>
      <div className={css.row}>
        <b>{l(...ui55.fx.uiFrequencyResponse)}</b>
        <span>
          {cursor.toFixed(0)} Hz · {response(bank, hz, cursor).toFixed(2)} dB
        </span>
        <button aria-pressed={overlay} onClick={() => toggle(!overlay)}>
          {l(...ui55.fx.uiPeaks100To0DB)}
        </button>
        <button onClick={() => set(zoom === 1 ? 2 : 1)}>±{24 / zoom} dB</button>
      </div>
      <svg
        className={css.plot}
        viewBox="0 0 720 240"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          read(freq((e.clientX - r.left) / r.width))
        }}
      >
        {ticks
          .filter((t) => t <= max)
          .map((t) => (
            <g key={t}>
              <path d={'M' + x(t) + ' 0v240'} stroke="#292f39" />
              <text x={x(t)} y={257} textAnchor="middle">
                {hzName(t)}
              </text>
            </g>
          ))}
        {[-24, -12, 0, 12, 24].map((t) => (
          <g key={t}>
            <path d={'M0 ' + (120 - t * 5) + 'h720'} stroke={t ? '#292f39' : '#566274'} />
            <text x={-6} y={124 - t * 5} textAnchor="end">
              {t / zoom}
            </text>
          </g>
        ))}
        {traces.map(
          (d, i) =>
            d && (
              <path
                key={i}
                fill="none"
                d={d}
                stroke={i ? '#22c55e' : '#95aaca'}
                strokeOpacity={0.55}
                strokeWidth={i ? 1.1 : 2}
              />
            )
        )}
        {b && (
          <path
            fill="none"
            stroke={colors[band % 8]}
            strokeDasharray="4 3"
            d={path((u) => y(response(soloBank, hz, freq(u))))}
          />
        )}
        <path fill="none" stroke="#4285ff" strokeWidth={3} d={curve} />
        {f.bands?.map((a, i) => (
          <circle
            key={i}
            aria-label={'EQ ' + (i + 1)}
            cx={x(Math.min(max, a.frequency))}
            cy={clamp(y(['bell', 'lowShelf', 'highShelf'].includes(a.type) ? a.gain : 0), 0, 240)}
            r={band === i ? 9 : 6}
            stroke={band === i ? 'white' : '#15171c'}
            strokeWidth={2}
            fill={a.enabled && !a.bypass ? colors[i % 8] : '#777'}
            onPointerDown={(e) => {
              select(i)
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={(e) => drag(e, i)}
            onPointerUp={(e) => drag(e, i, true)}
            onDoubleClick={() =>
              change(updateBand(f, i, bell([60, 120, 250, 500, 1000, 3200, 6500, 10000][i] ?? 1000)))
            }
            onWheel={(e) =>
              change(
                updateBand(f, i, {
                  q: clamp(a.q * Math.exp(-e.deltaY * (e.shiftKey ? 0.0001 : 0.001)), 0.1, 30)
                })
              )
            }
          />
        ))}
      </svg>
    </>
  )
}
export function DynamicsCurve({ f, history }: { f: Effect; history?: number[] }) {
  const p = f.params!,
    l = useLabel()
  return (
    <>
      <b>{l(...ui55.fx.uiTransferReductionHistory)}</b>
      <svg className={css.plot} viewBox="0 0 720 240">
        <path stroke="#565e6b" d="M0 240L360 0 M0 0V240H720 M360 0V240" fill="none" />
        <path stroke="#f59e0b" strokeDasharray="5 5" d={'M' + (360 + p.threshold * 6) + ' 0v240'} />
        <path
          stroke="#4285ff"
          transform="scale(.5 1)"
          strokeWidth={5}
          fill="none"
          d={path((u) => {
            const v = (u - 1) * 60
            return Math.max(0, -4 * (v - reduction(v, p) + makeup(p)))
          })}
        />
        {history?.length ? (
          <path
            stroke="#f59e0b"
            fill="none"
            transform="translate(380 0) scale(.47 1)"
            strokeWidth={3}
            d={path((u) => history[Math.floor(u * (history.length - 1))] * 6)}
          />
        ) : null}
        <text x={0} y={257}>
          −60 dB
        </text>
        <text x={334} y={257}>
          0 dB
        </text>
        <text x={390} y={18}>
          GR
        </text>
      </svg>
    </>
  )
}
export function Wave({
  data,
  choose,
  marks
}: {
  data: AudioData
  marks?: number[]
  choose: (a: number, b: number) => void
}) {
  const begin = useRef(0)
  const trace = useMemo(() => {
    const x = data.pcm
    let d = ''
    for (let i = 0; i < 720; i++) {
      let a = 0
      for (let j = Math.floor((i * x.length) / 720); j < ((i + 1) * x.length) / 720; j++)
        a = Math.max(a, Math.abs(x[j]))
      d += 'M' + i + ' ' + (40 - 39 * a).toFixed(1) + 'v' + (78 * a).toFixed(1)
    }
    return d
  }, [data])
  return (
    <svg
      viewBox="0 0 720 80"
      preserveAspectRatio="none"
      className={css.wave}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        begin.current = e.clientX
      }}
      onPointerUp={(e) => {
        const r = e.currentTarget.getBoundingClientRect(),
          to = (v: number) => (clamp((v - r.left) / r.width, 0, 1) * data.pcm.length) / 2
        if (Math.abs(begin.current - e.clientX) > 6)
          choose(to(Math.min(begin.current, e.clientX)), to(Math.max(begin.current, e.clientX)))
      }}
    >
      <path d={trace} stroke="#75abff" />
      {marks?.map((sample, i) => {
        const pos = (1440 * (sample - data.at)) / data.pcm.length
        return (
          <path key={i} d={'M' + pos + ' 0v80'} stroke="#f59e0b">
            <title>{(sample / data.hz).toFixed(4)} s</title>
          </path>
        )
      })}
    </svg>
  )
}
export function Analyzer({
  source,
  result,
  live,
  rate
}: {
  source: AudioData
  result: Result
  live?: Float32Array
  rate?: number
}) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    ref = useRef<HTMLCanvasElement>(null)
  const [size, fft] = useState(2048),
    [win, windowFn] = useState(0),
    [mode, view] = useState(0),
    [ch, channel] = useState(-1),
    [log, scale] = useState(true),
    [floor, range] = useState(90),
    [smooth, adjust] = useState(0.5),
    [hold, peak] = useState(false),
    [avg, average] = useState(true),
    [palette, tint] = useState(0),
    [cursor, status] = useState(''),
    [zoom, zoomTo] = useState(1),
    [time, crop] = useState(1),
    [offset, move] = useState(0),
    [frames, cadence] = useState(10)
  const lastFrame = useRef(0)
  const hz = mode === 5 && rate ? rate : source.hz,
    heat = mode === 4
  const cache = useRef<{ bins: Float32Array[]; times: number[] }>({ bins: [], times: [] })
  const max = Math.min(20000, hz / 2) / zoom
  const freq = (u: number) => (log ? 20 * (max / 20) ** u : u * max)
  const index = (u: number) => Math.min(size / 2, Math.round((freq(u) * size) / hz))
  useEffect(() => {
    if (mode === 5 && live && performance.now() - lastFrame.current < 1000 / frames - 10) return
    lastFrame.current = mode === 5 ? performance.now() : 0
    cache.current = { bins: [], times: [] }
    const ctx = ref.current!.getContext('2d')!,
      w = 720,
      h = 200
    ctx.fillStyle = '#111317'
    ctx.fillRect(0, 0, w, h)
    const trace = (x: Float32Array, c: number, color: string) => {
      const end = Math.max(0, x.length / 2 - size),
        first = Math.round((end * offset) / 100)
      const count = heat
        ? Math.min(240, Math.max(1, Math.ceil((end - first) / (size * 0.25 * time))))
        : hold || avg
          ? Math.max(1, Math.min(32, Math.ceil((end - first) / size)))
          : 1
      const times = Array.from({ length: count }, (_, i) =>
        Math.floor(first + (i * (end - first)) / Math.max(1, count - 1) / time)
      )
      const bins = times.map((t) => spectrum(x, size, win, c, t))
      cache.current = { bins, times }
      if (heat) {
        const pixels = ctx.createImageData(w, h)
        for (let j = 0; j < h; j++) {
          const k = index(1 - j / h)
          for (let i = 0; i < w; i++) {
            const v = clamp(1 + bins[Math.floor((i * count) / w)][k] / floor, 0, 1),
              o = (j * w + i) * 4
            pixels.data[o] = 255 * (palette ? v : v * v)
            pixels.data[o + 1] = 255 * (palette ? v * v : v)
            pixels.data[o + 2] = 255 * (palette ? Math.sqrt(v) : 0.15 + 0.7 * Math.sqrt(v))
            pixels.data[o + 3] = 255
          }
        }
        ctx.putImageData(pixels, 0, 0)
        return
      }
      const series = bins[0].slice()
      for (let i = 1; i < count; i++)
        for (let j = 0; j < series.length; j++)
          series[j] = hold
            ? Math.max(series[j], bins[i][j])
            : series[j] + (bins[i][j] - series[j]) * (avg ? 1 / (i + 1) : 1 - smooth)
      cache.current = { bins: [series], times: [first] }
      ctx.strokeStyle = color
      ctx.lineWidth = 1.8
      ctx.beginPath()
      let last = series[0]
      for (let i = 0; i < w; i++) {
        const k = index(i / w)
        let v = series[k]
        for (let j = k + 1; j < index((i + 1) / w); j++) v = Math.max(v, series[j])
        last += (v - last) * (1 - smooth)
        ctx.lineTo(i, clamp((-last * h) / floor, 0, h))
      }
      ctx.stroke()
    }
    if (mode === 0 || mode === 1) trace(source.pcm, ch, '#7694c2')
    if (mode === 0 || mode === 2 || heat) trace(result.data, ch, '#22c55e')
    if (mode === 3) {
      trace(result.data, 0, '#22c55e')
      trace(result.data, 1, '#af89ff')
    }
    if (mode === 5 && live) trace(live, ch, '#22c55e')
    ctx.fillStyle = '#ccd3dc'
    ctx.font = '12px Arial'
    if (heat) ctx.fillText('0 – ' + hzName(max) + ' Hz', 6, 16)
    else {
      for (const f of ticks.filter((t) => t <= max)) {
        const u = log ? Math.log(f / 20) / Math.log(max / 20) : f / max
        if (log || f >= max / 12) ctx.fillText(hzName(f), Math.min(688, u * w), 196)
      }
      ctx.fillText('−' + floor / 2 + ' dB', 5, 100)
    }
  }, [
    source,
    result,
    size,
    win,
    mode,
    ch,
    log,
    floor,
    smooth,
    hold,
    avg,
    palette,
    zoom,
    time,
    offset,
    hz,
    frames,
    mode === 5 ? live : null
  ])
  return (
    <>
      <div className={css.row}>
        <select value={mode} onChange={(e) => view(+e.target.value)}>
          {l(...ui55.fx.uiBeforeAfterInputOutputStereoSpectrogram)
            .split(',')
            .map((x, i) => (
              <option value={i} key={x}>
                {x}
              </option>
            ))}
        </select>
        <select aria-label="FFT" value={size} onChange={(e) => fft(+e.target.value)}>
          {fftSizes.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <select value={win} onChange={(e) => windowFn(+e.target.value)}>
          {windows.map((v, i) => (
            <option key={v} value={i}>
              {v}
            </option>
          ))}
        </select>
        <select value={ch} onChange={(e) => channel(+e.target.value)}>
          <option value={-1}>L+R</option>
          <option value={0}>L</option>
          <option value={1}>R</option>
        </select>
        <button aria-pressed={log} onClick={() => scale(!log)}>
          Log
        </button>
        <small>{(hz / size).toFixed(2)} Hz/bin</small>
      </div>
      {mode === 5 && (
        <small data-meter-source={rate ? 'worklet' : 'buffer'}>
          <select
            aria-label={l(...ui55.fx.uiUpdateFrequency)}
            value={frames}
            onChange={(e) => cadence(+e.target.value)}
          >
            {[2, 5, 10].map((n) => (
              <option value={n} key={n}>
                {n} Hz
              </option>
            ))}
          </select>
          {rate ? 'AudioWorklet' : l(...ui55.fx.uiPcmBuffer)} · {hz} Hz
        </small>
      )}
      <canvas
        ref={ref}
        width={720}
        height={200}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect(),
            u = (e.clientX - r.left) / r.width,
            v = (e.clientY - r.top) / r.height
          const { times, bins } = cache.current,
            t = heat ? clamp(Math.floor(u * times.length), 0, times.length - 1) : 0,
            k = index(heat ? 1 - v : u)
          if (!bins[t]) return
          status(
            (mode === 5 ? l(...ui55.fx.uiLive) + ' · ' : ((times[t] + source.at) / hz).toFixed(3) + ' s · ') +
              Math.round((k * hz) / size) +
              ' Hz · ' +
              bins[t]?.[k]?.toFixed(1) +
              ' dB'
          )
        }}
      />
      <div className={css.row}>
        <button onClick={() => zoomTo(zoom === 8 ? 1 : zoom * 2)}>Hz ×{zoom}</button>
        <button onClick={() => crop(time === 8 ? 1 : time * 2)}>s ×{time}</button>
        <input
          type="range"
          aria-label={uiText55('locTime')}
          min={0}
          max={100}
          value={offset}
          onChange={(e) => move(+e.target.value)}
        />
        <button onClick={() => range(floor === 120 ? 60 : floor + 30)}>−{floor} dB</button>
        {heat ? (
          <button onClick={() => tint(1 - palette)}>{l(...ui55.common.uiColor)}</button>
        ) : (
          <>
            <button aria-pressed={hold} onClick={() => peak(!hold)}>
              Peak
            </button>
            <button aria-pressed={avg} onClick={() => average(!avg)}>
              Avg
            </button>
            <button onClick={() => adjust(smooth >= 0.75 ? 0 : smooth + 0.25)}>
              {l(...ui55.fx.uiSmooth)} {smooth}
            </button>
          </>
        )}
      </div>
      <small>{cursor}</small>
    </>
  )
}
