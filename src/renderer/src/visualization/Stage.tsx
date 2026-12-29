import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useEffect, useRef, useState } from 'react'
import { drawGraphic } from '../../../shared/graphics/render'
import { CanvasRenderer, type Picture } from '../preview/render'
import { open, seek } from '../cinematic/media'
import { animationFrame, clipTime } from '../../../shared/time/mapping'
import { evaluateTransform } from '../../../shared/geometry'
import { Play, Pause, Maximize2 } from 'lucide-react'
import type { Session } from './session'
export function Stage({ s }: { s: Session }) {
  const uiText55 = useLocaleText()

  const { doc, n, playing, length, l, layer, target: r, errors } = s
  const canvas = useRef<HTMLCanvasElement>(null),
    root = useRef<HTMLDivElement>(null)
  const [quality, resize] = useState(960),
    [safe, guide] = useState(true),
    [video, bg] = useState(false),
    [before, toggle] = useState(false)
  const [pic, set] = useState<Picture>(),
    [painted, ready] = useState(0)
  const [drag, move] = useState<{ x: number; y: number; w: number; h: number }>()
  const start = useRef<{ x: number; y: number; resize: boolean } | null>(null)
  const [bound, measure] = useState({ left: 0, top: 0, width: 0, height: 0 })
  useEffect(() => {
    const el = canvas.current!,
      observer = new ResizeObserver(() =>
        measure({ left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight })
      )
    observer.observe(el)
    observer.observe(el.parentElement!)
    return () => observer.disconnect()
  }, [])
  const box = drag ?? layer
  const t = doc.startFrame + n - (r?.c.startFrame ?? 0)
  useEffect(() => {
    const ctl = new AbortController()
    set(undefined)
    if (r?.m && video && !r.missing)
      open(r.m, ctl.signal)
        .then((p) => {
          if (!ctl.signal.aborted) set(p)
        })
        .catch(() => {})
    return () => ctl.abort()
  }, [r?.m, video, r?.missing])
  useEffect(() => {
    const ctl = new AbortController()
    if (pic && r && t >= 0 && t < r.c.durationFrames)
      seek(pic, clipTime(r.c, doc.fps, t), ctl.signal)
        .then(() => {
          if (!ctl.signal.aborted) ready(t)
        })
        .catch(() => {})
    return () => ctl.abort()
  }, [pic, r, t, doc.fps])
  useEffect(() => {
    const el = canvas.current!,
      ctx = el.getContext('2d')!,
      q = Math.max(1, Math.max(doc.width, doc.height) / quality)
    const width = (el.width = Math.max(1, Math.round(doc.width / q))),
      height = (el.height = Math.max(1, Math.round(doc.height / q)))
    if (pic && r && video && t >= 0 && t < r.c.durationFrames) {
      const renderer = new CanvasRenderer(el)
      renderer.paint(
        width,
        height,
        '#10131a',
        pic,
        undefined,
        [
          {
            pic,
            transform: evaluateTransform(
              r.c.transform,
              animationFrame(r.c, doc.fps, painted),
              r.c.animation,
              r.src
            ),
            camera: r.c.camera,
            n: painted,
            cameraFrame: animationFrame(r.c, doc.fps, painted, true),
            fps: doc.fps,
            frame: r.c.startFrame + painted
          }
        ],
        q
      )
      renderer.dispose()
    }
    const base = before && s.old && s.dirty ? s.old.doc : doc
    if (base === doc && errors) return
    const d = drag
      ? { ...doc, layers: doc.layers.map((q) => (q.id === layer.id ? { ...q, ...drag } : q)) }
      : base
    drawGraphic(ctx, d, Math.min(n, length - 1) + d.offset, { width, height }, doc.startFrame + n, new Map())
    if (safe && !playing) {
      ctx.strokeStyle = '#bcd4ff6b'
      ctx.setLineDash([5, 5])
      ctx.strokeRect(width * 0.05, height * 0.05, width * 0.9, height * 0.9)
    }
  }, [
    before,
    doc,
    n,
    safe,
    quality,
    pic,
    r,
    t,
    video,
    painted,
    s.old?.doc,
    errors,
    length,
    playing,
    drag,
    layer,
    s.dirty
  ])
  return (
    <div className="dv-stage" ref={root}>
      <div className="dv-screen">
        <canvas
          ref={canvas}
          data-testid="dv-canvas"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect(),
              x = (e.clientX - rect.left) / rect.width,
              y = (e.clientY - rect.top) / rect.height
            const idx = s.panels.findIndex((c) =>
              doc.layers.some(
                (q) => q.id === c.id && Math.abs(q.x - x) <= q.w / 2 && Math.abs(q.y - y) <= q.h / 2
              )
            )
            if (idx >= 0) {
              s.focus(idx)
              s.show('Source')
            }
          }}
        />
        {s.mode === 'Layout' && !s.c.locked && !playing && !before && !errors && (
          <div
            className="dv-handle"
            data-testid="dv-handle"
            style={{
              left: bound.left + (box.x - box.w / 2) * bound.width,
              top: bound.top + (box.y - box.h / 2) * bound.height,
              width: bound.width * box.w,
              height: bound.height * box.h
            }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              start.current = { x: e.clientX, y: e.clientY, resize: e.target !== e.currentTarget }
            }}
            onPointerMove={(e) => {
              const at = start.current
              if (!at || !bound.width || !bound.height) return
              const dx = (e.clientX - at.x) / bound.width,
                dy = (e.clientY - at.y) / bound.height
              const w = at.resize ? Math.max(0.1, Math.min(1, layer.w + dx)) : layer.w,
                h = at.resize ? Math.max(0.1, Math.min(1, layer.h + dy)) : layer.h
              move({
                x: Math.max(w / 2, Math.min(1 - w / 2, layer.x + (at.resize ? (w - layer.w) / 2 : dx))),
                y: Math.max(h / 2, Math.min(1 - h / 2, layer.y + (at.resize ? (h - layer.h) / 2 : dy))),
                w,
                h
              })
            }}
            onPointerCancel={() => {
              start.current = null
              move(undefined)
            }}
            onPointerUp={() => {
              start.current = null
              if (drag)
                s.update({
                  ...doc,
                  layers: doc.layers.map((q) => (q.id === layer.id ? { ...q, ...drag } : q))
                })
              move(undefined)
            }}
          >
            <i />
          </div>
        )}
        {errors && !before && (
          <div className="dv-placeholder">
            <b>{l(...ui55.visualization.uiCheckTheDataTable)}</b>
            <span>{l(...ui55.visualization.uiEnterCategoryNamesAndNumbersOr)}</span>
          </div>
        )}
      </div>
      <div className="dv-controls">
        <button
          data-testid="dv-play"
          onClick={() => {
            if (!playing && n >= length - 1) s.seek(0)
            s.play(!playing)
          }}
        >
          {playing ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <span>
          {Math.min(n + 1, length)} / {length}
        </span>
        <input
          type="range"
          aria-label={l(...ui55.common.uiFrame)}
          value={Math.min(n, length - 1)}
          min={0}
          max={length - 1}
          onChange={(e) => s.seek(+e.target.value)}
        />
        <button aria-pressed={safe} onClick={() => guide(!safe)}>
          {l(...ui55.common.uiSafe)}
        </button>
        <button disabled={!r} aria-pressed={video} onClick={() => bg(!video)}>
          {l(...ui55.common.uiVideo)}
        </button>
        <button disabled={!s.old || !s.dirty} aria-pressed={before} onClick={() => toggle(!before)}>
          {l(...ui55.common.uiBefore)}
        </button>
        <select value={quality} onChange={(e) => resize(+e.target.value)}>
          {[480, 960, 1600, 8192].map((q, i) => (
            <option value={q} key={i}>
              {(s.ko ? ['초안', '균형', '고품질', '원본'] : ['Draft', 'Balanced', 'High', 'Full'])[i]}
            </option>
          ))}
        </select>
        <button
          aria-label={uiText55('aFull')}
          onClick={() =>
            document.fullscreenElement ? document.exitFullscreen() : root.current?.requestFullscreen()
          }
        >
          <Maximize2 size={14} />
        </button>
      </div>
    </div>
  )
}
