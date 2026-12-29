import { ui55 } from '../i18n/labels'
import { useEffect, useState, useRef, type PointerEvent } from 'react'
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { CanvasRenderer, type Picture, dimensions } from '../preview/render'
import { sampleAt } from '../../../shared/cinematic/vision'
import { clipTime } from '../../../shared/time/mapping'
import { evaluateCameraAtFrame } from '../../../shared/camera/optics'
import { projected } from '../../../shared/cinematic/safety'
import { clamp, region, centerOf } from '../../../shared/cinematic/schema'
import { grid } from '../../../shared/cinematic/depth'
import { open, seek } from './media'
import type { Session } from './session'
function usePicture(s: Session) {
  const { r, a, n } = s,
    [pic, set] = useState<{ src: Picture; id: string }>(),
    [frame, show] = useState(0),
    [failed, fail] = useState(false)
  useEffect(() => {
    const ctl = new AbortController()
    fail(false)
    set(undefined)
    if (!r.m || r.missing) {
      fail(true)
      return
    }
    open(r.m, ctl.signal)
      .then((src) => {
        if (!ctl.signal.aborted) set({ src, id: r.c.id })
      })
      .catch(() => {
        if (!ctl.signal.aborted) fail(true)
      })
    return () => ctl.abort()
  }, [r.sourceKey, r.missing, r.c.id])
  useEffect(() => {
    if (!pic || pic.id !== r.c.id) return
    const ctl = new AbortController()
    seek(pic.src, clipTime(r.c, a.fps, n), ctl.signal)
      .then(() => {
        if (!ctl.signal.aborted) show(n)
      })
      .catch(() => {
        if (!ctl.signal.aborted) fail(true)
      })
    return () => ctl.abort()
  }, [pic, r, n, a.fps])
  return { pic: pic?.id === r.c.id ? pic.src : undefined, frame, failed }
}
function Surface({
  pic,
  s,
  frame,
  source = false,
  original = false
}: {
  pic: Picture
  s: Session
  frame: number
  source?: boolean
  original?: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    renderer = useRef<CanvasRenderer | null>(null)
  const { r, cam, a, size, quality, view, dir } = s
  useEffect(() => {
    const draw = new CanvasRenderer(ref.current!)
    renderer.current = draw
    return () => draw.dispose()
  }, [])
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!
    if (view === 'Depth' && dir?.depth) {
      const arr = grid(dir.depth)
      ref.current!.width = 640
      ref.current!.height = 360
      arr.forEach((d, i) => {
        const y = Math.round(d * 255)
        ctx.fillStyle = 'rgb(' + y + ',' + y + ',' + y + ')'
        ctx.fillRect((i % 64) * 10, Math.floor(i / 64) * 10, 10, 10)
      })
      return
    }
    const f = source ? r.src : original ? a.format : size,
      [w, h] = dimensions(pic)
    if (!w || !h) return
    const scale = Math.max(1, Math.max(f.width, f.height) / [480, 960, 1600, 8192][quality])
    renderer.current!.paint(
      Math.round(f.width / scale),
      Math.round(f.height / scale),
      '#090b0d',
      pic,
      undefined,
      source
        ? undefined
        : [
            {
              pic,
              transform: r.c.transform,
              camera: original ? r.c.camera : (cam ?? r.c.camera),
              fps: a.fps,
              frame: r.c.startFrame + frame,
              n: frame,
              cameraFrame: frame
            }
          ],
      scale
    )
  }, [pic, frame, cam, a, size, source, original, quality, view, dir, r])
  return <canvas ref={ref} />
}
export function Monitor({ s }: { s: Session }) {
  const { r, l, cam, dir, size, a, view, viewAs, n, seek: go, subjects } = s,
    { pic, frame, failed } = usePicture(s)
  const [guide, guides] = useState(1),
    [boxes, bounds] = useState(true),
    [path, paths] = useState(true),
    [safe, safety] = useState(true)
  const [start, begin] = useState<{ x: number; y: number }>(),
    [cursor, move] = useState(start)
  const handle = useRef<{ i: number; field?: 'incoming' | 'outgoing' } | null>(null)
  const source = view === 'Subject',
    original = view === 'Original',
    split = view === 'Split',
    pair = view === 'Compare'
  const f = source ? r.src : original ? a.format : size
  const aspect = f.width / f.height,
    main = cam?.direction ? projected(r, cam, size, a.fps, frame) : undefined
  const current = cam && evaluateCameraAtFrame(cam, frame, a.fps)
  const points = cam?.poses ?? [],
    div = guide === 2 ? 0.382 : 1 / 3
  const ratio = (e: PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect()
    return { x: clamp((e.clientX - b.left) / b.width), y: clamp((e.clientY - b.top) / b.height) }
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    if (s.locked || (!source && !handle.current)) return
    e.currentTarget.setPointerCapture(e.pointerId)
    s.play(false)
    if (handle.current) {
      s.drag.current = s.plans
      return
    }
    begin(ratio(e))
    move(ratio(e))
  }
  function drag(e: PointerEvent<SVGSVGElement>) {
    const p = ratio(e),
      edit = handle.current
    if (edit && s.drag.current) {
      s.edit((c) => {
        const k = c.poses[edit.i]
        if (!k || k.locked) return
        const x = (p.x - 0.5) * f.width,
          y = (p.y - 0.5) * f.height
        if (edit.field) k[edit.field] = { x: x - k.x, y: y - k.y }
        else Object.assign(k, { x, y })
      })
    } else if (start) move(p)
  }
  function up(e: PointerEvent<SVGSVGElement>) {
    if (handle.current) {
      s.end()
      handle.current = null
    }
    if (start && source && (subjects.length < 12 || s.correct)) {
      const p = ratio(e),
        w = Math.max(0.06, Math.abs(p.x - start.x)),
        h = Math.max(0.08, Math.abs(p.y - start.y))
      const b = {
        x: clamp((p.x + start.x - w) / 2, 0, 1 - w),
        y: clamp((p.y + start.y - h) / 2, 0, 1 - h),
        w,
        h
      }
      if (s.correct) {
        const time = clipTime(r.c, a.fps, frame)
        s.change(
          {},
          subjects.map((x) =>
            x.id !== s.correct || x.locked
              ? x
              : {
                  ...x,
                  samples: [
                    ...x.samples.filter((t) => Math.abs(t.time - time) > 0.00001),
                    { time, ...centerOf(b), confidence: 1 }
                  ].sort((l, r) => l.time - r.time)
                }
          )
        )
        s.correctAt('')
      } else {
        const list = subjects.map((x) => (x.locked ? x : { ...x, selected: false }))
        s.change({}, [region(b), ...list])
      }
    }
    begin(undefined)
    move(undefined)
  }
  const overlays = source
    ? subjects.map((x) => {
        const at = sampleAt(x, clipTime(r.c, a.fps, frame))
        return { ...x.box, x: at.x - x.box.w / 2, y: at.y - x.box.h / 2, id: x.id }
      })
    : (main?.boxes ?? [])
  const stage = (
    <div className="cc-frame" style={{ aspectRatio: aspect, width: 'min(100%, ' + aspect * 100 + 'cqh)' }}>
      {pic && <Surface s={s} pic={pic} frame={frame} source={source} original={original} />}
      {split && pic && (
        <div className="cc-split">
          <Surface s={s} pic={pic} frame={frame} original />
        </div>
      )}
      {!original && view !== 'Depth' && (
        <svg
          data-testid="cc-screen"
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          onPointerDown={down}
          onPointerMove={drag}
          onPointerUp={up}
          onPointerCancel={() => {
            s.end()
            handle.current = null
            begin(undefined)
          }}
        >
          {guide > 0 &&
            [div, 1 - div].map((t) => (
              <path key={t} d={'M' + t * 1000 + ' 0v1000 M0 ' + t * 1000 + 'h1000'} className="cc-guide" />
            ))}
          {safe && (
            <>
              <rect x="50" y="50" width="900" height="900" className="cc-guide" />
              <rect x="100" y="100" width="800" height="800" className="cc-guide" strokeDasharray="5 5" />
              <path className="cc-guide" d="M485 500h30 M500 485v30" />
            </>
          )}
          {boxes &&
            overlays.map((b) => (
              <g key={b.id} className="cc-subject">
                <rect x={b.x * 1000} y={b.y * 1000} width={b.w * 1000} height={b.h * 1000} />
                <circle cx={centerOf(b).x * 1000} cy={centerOf(b).y * 1000} r={5} />
              </g>
            ))}
          {source && current?.focus && (
            <circle cx={current.focus.x * 1000} cy={current.focus.y * 1000} r={8} fill="#ffb85b" />
          )}
          {source && start && cursor && (
            <rect
              className="cc-subject"
              x={Math.min(start.x, cursor.x) * 1000}
              y={Math.min(start.y, cursor.y) * 1000}
              width={Math.abs(start.x - cursor.x) * 1000}
              height={Math.abs(start.y - cursor.y) * 1000}
            />
          )}
          {!source && path && cam && (
            <>
              <polyline
                className="cc-motion"
                points={Array.from({ length: 101 }, (_, i) => {
                  const p = evaluateCameraAtFrame(cam, (s.last * i) / 100, a.fps)
                  return 500 + (p.x / f.width) * 1000 + ',' + (500 + (p.y / f.height) * 1000)
                }).join(' ')}
              />
              {points.map((p, i) => {
                const x = 500 + (1000 * p.x) / f.width,
                  y = 500 + (1000 * p.y) / f.height
                return (
                  <g key={p.frame}>
                    {i === s.key &&
                      (['incoming', 'outgoing'] as const).map((field) => {
                        const q = p[field] ?? { x: (field === 'incoming' ? -1 : 1) * f.width * 0.08, y: 0 },
                          cx = x + (1000 * q.x) / f.width,
                          cy = y + (1000 * q.y) / f.height
                        return (
                          <g key={field}>
                            <line x1={x} y1={y} x2={cx} y2={cy} className="cc-motion" />
                            <circle
                              cx={cx}
                              cy={cy}
                              r="9"
                              fill="#96bdff"
                              onPointerDown={() => {
                                if (!p.locked && !s.locked) handle.current = { i, field }
                              }}
                            />
                          </g>
                        )
                      })}
                    <circle
                      cx={x}
                      cy={y}
                      r={i === s.key ? 13 : 10}
                      fill={p.locked ? '#e0a665' : i === s.key ? '#4285ff' : '#fff'}
                      onPointerDown={() => {
                        s.keyAt(i)
                        go(p.frame)
                        if (!p.locked && !s.locked) handle.current = { i }
                      }}
                    />
                  </g>
                )
              })}
            </>
          )}
        </svg>
      )}
    </div>
  )
  return (
    <section className="cc-monitor">
      <div className="cc-bar">
        {['Original', 'Camera', 'Compare', 'Split', 'Subject', 'Depth'].map((v, i) => (
          <button
            key={v}
            disabled={v === 'Depth' && !dir?.depth}
            aria-pressed={view === v}
            data-testid={'cc-' + v}
            onClick={() => viewAs(v)}
          >
            {l(v, ['원본', '연출', '비교', '분할', '영역 지정', '깊이맵'][i])}
          </button>
        ))}
        <select value={s.quality} onChange={(e) => s.qualityAt(+e.target.value)}>
          {['Draft', 'Balanced', 'High', 'Full'].map((v, i) => (
            <option key={v} value={i}>
              {l(v, ['초안', '균형', '고품질', '원본 크기'][i])}
            </option>
          ))}
        </select>
      </div>
      <div className="cc-stage">
        {failed ? (
          l(...ui55.cinematic.uiMediaUnavailable)
        ) : pair ? (
          <>
            <div>
              <div
                className="cc-frame"
                style={{
                  aspectRatio: a.format.width / a.format.height,
                  width: 'min(100%, ' + (100 * a.format.width) / a.format.height + 'cqh)'
                }}
              >
                {pic && <Surface s={s} pic={pic} frame={frame} original />}
              </div>
            </div>
            <div>{stage}</div>
          </>
        ) : (
          stage
        )}
      </div>
      <div className="cc-bar">
        <button onClick={() => guides((guide + 1) % 3)}>
          {l(['Grid off', 'Thirds', 'Golden'][guide], ['격자 끔', '삼분할', '황금비'][guide])}
        </button>
        <button aria-pressed={safe} onClick={() => safety(!safe)}>
          {l(...ui55.cinematic.uiSafeAreas)}
        </button>
        <button aria-pressed={boxes} onClick={() => bounds(!boxes)}>
          {l(...ui55.cinematic.uiBounds)}
        </button>
        <button aria-pressed={path} onClick={() => paths(!path)}>
          {l(...ui55.cinematic.uiPath)}
        </button>
        <span className="cc-fill" />
        <span>
          {source
            ? s.correct
              ? l(...ui55.cinematic.uiDrawCorrection)
              : l(...ui55.cinematic.uiDragARegion)
            : Math.round((current?.zoom ?? 1) * 100) + '%'}{' '}
          · {n + 1} / {s.last + 1} f
        </span>
      </div>
      <div className="cc-bar">
        <button aria-label={l('Go to start', '처음으로')} onClick={() => go(0)}>
          <SkipBack />
        </button>
        <button
          aria-label={s.playing ? l('Pause', '일시 정지') : l('Play', '재생')}
          data-testid="cc-play"
          onClick={() => s.play(!s.playing)}
        >
          {s.playing ? <Pause /> : <Play />}
        </button>
        <button aria-label={l('Go to end', '끝으로')} onClick={() => go(s.last)}>
          <SkipForward />
        </button>
        <input
          className="cc-fill"
          type="range"
          min={0}
          max={s.last}
          value={n}
          onChange={(e) => {
            s.play(false)
            go(+e.target.value)
          }}
        />
      </div>
    </section>
  )
}
