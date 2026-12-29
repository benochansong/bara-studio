import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState, useRef, type PointerEvent } from 'react'
import { type L, type Point } from '../../../shared/thumbnail/model'
import { clamp } from '../../../shared/graphics/model'
import { locked, snap } from '../../../shared/thumbnail/editing'
import { type Studio } from './session'
import { word } from './words'
type Drag = { at: Point; type: string; id: string; path: Point[] }
export function Stage({ s }: { s: Studio }) {
  const uiText55 = useLocaleText()

  const { d, l, mode, sel, tool, layer: a } = s,
    ref = useRef<HTMLDivElement>(null),
    drag = useRef<Drag | undefined>(undefined)
  const [path, stroke] = useState<Point[]>([]),
    [ghost, show] = useState<L[]>([]),
    [safe, guide] = useState(true),
    [grid, lines] = useState(false),
    [magnet, align] = useState(true),
    [pan, move] = useState({ x: 0, y: 0 }),
    [guides, marks] = useState<{ x?: number; y?: number }>({})
  const ratio = d.width / d.height,
    preview = !['Canvas', 'Mask', 'Original', 'Compare'].includes(mode)
  function point(e: PointerEvent) {
    const r = ref.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }
  }
  function start(e: PointerEvent, id: string, type = 'move') {
    const v = d.layers.find((l) => l.id === id)
    if (mode !== 'Canvas' || !v || locked(v, d.layers)) return
    e.stopPropagation()
    if (e.shiftKey && !tool) {
      s.select(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id])
      return
    }
    if (!sel.includes(id)) s.select([id])
    const p = point(e)
    drag.current = { at: p, id, type: tool ? 'paint' : type, path: [p] }
    ref.current!.setPointerCapture(e.pointerId)
  }
  function change(e: PointerEvent) {
    const g = drag.current
    if (!g) return
    const p = point(e),
      v = d.layers.find((x) => x.id === g.id)
    if (!v) return
    const dx = p.x - g.at.x,
      dy = p.y - g.at.y
    if (g.type === 'paint') {
      if (g.path.length < 2048) g.path.push(p)
      stroke(g.path.slice())
      return
    }
    if (g.type === 'rotate') {
      show([
        { ...v, rotation: Math.round((Math.atan2((p.y - v.y) / ratio, p.x - v.x) * 180) / Math.PI + 90) }
      ])
      return
    }
    if (g.type === 'size') {
      show([{ ...v, w: clamp(v.w + dx * 2, 0.01, 3), h: clamp(v.h + dy * 2, 0.01, 3) }])
      return
    }
    const axis = (key: 'x' | 'y', width: 'w' | 'h', delta: number) => {
      const values = [
        0,
        0.05,
        1 / 3,
        0.5,
        2 / 3,
        0.95,
        1,
        ...d.guides.filter((g) => g.axis === key).map((g) => g.at),
        ...d.layers
          .filter((x) => !sel.includes(x.id) && x.visible)
          .flatMap((x) => [x[key], x[key] - x[width] / 2, x[key] + x[width] / 2])
      ]
      return snap(
        v[key] + delta,
        v[width],
        values,
        !magnet || e.altKey
          ? 0
          : 7 /
              (key === 'x'
                ? ref.current!.getBoundingClientRect().width
                : ref.current!.getBoundingClientRect().height)
      )
    }
    const x = axis('x', 'w', dx),
      y = axis('y', 'h', dy)
    marks({ x: x.target, y: y.target })
    show(
      d.layers
        .filter((z) => sel.includes(z.id) && !locked(z, d.layers))
        .map((z) => ({ ...z, x: z.x + x.value - v.x, y: z.y + y.value - v.y }))
    )
  }
  function done() {
    const g = drag.current,
      v = d.layers.find((x) => x.id === g?.id)
    if (g && v && tool && g.type === 'paint') {
      const points = g.path.map((p) => {
        const a = (-v.rotation * Math.PI) / 180,
          x = (p.x - v.x) * d.width,
          y = (p.y - v.y) * d.height
        return {
          x: clamp(v.anchor.x + (x * Math.cos(a) - y * Math.sin(a)) / (d.width * v.w * v.scale)),
          y: clamp(v.anchor.y + (x * Math.sin(a) + y * Math.cos(a)) / (d.height * v.h * v.scale))
        }
      })
      if (v.shape === 'Custom Path' && v.name === 'Pen' && tool === 'polygon') {
        s.modify({ points: points.filter((_, i) => i % Math.ceil(points.length / 512) === 0) }, '', v.id)
        s.draw(undefined)
      } else
        s.modify(
          {
            alpha: {
              ...v.alpha,
              steps: [
                ...v.alpha.steps,
                {
                  tool,
                  points,
                  size: s.size,
                  tolerance: s.tolerance,
                  remove: s.remove || ['erase', 'wand', 'key'].includes(tool)
                }
              ]
            }
          },
          '',
          v.id
        )
    }
    if (ghost.length)
      s.patch({
        layers: d.layers.map((v) => {
          const n = ghost.find((y) => y.id === v.id)
          return n ? { ...n, modified: true } : v
        })
      })
    drag.current = undefined
    stroke([])
    show([])
    marks({})
  }
  const fit = () => {
    s.scale(1)
    move({ x: 0, y: 0 })
  }
  return (
    <section className="th-middle">
      <div className="th-toolbar">
        <select
          data-testid="th-mode"
          value={mode}
          onChange={(e) => {
            if (e.target.value === 'Compare') s.compareAll()
            else s.view(e.target.value)
          }}
        >
          {[
            'Canvas',
            'Mobile',
            'Home',
            'Search',
            'Suggested',
            'Channel',
            'Shorts',
            'Reels',
            'TikTok',
            'Square',
            'Portrait crop',
            'Dark',
            'Light',
            'Original',
            'Mask',
            'Compare'
          ].map((k) => (
            <option key={k} value={k}>
              {word(l, k)}
            </option>
          ))}
        </select>
        {preview ? (
          <>
            <input
              type="number"
              min="64"
              max="1920"
              value={s.mobile}
              onChange={(e) => s.resize(+e.target.value)}
              list="th-width"
            />
            <datalist id="th-width">
              {[160, 240, 320, 480, 640].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </datalist>
            px
          </>
        ) : (
          <>
            <button aria-label={uiText55('aZoomOut')} onClick={() => s.scale(clamp(s.zoom - 0.2, 0.2, 5))}>
              −
            </button>
            <button onClick={fit}>{Math.round(s.zoom * 100)}%</button>
            <button aria-label={uiText55('aZoomIn')} onClick={() => s.scale(clamp(s.zoom + 0.2, 0.2, 5))}>
              +
            </button>
            <button aria-pressed={safe} onClick={() => guide(!safe)}>
              {l(...ui55.common.uiSafe)}
            </button>
            <button aria-pressed={grid} onClick={() => lines(!grid)}>
              {l(...ui55.common.uiGrid)}
            </button>
            <button aria-pressed={magnet} onClick={() => align(!magnet)}>
              {l(...ui55.common.uiSnap2)}
            </button>
          </>
        )}
      </div>
      <div
        className={'th-stage ' + mode}
        onWheel={(e) => {
          if (mode === 'Canvas') s.scale(clamp(s.zoom * (e.deltaY < 0 ? 1.1 : 0.91), 0.2, 5))
        }}
        onPointerDown={(e) => {
          if (e.button === 1 || e.target === e.currentTarget) {
            e.currentTarget.setPointerCapture(e.pointerId)
            if (!e.button) s.select([])
          }
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId) && e.buttons)
            move((p) => ({ x: p.x + e.movementX, y: p.y + e.movementY }))
        }}
      >
        {mode === 'Compare' ? (
          <div className="th-compare">
            {s.compare.map((r) => (
              <button key={r.id} onClick={() => s.activate(r.id)}>
                <img alt={uiText55('aPreview')} src={r.image} />
                {s.b.documents.find((d) => d.id === r.id)?.variant} · {r.quality.score}/100 ·{' '}
                {word(l, r.quality.status)}
              </button>
            ))}
          </div>
        ) : preview ? (
          <div className="th-feed" style={{ width: s.mobile }}>
            {s.preview && <img alt={uiText55('aPreview')} src={s.preview} />}
            <strong>{d.source.title}</strong>
            <p>{d.source.channel}</p>
          </div>
        ) : (
          <div
            ref={ref}
            data-testid="th-art"
            className="th-art"
            style={{
              aspectRatio: ratio,
              width: 'min(91cqw, ' + ratio * 89 + 'cqh)',
              transform: 'translate(' + pan.x + 'px,' + pan.y + 'px) scale(' + s.zoom + ')'
            }}
            onPointerMove={change}
            onPointerUp={done}
            onPointerCancel={() => {
              drag.current = undefined
              show([])
              marks({})
              stroke([])
            }}
          >
            {s.preview && <img alt={d.name} src={s.preview} draggable={false} />}
            {mode === 'Canvas' && (
              <>
                {safe && <div className={'th-safe ' + (ratio < 1 ? 'vertical' : '')} />}
                {grid && <div className="th-grid" />}
                {d.layers
                  .filter((v) => v.visible && (!v.parent || sel.includes(v.id)) && (!tool || v === a))
                  .map((v) => {
                    const x = ghost.find((z) => z.id === v.id) || v,
                      chosen = sel.includes(x.id)
                    return (
                      <div
                        key={x.id}
                        className={'th-hit ' + (chosen ? 'active ' : '') + (tool ? 'paint' : '')}
                        style={{
                          width: x.w * 100 + '%',
                          height: x.h * 100 + '%',
                          left: (x.x - x.w * x.anchor.x) * 100 + '%',
                          top: (x.y - x.h * x.anchor.y) * 100 + '%',
                          transformOrigin: x.anchor.x * 100 + '% ' + x.anchor.y * 100 + '%',
                          transform: 'rotate(' + x.rotation + 'deg) scale(' + x.scale + ')',
                          pointerEvents: locked(x, d.layers) ? 'none' : undefined,
                          zIndex: chosen ? 2 : 1
                        }}
                        onPointerDown={(e) => start(e, x.id)}
                      >
                        {chosen && !tool && (
                          <>
                            <i className="th-size" onPointerDown={(e) => start(e, x.id, 'size')} />
                            <i className="th-rotate" onPointerDown={(e) => start(e, x.id, 'rotate')} />
                          </>
                        )}
                      </div>
                    )
                  })}
                <svg viewBox={'0 0 ' + d.width + ' ' + d.height} className="th-lines">
                  {[...d.guides, ...Object.entries(guides).map(([axis, at]) => ({ axis, at }))]
                    .filter((g) => g.at !== undefined)
                    .map(({ axis, at }, i) =>
                      axis === 'x' ? (
                        <line key={i} x1={at! * d.width} x2={at! * d.width} y2={d.height} />
                      ) : (
                        <line key={i} y1={at! * d.height} y2={at! * d.height} x2={d.width} />
                      )
                    )}
                  {path.length > 1 && (
                    <polyline
                      points={path.map((p) => p.x * d.width + ',' + p.y * d.height).join(' ')}
                      fill="none"
                      stroke="#ffcc66"
                      strokeWidth={
                        tool === 'erase' || tool === 'restore' || tool === 'keep'
                          ? s.size * Math.min(d.width * a!.w, d.height * a!.h)
                          : 4
                      }
                    />
                  )}
                </svg>
              </>
            )}
          </div>
        )}
      </div>
      <div className="th-toolbar">
        <strong>
          {d.width} × {d.height}
        </strong>
        <span>{d.colorSpace}</span>
        <button onClick={() => s.go('Review')}>
          {s.quality && word(l, s.quality.status) + ' · ' + s.quality.score + '/100'}
        </button>
        <button data-testid="th-compare" onClick={() => s.compareAll()}>
          {l(...ui55.thumbnail.uiCompare)}
        </button>
        <button onClick={s.duplicate}>＋ {l(...ui55.common.uiCopy2)}</button>
      </div>
      <div className="th-strip">
        {s.b.documents.map((v, i) => (
          <div className={v === d ? 'selected' : ''} key={v.id}>
            <input
              type="checkbox"
              checked={s.b.selected.includes(v.id)}
              onChange={() =>
                s.change({
                  ...s.b,
                  selected: s.b.selected.includes(v.id)
                    ? s.b.selected.filter((id) => id !== v.id)
                    : [...s.b.selected, v.id]
                })
              }
            />
            <button data-testid="th-variant" onClick={() => s.activate(v.id)} title={v.name}>
              {v.variant} · {v.name || i + 1}
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}
