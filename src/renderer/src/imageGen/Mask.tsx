import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useEffect, useRef, useState } from 'react'
import { assetUrl } from '../../../shared/media'
import { type MediaAsset } from '../../../shared/project'
import { blank, brushes, type Stroke, type Mask } from '../../../shared/imageGen/model'
import { useLabel } from '../components/engine/state'
import { set, ui, settings } from './state'
import { Num, Pick } from './ui'
export function MaskEditor({ file }: { file: MediaAsset }) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    u = ui(),
    w = file.metadata.width ?? 0,
    h = file.metadata.height ?? 0
  const [kind, tool] = useState<Stroke['kind']>('Brush'),
    [size, radius] = useState(25),
    [zoom, scale] = useState(1),
    [undo, past] = useState<Mask[]>([]),
    [redo, future] = useState<Mask[]>([])
  const canvas = useRef<HTMLCanvasElement>(null),
    stroke = useRef<Stroke | null>(null),
    mask = u.mask ?? blank(w, h)
  function change(m: Mask) {
    past([...undo.slice(-49), mask])
    future([])
    set({ mask: m })
  }
  function back(forward: boolean) {
    const a = forward ? redo : undo
    if (!a.length) return
    if (forward) {
      future(a.slice(0, -1))
      past([...undo, mask])
    } else {
      past(a.slice(0, -1))
      future([...redo, mask])
    }
    set({ mask: a.at(-1) })
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        !e.ctrlKey ||
        e.code !== 'KeyZ' ||
        e.isComposing ||
        e.keyCode === 229 ||
        (e.target instanceof Element && e.target.closest('input,textarea,select'))
      )
        return
      e.preventDefault()
      e.stopImmediatePropagation()
      back(e.shiftKey)
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  })
  function draw(path?: Stroke) {
    const c = canvas.current?.getContext('2d')
    if (!c) return
    c.clearRect(0, 0, w, h)
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.fillStyle = c.strokeStyle = '#ff5a5a'
    for (const s of path ? [...mask.paths, path] : mask.paths) {
      const [x, y] = s.points[0],
        [a, b] = s.points.at(-1)!
      c.globalCompositeOperation = s.kind === 'Eraser' ? 'destination-out' : 'source-over'
      c.beginPath()
      if (s.kind === 'Rectangle') c.fillRect(x, y, a - x, b - y)
      else if (s.points.length === 1) {
        c.arc(x, y, s.radius, 0, Math.PI * 2)
        c.fill()
      } else {
        c.moveTo(x, y)
        for (const [x, y] of s.points.slice(1)) c.lineTo(x, y)
        if (s.kind === 'Polygon') {
          c.closePath()
          c.fill()
        } else {
          c.lineWidth = 2 * s.radius
          c.stroke()
        }
      }
    }
    if (mask.invert) {
      c.globalCompositeOperation = 'xor'
      c.fillRect(0, 0, w, h)
    }
    c.globalCompositeOperation = 'source-over'
  }
  useEffect(() => draw())
  function point(e: React.PointerEvent<HTMLCanvasElement>): [number, number] {
    const b = e.currentTarget.getBoundingClientRect()
    return [
      Math.round(Math.max(0, Math.min(w, (w * (e.clientX - b.x)) / b.width))),
      Math.round(Math.max(0, Math.min(h, (h * (e.clientY - b.y)) / b.height)))
    ]
  }
  if (!w || !h || w * h > 16777216 || w > 8192 || h > 8192)
    return <p>{l(...ui55.imageGen.uiCheckOriginalDimensions)}</p>
  const out = u.p.tool === 'Outpaint'
  return (
    <>
      <div className="vp-bar">
        {!out && (
          <>
            <Pick items={brushes} value={kind} on={tool} />
            <Num title={l(...ui55.imageGen.uiRadius)} n={size} on={radius} min={1} max={512} />
            <button onClick={() => change({ ...mask, invert: !mask.invert })}>
              {l(...ui55.common.uiInvert)}
            </button>
            <button aria-label={uiText55('undo')} disabled={!undo.length} onClick={() => back(false)}>
              ↶
            </button>
            <button aria-label={uiText55('redo')} disabled={!redo.length} onClick={() => back(true)}>
              ↷
            </button>
            <button
              onClick={() => {
                settings({ width: w, height: h })
                change(blank(w, h))
              }}
            >
              {l(...ui55.common.uiReset)}
            </button>
          </>
        )}
        <Num
          title={l(...ui55.common.uiFeather)}
          n={mask.feather}
          on={(feather) => change({ ...mask, feather })}
          max={96}
        />
        <Num
          title={l(...ui55.imageGen.uiGrowShrink)}
          n={mask.expand}
          on={(expand) => change({ ...mask, expand })}
          min={-64}
          max={64}
        />
        <label>
          <input
            type="checkbox"
            checked={mask.protect}
            onChange={() => change({ ...mask, protect: !mask.protect })}
          />
          {l(...ui55.imageGen.uiProtectOutside)}
        </label>
      </div>
      {out ? (
        <>
          <p>{l(...ui55.imageGen.uiShadedAreaWillBeExtendedPosition)}</p>
          <div className="ig-out" style={{ aspectRatio: u.p.width + '/' + u.p.height }}>
            <img
              alt={uiText55('aPreview')}
              src={assetUrl(file.id, null)}
              style={{
                position: 'absolute',
                width: (100 * w) / u.p.width + '%',
                left: 100 * u.p.x * (1 - w / u.p.width) + '%',
                top: 100 * u.p.y * (1 - h / u.p.height) + '%'
              }}
            />
          </div>
        </>
      ) : (
        <>
          <label>
            {l(...ui55.common.uiZoom)}{' '}
            <input
              type="range"
              min=".5"
              max="4"
              step=".1"
              value={zoom}
              onChange={(e) => scale(+e.target.value)}
            />
          </label>
          <div className="ig-mask">
            <div style={{ position: 'relative', width: zoom * 100 + '%' }}>
              <img
                alt={uiText55('aPreview')}
                style={{ width: '100%', display: 'block' }}
                src={assetUrl(file.id, null)}
              />
              <canvas
                ref={canvas}
                width={w}
                height={h}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  stroke.current = { kind, radius: size, points: [point(e)] }
                  draw(stroke.current)
                }}
                onPointerMove={(e) => {
                  const s = stroke.current
                  if (s && s.points.length < 5000) {
                    s.points.push(point(e))
                    draw(s)
                  }
                }}
                onPointerUp={() => {
                  const s = stroke.current
                  if (s) change({ ...mask, paths: [...mask.paths, s] })
                  stroke.current = null
                }}
                onPointerCancel={() => {
                  stroke.current = null
                  draw()
                }}
              />
            </div>
          </div>
        </>
      )}
    </>
  )
}
