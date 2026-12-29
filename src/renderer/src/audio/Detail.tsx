import { ui55 } from '../i18n/labels'
import { useEffect, useRef, useState } from 'react'
import { Expand, Minimize2, Play, ZoomIn, ZoomOut, Scan, AudioLines } from 'lucide-react'
import { type Clip, type Point } from '../../../shared/audio/model'
import { bounds, frameToSample, sampleToFrame, convert } from '../../../shared/audio/clock'
import { clamp } from '../../../shared/audio/dsp'
import { Wave } from './Wave'
import { useFocus, useDesk, desk, get, play, update, warn, zero } from './state'
import { program } from '../preview/transport'
import { timecode } from '../features/time'
import { useLabel } from '../components/engine/state'
import { audition, useAudio, stopScrub } from './playback'
import { Monitor } from '../components/preview/Monitor'
export function points(c: Clip, hz: number) {
  const e = c.audio.edit
  return (e?.points ?? []).map((v) => ({ ...v, sample: convert(v.sample, e!.hz, hz) }))
}
export function addPoint(c: Clip, n: number, value = 0) {
  const pt: Point = { id: crypto.randomUUID(), sample: n, valueDb: value, mode: 'linear' }
  update(c, (v) => {
    const e = v.audio.edit!
    e.points = [...(e.points ?? []).filter((q) => q.sample !== n), pt].sort((a, b) => a.sample - b.sample)
  })
  desk({ pointIds: [pt.id] })
}
function View() {
  const { clip: c, track: t, k, asset, p } = useFocus(),
    l = useLabel()
  const { lo, width, range, expanded, snap, pointIds } = useDesk()
  const frame = program.use((s) => s.frame),
    exact = useAudio((s) => s.cursor),
    post = useAudio((s) => s.post)
  const [unit, setUnit] = useState('s')
  const last = useRef(0),
    anchor = useRef(0),
    drag = useRef('')
  const hz = k.sampleRate,
    r = k.frameRate
  useEffect(() => {
    desk({ range: [0, 0], width: 0, lo: 0, pointIds: [] })
    useAudio.setState({ limit: null })
  }, [c?.id])
  if (!c || !asset || !t)
    return (
      <div className="aud-blank">
        <AudioLines size={30} />
        {l(...ui55.audio.uiSelectAnAudioClipBelowTo)}
      </div>
    )
  const b = bounds(c, k),
    length = clamp(width || b.length, 1, b.length),
    from = clamp(lo, 0, b.length - length)
  const x = (n: number) => ((n - from) / length) * 100 + '%'
  const fmt = (n: number) =>
    unit === 's'
      ? (n / hz).toFixed(3) + ' s'
      : unit === 'ms'
        ? ((n / hz) * 1000).toFixed(2) + ' ms'
        : unit === 'f'
          ? sampleToFrame(n, r, hz).toFixed(2) + ' f'
          : unit === 'tc'
            ? timecode(Math.floor(sampleToFrame(n, r, hz)), r)
            : String(Math.round(n))
  const [a, z] = range,
    at = (exact >= 0 ? exact : frameToSample(frame, r, hz)) - b.start
  const fit = (n: number, center: number) => {
    const w = clamp(Math.round(n), 1, b.length)
    desk({ width: w, lo: Math.round(clamp(center - w / 2, 0, b.length - w)) })
  }
  const local = (el: HTMLElement, client: number) => {
    const box = el.getBoundingClientRect(),
      n = from + ((client - box.left) / box.width) * length
    const v =
      snap === 'ms'
        ? (Math.round((n / hz) * 1000) * hz) / 1000
        : snap === 'frame'
          ? frameToSample(Math.round(sampleToFrame(n, r, hz)), r, hz)
          : n
    return clamp(Math.round(v), 0, b.length)
  }
  const gain = (el: HTMLElement, client: number) => {
    const box = el.getBoundingClientRect()
    return (
      Math.round(
        clamp(20 * Math.log10(Math.max(0.001, (1 - (client - box.top) / box.height) / 0.65)), -60, 24) * 10
      ) / 10
    )
  }
  const jump = (n: number) => {
    program.seek(Math.floor(sampleToFrame(b.start + n, r, hz)))
  }
  return (
    <section className="aud-detail">
      <div className="aud-bar">
        <button title={l(...ui55.audio.uiPlaySelection)} onClick={() => play(c)}>
          <Play size={14} />
        </button>
        <strong>{c.name}</strong>
        <button title={l(...ui55.audio.uiZoomIn)} onClick={() => fit(length / 2, a || length / 2 + from)}>
          <ZoomIn size={15} />
        </button>
        <button title={l(...ui55.audio.uiZoomOut)} onClick={() => fit(length * 2, a || length / 2 + from)}>
          <ZoomOut size={15} />
        </button>
        <button title={l(...ui55.audio.uiFitClip)} onClick={() => fit(b.length, 0)}>
          <Scan size={14} />
        </button>
        <button disabled={a >= z} onClick={() => fit(z - a, (a + z) / 2)}>
          {l(...ui55.common.uiRange)}
        </button>
        <button
          onClick={() => {
            fit(120, a)
            setUnit('sample')
          }}
        >
          PCM
        </button>
        <select
          aria-label={l(...ui55.audio.uiTimeUnit)}
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
        >
          {['s', 'ms', 'sample', 'f', 'tc'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <button onClick={() => desk({ expanded: !expanded })} title={l(...ui55.audio.uiExpandEditor)}>
          {expanded ? <Minimize2 size={14} /> : <Expand size={14} />}
        </button>
      </div>
      <div className="aud-ruler">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i}>{fmt(from + (length * i) / 4)}</span>
        ))}
      </div>
      <div
        data-audio-range
        className="aud-plot"
        onPointerDown={(e) => {
          if (e.button !== 0) return
          const item = (e.target as HTMLElement).dataset.point
          e.currentTarget.setPointerCapture(e.pointerId)
          const n = local(e.currentTarget, e.clientX)
          if (item) {
            drag.current = item
            desk({ pointIds: e.ctrlKey ? [...new Set([...pointIds, item])] : [item] })
            return
          }
          if (e.altKey) {
            addPoint(c, n, gain(e.currentTarget, e.clientY))
            return
          }
          program.pause()
          anchor.current = n
          desk({ range: [n, n], pointIds: [] })
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId) || drag.current) return
          const n = local(e.currentTarget, e.clientX)
          desk({ range: [Math.min(n, anchor.current), Math.max(n, anchor.current)] })
          if (useAudio.getState().scrub && performance.now() - last.current > 80) {
            last.current = performance.now()
            audition(p, b.start + n, n < anchor.current)
          }
        }}
        onPointerUp={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
          const n = local(e.currentTarget, e.clientX),
            id = drag.current
          if (id) {
            drag.current = ''
            const db = gain(e.currentTarget, e.clientY)
            update(c, (v) => {
              const q = v.audio.edit!
              q.points = q.points
                ?.map((pt) => (pt.id === id ? { ...pt, sample: n, valueDb: db } : pt))
                .sort((a, b) => a.sample - b.sample)
            })
            return
          }
          stopScrub()
          const start = Math.min(n, anchor.current),
            end = Math.max(n, anchor.current)
          desk({ range: [start, end] })
          jump(start)
          if (get().autoZero)
            void zero(c, start, 0)
              .then((v) => {
                desk({ range: [v, Math.max(v, end === start ? v : end)] })
                jump(v)
              })
              .catch(warn)
        }}
        onPointerCancel={() => {
          drag.current = ''
        }}
      >
        <Wave clip={c} asset={asset} track={t} clock={k} from={from} length={length} />
        <span className="aud-select" style={{ left: x(a), width: ((z - a) / length) * 100 + '%' }} />
        <i className="aud-needle" style={{ left: x(at) }} />
        {points(c, hz)
          .filter((pt) => pt.sample >= from && pt.sample < from + length)
          .map((pt) => (
            <i
              key={pt.id}
              title={pt.valueDb + ' dB'}
              className="aud-dot"
              data-point={pt.id}
              data-active={pointIds.includes(pt.id)}
              style={{
                left: x(pt.sample),
                top: clamp(1 - 0.65 * 10 ** (pt.valueDb / 20), 0.04, 0.96) * 100 + '%'
              }}
            />
          ))}
      </div>
      {length < b.length && (
        <input
          type="range"
          min={0}
          max={b.length - length}
          value={from}
          onChange={(e) => desk({ lo: +e.target.value })}
        />
      )}
      <div className="aud-status">
        <button onClick={() => useAudio.setState({ post: !post })}>
          {post ? l(...ui55.audio.uiGainPreview) : l(...ui55.audio.uiSource)}
        </button>{' '}
        {fmt(a)} → {fmt(z)}　Δ {fmt(z - a)}　·　{hz / 1000} kHz
      </div>
    </section>
  )
}
export function Detail() {
  const expanded = useDesk((s) => s.expanded)
  return (
    <div className="aud-center" data-expanded={expanded}>
      <div className="aud-monitor">
        <Monitor />
      </div>
      <View />
    </div>
  )
}
