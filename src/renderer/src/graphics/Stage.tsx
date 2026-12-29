import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Play, Pause, Grid2x2, Magnet, Scan, RotateCcw } from 'lucide-react'
import { CanvasRenderer, type Picture } from '../preview/render'
import { open, seek } from '../cinematic/media'
import { evaluateTransform } from '../../../shared/geometry'
import { animationFrame, clipTime } from '../../../shared/time/mapping'
import { drawGraphic } from '../../../shared/graphics/render'
import { clamp, type GraphicDocument, type Point } from '../../../shared/graphics/model'
import { locate } from '../../../shared/graphics/tracking'
import type { Session } from './session'
import { tr } from './labels'
export function Stage({ s }: { s: Session }) {
  const uiText55 = useLocaleText()

  const { d, v, n, l, ko, r, a, change, select, selected, playing, play, length } = s
  const [grid, drawGrid] = useState(false),
    [snap, snapping] = useState(true),
    [safe, guide] = useState(true),
    [quality, scale] = useState(1),
    [view, show] = useState('Animated'),
    [zoom, resize] = useState(1)
  const [pic, load] = useState<Picture>(),
    [failed, fail] = useState(false),
    [painted, ready] = useState(0),
    [assets, setAssets] = useState(new Map<string, CanvasImageSource>())
  const canvas = useRef<HTMLCanvasElement>(null),
    renderer = useRef<CanvasRenderer | null>(null)
  const ids = d.layers
    .map((l) => l.asset)
    .filter(Boolean)
    .join('|')
  const frame = d.startFrame + n,
    time = frame - (r?.c.startFrame ?? 0),
    ref = r && { clip: r.c, size: r.src }
  const work = useRef<{
    doc: GraphicDocument
    start: Point
    ids: string[]
    tool: string
    node: number
  } | null>(null)
  useEffect(() => {
    const ctl = new AbortController()
    fail(false)
    load(undefined)
    if (r?.m && !r.missing)
      open(r.m, ctl.signal)
        .then((p) => {
          if (!ctl.signal.aborted) load(p)
        })
        .catch(() => {
          if (!ctl.signal.aborted) fail(true)
        })
    return () => ctl.abort()
  }, [r?.m, r?.missing])
  useEffect(() => {
    const ctl = new AbortController(),
      items = new Map<string, CanvasImageSource>()
    setAssets(items)
    for (const id of new Set(ids.split('|'))) {
      const asset = a.x.assets.get(id)
      if (asset?.type === 'image')
        open(asset, ctl.signal)
          .then((img) => {
            if (!ctl.signal.aborted) {
              items.set(id, img)
              setAssets(new Map(items))
            }
          })
          .catch(() => {
            if (!ctl.signal.aborted) fail(true)
          })
    }
    return () => ctl.abort()
  }, [ids, a])
  useEffect(() => {
    const ctl = new AbortController()
    if (pic && r)
      seek(pic, clipTime(r.c, a.fps, time), ctl.signal)
        .then(() => {
          if (!ctl.signal.aborted) ready(time)
        })
        .catch(() => {
          if (!ctl.signal.aborted) fail(true)
        })
    return () => ctl.abort()
  }, [pic, r, a.fps, time])
  useEffect(() => {
    const draw = new CanvasRenderer(canvas.current!)
    renderer.current = draw
    return () => draw.dispose()
  }, [])
  useEffect(() => {
    const c = canvas.current!,
      ctx = c.getContext('2d')!,
      scale = Math.max(1, Math.max(d.width, d.height) / [480, 960, 1600, 8192][quality])
    const w = Math.round(d.width / scale),
      h = Math.round(d.height / scale)
    if (pic && r && view !== 'Transparent' && time >= 0 && time < r.c.durationFrames) {
      renderer.current!.paint(
        w,
        h,
        '#10131a',
        pic,
        undefined,
        [
          {
            pic,
            transform: evaluateTransform(
              r.c.transform,
              animationFrame(r.c, a.fps, painted),
              r.c.animation,
              r.src
            ),
            camera: r.c.camera,
            n: painted,
            cameraFrame: animationFrame(r.c, a.fps, painted, true),
            fps: a.fps,
            frame: r.c.startFrame + painted
          }
        ],
        scale
      )
    } else {
      c.width = w
      c.height = h
      ctx.clearRect(0, 0, w, h)
    }
    if (view !== 'Original') {
      ctx.save()
      ctx.scale(w / d.width, h / d.height)
      try {
        drawGraphic(ctx, d, n + d.offset, d, frame, assets, r && { clip: r.c, size: r.src })
      } finally {
        ctx.restore()
      }
    }
  }, [d, view, n, assets, pic, r, quality, painted, frame, a, time])
  function point(e: PointerEvent) {
    const b = canvas.current!.getBoundingClientRect()
    return { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height }
  }
  function start(e: PointerEvent, tool: string, id: string, node = -1) {
    e.stopPropagation()
    e.preventDefault()
    if (s.locked || view === 'Original') return
    const ids = e.shiftKey ? [...new Set([id, ...selected])] : selected.includes(id) ? selected : [id]
    select(ids)
    if (e.shiftKey) return
    s.begin()
    e.currentTarget.closest('svg')!.setPointerCapture(e.pointerId)
    work.current = { doc: d, start: point(e), ids, tool, node }
  }
  function move(e: PointerEvent) {
    const w = work.current
    if (!w) return
    const p = point(e),
      dx = p.x - w.start.x,
      dy = p.y - w.start.y
    const grid = (v: number) => clamp(snap ? Math.round(v * 100) / 100 : v, -4, 4)
    let target = w.doc.target
    const layers = w.doc.layers.map((l) => {
      if (!w.ids.includes(l.id) || l.locked) return l
      if (w.tool === 'node') {
        const q = { x: (p.x - l.x) / l.w + 0.5, y: (p.y - l.y) / l.h + 0.5 }
        return { ...l, points: l.points.map((k, i) => (i === w.node ? { ...k, ...q } : k)) }
      }
      if (w.tool === 'resize')
        return { ...l, w: clamp(l.w + dx * 2, 0.005, 3), h: clamp(l.h + dy * 2, 0.005, 3) }
      if (w.tool === 'rotate')
        return {
          ...l,
          rotation: Math.round(
            (Math.atan2((p.y - l.y) * d.height, (p.x - l.x) * d.width) * 180) / Math.PI + 90
          )
        }
      if (l.role === 'target' && l.space !== 'screen') return l
      if (l.role === 'target') target = { x: grid(w.doc.target.x + dx), y: grid(w.doc.target.y + dy) }
      return { ...l, x: grid(l.x + dx), y: grid(l.y + dy) }
    })
    change({ ...w.doc, layers, target })
  }
  function stop() {
    if (work.current) {
      s.end()
      work.current = null
    }
  }
  const tall = d.height > d.width
  return (
    <section className="gc-stage">
      <div className="gc-row">
        <select value={view} onChange={(e) => show(e.target.value)}>
          {['Animated', 'Original', 'Transparent'].map((o) => (
            <option value={o} key={o}>
              {tr(ko, o)}
            </option>
          ))}
        </select>
        {[
          [Grid2x2, l(...ui55.common.uiGrid), grid, drawGrid],
          [Scan, l(...ui55.common.uiSafeArea), safe, guide],
          [Magnet, l(...ui55.common.uiSnap), snap, snapping]
        ].map(([Icon, label, on, set]) => {
          const I = Icon as typeof Scan
          return (
            <button
              title={String(label)}
              key={String(label)}
              aria-pressed={!!on}
              onClick={() => (set as typeof guide)(!on)}
            >
              <I size={15} />
            </button>
          )
        })}
        <select value={quality} onChange={(e) => scale(+e.target.value)}>
          {['Draft', 'Balanced', 'High', 'Full'].map((o, i) => (
            <option value={i} key={o}>
              {tr(ko, o)}
            </option>
          ))}
        </select>
        <select value={zoom} onChange={(e) => resize(+e.target.value)}>
          {[0.5, 1, 1.5, 2, 3].map((o) => (
            <option value={o} key={o}>
              {o === 1 ? l(...ui55.common.uiFit) : o * 100 + '%'}
            </option>
          ))}
        </select>
      </div>
      <div className="gc-viewport">
        <div
          className="gc-frame"
          style={{
            aspectRatio: d.width + '/' + d.height,
            width: 'min(' + zoom * 96 + 'cqw,' + (zoom * 94 * d.width) / d.height + 'cqh)'
          }}
        >
          <canvas ref={canvas} data-testid="gc-canvas" />
          {view !== 'Original' && (
            <svg
              viewBox="0 0 1000 1000"
              preserveAspectRatio="none"
              onPointerMove={move}
              onPointerUp={stop}
              onPointerCancel={stop}
            >
              {grid &&
                Array.from({ length: 9 }, (_, i) => (
                  <path
                    key={i}
                    d={'M' + (i + 1) * 100 + ' 0v1000 M0 ' + (i + 1) * 100 + 'h1000'}
                    stroke="#deeaff33"
                  />
                ))}
              {safe && (
                <rect
                  x="50"
                  y="55"
                  width="900"
                  height={tall ? 755 : 885}
                  stroke="#ffffffa8"
                  strokeDasharray="9 9"
                  fill="none"
                />
              )}
              {!playing &&
                d.layers.map((layer) => {
                  if (!layer.visible || (layer.type === 'group' && layer !== v)) return null
                  const at = locate(d, layer.space, frame, d, ref),
                    follow =
                      layer.role === 'target' ||
                      (layer.space !== 'screen' && layer.type !== 'line' && layer.type !== 'lens')
                  const x = (layer.x + (follow ? at.x - d.target.x : 0)) * 1000,
                    y = (layer.y + (follow ? at.y - d.target.y : 0)) * 1000,
                    w = layer.w * 1000,
                    h = layer.h * 1000
                  const picked = selected.includes(layer.id)
                  return (
                    <g key={layer.id}>
                      <rect
                        x={x - w / 2}
                        y={y - h / 2}
                        width={w}
                        height={h}
                        fill="transparent"
                        stroke={picked ? '#77ede0' : 'none'}
                        strokeWidth={2}
                        onPointerDown={(e) => start(e, 'move', layer.id)}
                      />
                      {picked && !layer.locked && (
                        <>
                          <rect
                            x={x + w / 2 - 7}
                            y={y + h / 2 - 10}
                            width={14}
                            height={20}
                            fill="#77ede0"
                            onPointerDown={(e) => start(e, 'resize', layer.id)}
                          />
                          <ellipse
                            cx={x}
                            cy={y - h / 2 - 24}
                            rx="7"
                            ry="10"
                            fill="#fff"
                            onPointerDown={(e) => start(e, 'rotate', layer.id)}
                          />
                          {layer.shape === 'Custom Path' &&
                            layer.points.map((p, i) => (
                              <circle
                                key={i}
                                cx={x + (p.x - 0.5) * w}
                                cy={y + (p.y - 0.5) * h}
                                r="10"
                                fill="#ffd884"
                                onPointerDown={(e) => start(e, 'node', layer.id, i)}
                              />
                            ))}
                        </>
                      )}
                    </g>
                  )
                })}
            </svg>
          )}
        </div>
      </div>
      <div className="gc-row gc-transport">
        <button aria-label={uiText55('aResetTime')} onClick={() => s.seek(0)}>
          <RotateCcw size={14} />
        </button>
        <button data-testid="gc-play" onClick={() => play(!playing)}>
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <input type="range" min={0} max={length - 1} value={n} onChange={(e) => s.seek(+e.target.value)} />
        <output>
          {n + 1} / {length}
        </output>
      </div>
      {failed && <span>{l(...ui55.graphics.uiCheckSourceMedia)}</span>}
    </section>
  )
}
