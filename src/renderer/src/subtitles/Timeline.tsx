import { ui55 } from '../i18n/labels'
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { Lock, Unlock, Eye, EyeOff, Magnet, AudioLines } from 'lucide-react'
import { contentLength } from '../../../shared/project'
import { indexOfCues, type Cue, type Track } from '../../../shared/subtitles/model'
import { seconds, retime, fps, time, toMS } from '../../../shared/subtitles/timing'
import { silence, type Wave } from '../../../shared/subtitles/wave'
import { patchTrack } from '../../../shared/subtitles/edit'
import { useLabel } from '../components/engine/state'
import { program } from '../preview/transport'
import { useBook, useSub, set, fail, pick, chosen, move, edit, openTrack } from './state'
import css from './subtitles.module.css'
const left = 121
function Peaks({
  wave,
  width,
  h,
  x,
  start,
  end
}: {
  wave: Wave
  width: number
  h: number
  x: number
  start: number
  end: number
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const a = Math.max(0, start - x),
    w = Math.ceil(Math.max(1, Math.min(end, x + width) - x - a))
  useEffect(() => {
    const g = canvas.current!.getContext('2d')!,
      p = wave.peaks
    g.clearRect(0, 0, w, h)
    g.fillStyle = '#71d5bb'
    for (let i = 0; i < w; i++) {
      const from = Math.floor(((i + a) / width) * p.length),
        until = Math.ceil(((i + a + 1) / width) * p.length)
      let peak = 0
      for (let j = from; j < until && j < p.length; j++) peak = Math.max(peak, p[j])
      const high = Math.min(h, Math.max(1, peak * h * 2))
      g.fillRect(i, (h - high) / 2, 1, high)
    }
  }, [wave, h, w, width, a])
  return <canvas width={w} height={h} style={{ position: 'absolute', left: x + a, top: 0 }} ref={canvas} />
}
export function Timeline() {
  const { seq, t, b, r, ids } = useBook(),
    l = useLabel(),
    n = program.use((s) => s.frame)
  const { audio, db, min, zoom, snap, waves, quiet, auto } = useSub()
  const rate = fps(r),
    px = zoom / rate
  const [channel, setChannel] = useState<'left' | 'right' | 'both'>('both'),
    [h, resize] = useState(45),
    [busy, running] = useState(false)
  const view = useRef<HTMLDivElement>(null),
    [start, scroll] = useState(0),
    [width, size] = useState(1200)
  const [ghost, preview] = useState<Cue[]>([])
  const clips = seq.tracks.find((v) => v.id === audio)?.clips
  const active = useRef(0)
  useEffect(() => {
    active.current++
    running(false)
    set({ waves: [], quiet: [] })
    return () => {
      active.current++
    }
  }, [clips, channel])
  useEffect(() => {
    const x: number[] = []
    for (const v of waves)
      for (const q of silence(v, db, min)) {
        const duration = v.peaks.length * v.step
        for (const at of [q.start, q.end]) x.push(v.start + Math.round((v.frames * at) / duration))
      }
    set({ quiet: x })
  }, [waves, db, min])
  async function wave() {
    if (busy) {
      active.current++
      running(false)
      await window.studio!.subtitleFile({ op: 'cancel' })
      return
    }
    const token = ++active.current
    running(true)
    try {
      const results: typeof waves = []
      for (const c of clips ?? []) {
        if (!c.assetId || !c.enabled) continue
        const speed = c.playbackRate ?? 1
        const w = await window.studio!.subtitleFile({
          op: 'wave',
          asset: c.assetId,
          channel,
          start: c.sourceSeconds?.start ?? seconds(c.sourceInFrame, r),
          duration: seconds(c.durationFrames, r) * speed
        })
        if (token !== active.current) return
        if (typeof w === 'string' || !('peaks' in w)) throw Error('audio')
        results.push({ ...w, start: c.startFrame, frames: c.durationFrames })
      }
      set({ waves: results })
    } catch {
      fail('audio')
    } finally {
      if (token === active.current) running(false)
    }
  }
  const end = start + width
  const max = Math.max(
    contentLength(seq),
    ...b.tracks.map((t) => indexOfCues(t.cues).ends.at(-1) ?? 0),
    Math.floor(width / px)
  )
  const total = Math.min(16000000, Math.ceil(max * px) + 150)
  useLayoutEffect(() => {
    const el = view.current!,
      ob = new ResizeObserver(() => size(el.clientWidth))
    ob.observe(el)
    return () => ob.disconnect()
  }, [])
  useEffect(() => {
    if (auto && view.current && (n * px < start || n * px > end - 140))
      view.current.scrollLeft = Math.max(0, n * px - width * 0.22)
  }, [n, px, auto])
  function drag(e: PointerEvent, c: Cue, lane: Track, side = 0) {
    e.stopPropagation()
    if (e.ctrlKey || e.shiftKey) {
      pick(c, true, false)
      return
    }
    const group = ids.includes(c.id) && !side ? chosen(lane) : [c]
    if (!ids.includes(c.id)) pick(c, false, false)
    if (lane.locked || c.locked || e.button) return
    program.pause()
    const startX = e.clientX,
      ctl = new AbortController(),
      options = { signal: ctl.signal }
    const magnets = [
      n,
      ...quiet,
      ...seq.markers.map((v) => v.frame),
      ...seq.tracks.flatMap((t) => t.clips.flatMap((c) => [c.startFrame, c.startFrame + c.durationFrames])),
      ...lane.cues.filter((v) => !group.includes(v)).flatMap((v) => [v.startFrame, v.endFrame])
    ]
    let result: Cue[] = []
    const stop = (cancel = false) => {
      ctl.abort()
      preview([])
      if (cancel) return
      if (result.length) {
        if (move(result)) program.seek(result[0].startFrame)
      } else program.seek(c.startFrame)
    }
    window.addEventListener(
      'pointermove',
      (ev) => {
        let delta = Math.round((ev.clientX - startX) / px)
        if (snap && !ev.altKey) {
          const anchors = side < 0 ? [c.startFrame] : side > 0 ? [c.endFrame] : [c.startFrame, c.endFrame]
          let best = 7 / px,
            diff = 0
          for (const a of anchors)
            for (const m of magnets) {
              const d = m - a - delta
              if (Math.abs(d) < best) {
                diff = d
                best = Math.abs(d)
              }
            }
          delta += diff
        }
        if (side < 0) delta = Math.min(delta, c.endFrame - c.startFrame - 1)
        if (side > 0) delta = Math.max(delta, c.startFrame + 1 - c.endFrame)
        else delta = Math.max(delta, -Math.min(...group.map((v) => v.startFrame)))
        result = group.map((v) =>
          retime(v, r, v.startFrame + (side > 0 ? 0 : delta), v.endFrame + (side < 0 ? 0 : delta))
        )
        preview(result)
      },
      options
    )
    window.addEventListener('pointerup', () => stop(), options)
    window.addEventListener('pointercancel', () => stop(true), options)
    window.addEventListener('blur', () => stop(true), options)
    window.addEventListener(
      'keydown',
      (ev) => {
        if (ev.key === 'Escape') stop(true)
      },
      options
    )
  }
  const tick = [1, 2, 5, 10, 15, 30, 60, 120].find((k) => k * zoom >= 75) ?? 300
  const extent = { width: total }
  return (
    <div className={css.timeline} id="subtitle-timeline" tabIndex={0}>
      <div className={css.head}>
        <strong>{time(toMS(n, r))}</strong>
        <button
          aria-pressed={snap}
          title={l(...ui55.subtitles.uiSnapAltToBypass)}
          onClick={() => set({ snap: !snap })}
        >
          <Magnet size={13} />
        </button>
        <input
          type="range"
          min={2}
          max={260}
          value={zoom}
          aria-label={l(...ui55.common.uiZoom)}
          onChange={(e) => set({ zoom: +e.target.value })}
        />
        <select
          aria-label={l(...ui55.subtitles.uiAudioTrack)}
          value={audio}
          onChange={(e) => set({ audio: e.target.value })}
        >
          {seq.tracks
            .filter((t) => t.kind === 'audio')
            .map((t) => (
              <option value={t.id} key={t.id}>
                {t.id} · {t.name}
              </option>
            ))}
        </select>
        <select
          aria-label={l(...ui55.common.uiChannel)}
          value={channel}
          onChange={(e) => setChannel(e.target.value as typeof channel)}
        >
          {(['both', 'left', 'right'] as const).map((v, i) => (
            <option value={v} key={v}>
              {l('Stereo|Left|Right', '스테레오|왼쪽|오른쪽').split('|')[i]}
            </option>
          ))}
        </select>
        <button onClick={wave} disabled={!clips?.length} data-cue-wave="">
          <AudioLines size={14} />
          {busy ? l(...ui55.common.uiCancel) : l(...ui55.subtitles.uiWaveform)}
        </button>
        <input
          type="range"
          value={h}
          min={22}
          max={120}
          aria-label={l(...ui55.subtitles.uiWaveHeight)}
          onChange={(e) => resize(+e.target.value)}
        />
        <small>{l(...ui55.common.uiSilence)}</small>
        <input
          value={db}
          type="number"
          min={-100}
          max={0}
          aria-label="dB"
          onChange={(e) => set({ db: +e.target.value })}
        />
        dB
        <input
          type="number"
          aria-label={l(...ui55.subtitles.uiMinimumSilence)}
          step=".05"
          value={min}
          min={0.02}
          max={10}
          onChange={(e) => set({ min: +e.target.value })}
        />
        s
        <button disabled={!quiet.length} onClick={() => program.seek(quiet.find((m) => m > n) ?? quiet[0])}>
          {l(...ui55.subtitles.uiNextEdge)} · {quiet.length}
        </button>
      </div>
      <div className={css.scrollTime} ref={view} onScroll={(e) => scroll(e.currentTarget.scrollLeft)}>
        <div
          style={{ position: 'relative', width: left + total, minHeight: '100%' }}
          onPointerDown={(e) => {
            if ((e.target as Element).closest('button,input,select')) return
            const x = e.clientX - e.currentTarget.getBoundingClientRect().left - left
            if (x >= 0) program.seek(Math.round(x / px))
          }}
        >
          <div className={css.playhead} style={{ left: left + n * px }} />
          <div className={css.lane} style={{ height: 24 }}>
            <b>{l(...ui55.subtitles.uiTime)}</b>
            <div style={extent}>
              {Array.from(
                { length: Math.ceil(width / (tick * zoom)) + 2 },
                (_, i) => tick * (i + Math.floor(start / (tick * zoom)))
              ).map((v) => (
                <span key={v} className={css.tick} style={{ left: v * zoom }}>
                  {time(v * 1000).slice(0, 8)}
                </span>
              ))}
            </div>
          </div>
          {b.tracks.map((lane) => (
            <div key={lane.id} className={css.lane} data-cue-lane={lane.id} data-on={t.id === lane.id}>
              <b>
                <button onClick={() => openTrack(lane)}>{lane.name}</button>
                <button onClick={() => edit(patchTrack(b, { ...lane, visible: !lane.visible }))}>
                  {lane.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                </button>
                <button onClick={() => edit(patchTrack(b, { ...lane, locked: !lane.locked }))}>
                  {lane.locked ? <Lock size={13} /> : <Unlock size={13} />}
                </button>
              </b>
              <div style={extent}>
                {indexOfCues(lane.cues)
                  .between(start / px, end / px)
                  .map((v) => {
                    const g = ghost.find((a) => a.id === v.id) ?? v
                    return (
                      <button
                        key={v.id}
                        data-cue-block={v.id}
                        className={css.block}
                        aria-pressed={ids.includes(v.id)}
                        title={v.text}
                        onPointerDown={(e) => drag(e, v, lane)}
                        onDoubleClick={() => {
                          pick(v)
                          set({ undoFocus: getFocus() })
                        }}
                        style={{
                          left: g.startFrame * px,
                          width: Math.max(2, (g.endFrame - g.startFrame) * px - 1),
                          opacity: v.disabled || !lane.visible ? 0.48 : 1
                        }}
                      >
                        <i onPointerDown={(e) => drag(e, v, lane, -1)} />
                        {v.locked ? '◆ ' : ''}
                        {v.text}
                        <i onPointerDown={(e) => drag(e, v, lane, 1)} />
                      </button>
                    )
                  })}
              </div>
            </div>
          ))}
          {seq.tracks
            .filter((t) => t.kind === 'video' && t.clips.length)
            .map((t) => (
              <div key={t.id} className={css.lane} style={{ height: 24 }}>
                <b>
                  {t.id} · {t.name}
                </b>
                <div style={extent}>
                  {t.clips
                    .filter((c) => c.startFrame * px < end && (c.startFrame + c.durationFrames) * px > start)
                    .map((c) => (
                      <span
                        className={css.video}
                        key={c.id}
                        style={{ left: c.startFrame * px, width: c.durationFrames * px - 1 }}
                      >
                        {c.name}
                      </span>
                    ))}
                </div>
              </div>
            ))}
          <div className={css.lane} style={{ height: h }}>
            <b>{audio}</b>
            <div style={extent}>
              {clips?.map((c) => (
                <span
                  key={c.id}
                  className={css.audio}
                  style={{ left: c.startFrame * px, width: c.durationFrames * px }}
                >
                  {!waves.length && c.name}
                </span>
              ))}
              {waves
                .filter((v) => v.start * px < end && (v.start + v.frames) * px > start)
                .map((v) => (
                  <Peaks
                    key={v.start}
                    wave={v}
                    width={v.frames * px}
                    x={v.start * px}
                    h={h}
                    start={start}
                    end={end}
                  />
                ))}
              {quiet
                .filter((n) => n * px >= start && n * px <= end)
                .map((n, i) => (
                  <i
                    key={i}
                    style={{
                      position: 'absolute',
                      left: n * px,
                      height: h,
                      borderLeft: '1px dashed #eabc6780'
                    }}
                  />
                ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
const getFocus = () => useSub.getState().undoFocus + 1
