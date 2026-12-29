import { useState, useEffect, useRef, type RefObject } from 'react'
import type { Stage } from './stage'
import type { Edit, Link, V } from '../../../shared/scene3d/model'
import { switchAt } from '../../../shared/scene3d/motion'
import { useT } from '../i18n'
import { Inspector } from './Inspector'
import { Output } from './Output'
import { Shots } from './Shots'
export type Props = {
  stage: Stage
  edit: Edit
  link?: Link
  canvas: RefObject<HTMLCanvasElement | null>
  redraw: RefObject<() => void>
  update: (e: Edit, k?: string) => void
  tr: (en: string, ko: string) => string
  busy: boolean
  lock: (v: boolean) => void
  info: (s: string) => void
  err: (s: string) => void
  disabled: boolean
}
export type Tools = Props & {
  id: string
  select: (v: string) => void
  camera: string
  choose: (s: string) => void
  frame: number
  seek: (n: number) => void
  tool: string
}
export function Desk(p: Props) {
  const { stage, edit: e, canvas, redraw, busy, tr } = p,
    t = useT(),
    s = stage.b.scene,
    w = stage.w
  const [mode, view] = useState('program'),
    [angles, multi] = useState(4),
    [grid, show] = useState(true),
    [guides, path] = useState(false),
    [display, setMode] = useState('lit'),
    [quality, q] = useState(960)
  const [id, select] = useState(s.entities[0].id),
    [camera, choose] = useState(e.cameras[0].id),
    [tool, setTool] = useState('position'),
    [query, search] = useState('')
  const [frame, seek] = useState(0),
    [playing, play] = useState(false),
    [tab, set] = useState('object')
  const [left, fold] = useState(false),
    [right, hide] = useState(false),
    [safe, area] = useState(false)
  const [width, resize] = useState(232),
    [size, adjust] = useState(314)
  const cam = e.cameras.find((c) => c.id === camera) ?? e.cameras[0]
  const stats = useRef<HTMLSpanElement>(null)
  const controls: Tools = { ...p, id, select, camera: cam.id, choose, frame, seek, tool }
  const rate = s.frameRateNumerator / s.frameRateDenominator
  const cameras = e.cameras.slice(0, angles)
  const cut = switchAt(e.shots, frame).current
  const draw = () => {
    const out = canvas.current
    if (!out || busy) return
    const start = performance.now(),
      h = Math.round((quality * s.resolution.height) / s.resolution.width)
    try {
      stage.draw(
        out,
        e,
        frame,
        quality,
        h,
        mode === 'free' ? { mode: display, grid, selected: id, path: guides, camera: cam, safe } : undefined,
        mode === 'camera' ? cam : undefined
      )
      if (stats.current) stats.current.innerText = (performance.now() - start).toFixed(1) + ' ms'
    } catch {
      p.err('gpu')
    }
  }
  redraw.current = draw
  useEffect(() => {
    draw()
  })
  useEffect(() => {
    if (!playing || busy) return
    const start = performance.now(),
      origin = frame
    let req = 0
    const run = () => {
      seek((origin + Math.floor(((performance.now() - start) * rate) / 1000)) % s.endFrame)
      req = requestAnimationFrame(run)
    }
    run()
    return () => cancelAnimationFrame(req)
  }, [playing, busy])
  const focus = () => {
    view('free')
    stage.view(undefined, id)
  }
  const switchCamera = (index: number) => {
    const c = cameras[index]
    if (!c) return
    choose(c.id)
    p.update({
      ...e,
      shots: [
        ...e.shots.filter((a) => a.start !== frame),
        {
          id: crypto.randomUUID(),
          start: frame,
          cameraId: c.id,
          transition: 0,
          name: c.name,
          notes: '',
          narration: '',
          subtitle: ''
        }
      ].sort((a, b) => a.start - b.start)
    })
  }
  useEffect(() => {
    const el = canvas.current!
    const keys = (ev: KeyboardEvent) => {
      if (ev.ctrlKey || ev.altKey || ev.isComposing || busy) return
      const k = ev.key.toLowerCase()
      if (k === 'f') focus()
      if (k === 'g') {
        view('free')
        show(!grid)
      }
      if (['w', 'e', 'r'].includes(k)) {
        setTool(k === 'w' ? 'position' : k === 'r' ? 'scale' : 'rotationDeg')
        set('object')
        view('free')
      }
      if (mode === 'multi' && /^[1-9]$/.test(k)) switchCamera(+k - 1)
    }
    const pick = (ev: MouseEvent) => {
      el.focus()
      if (mode !== 'free' || busy) return
      const v = stage.pick((ev.offsetX / el.clientWidth) * 2 - 1, 1 - (ev.offsetY / el.clientHeight) * 2)
      if (v) select(v)
    }
    el.addEventListener('keydown', keys)
    el.addEventListener('dblclick', pick)
    return () => {
      el.removeEventListener('keydown', keys)
      el.removeEventListener('dblclick', pick)
    }
  })
  const entities = s.entities.filter((o) =>
    (o.name + ' ' + o.type).toLowerCase().includes(query.toLowerCase())
  )
  const [at, page] = useState(0)
  const byId = new Map(s.entities.map((o) => [o.id, o]))
  const depth = (v: string) => {
    let i = 0
    for (let x = byId.get(v)?.parentId; x; x = byId.get(x)?.parentId) i++
    return i
  }
  const position = { left: left ? 0 : width, right: right ? 0 : size }
  useEffect(() => {
    const c = canvas.current!
    c.style.setProperty('--sc-left', position.left + 'px')
    c.style.setProperty('--sc-right', position.right + 'px')
    c.style.setProperty('--sc-ratio', String(s.resolution.width / s.resolution.height))
    c.style.visibility = mode === 'multi' ? 'hidden' : 'visible'
  }, [position.left, position.right, mode])
  return (
    <>
      {!left && (
        <aside style={{ width }} className="scLeft">
          <h3>
            {t('scHierarchy')} · {s.entities.length}
          </h3>
          <input
            placeholder={tr('Filter by name or type', '이름 또는 유형 검색')}
            value={query}
            onChange={(v) => {
              search(v.target.value)
              page(0)
            }}
          />
          <div className="scNodes">
            {entities.slice(at, at + 100).map((o) => (
              <button
                style={{ paddingLeft: 10 + depth(o.id) * 12 }}
                aria-pressed={id === o.id}
                key={o.id}
                onClick={() => select(o.id)}
                onDoubleClick={() => {
                  select(o.id)
                  view('free')
                  stage.view(undefined, o.id)
                }}
              >
                {o.parentId ? '└ ' : ''}
                {o.name}
              </button>
            ))}
          </div>
          {entities.length > 100 && (
            <div>
              <button disabled={!at} onClick={() => page(at - 100)}>
                ‹
              </button>
              {at + 1}
              <button disabled={at + 100 >= entities.length} onClick={() => page(at + 100)}>
                ›
              </button>
            </div>
          )}
          <h3>
            {t('scCameras')} · {e.cameras.length}
          </h3>
          <div className="scNodes">
            {e.cameras.map((c) => (
              <button
                key={c.id}
                aria-pressed={c.id === cam.id}
                onClick={() => {
                  choose(c.id)
                  view('camera')
                  set('camera')
                }}
              >
                {c.name}
              </button>
            ))}
          </div>
          <small>
            {tr('Meshes / triangles', '메시 / 삼각형')} · {w.meshes} / {w.polygons}
            <br />
            {tr('Materials / maps', '재질 / 텍스처')} · {w.materials} / {w.textures}
            <br />
            {t('scTime')} · {s.animations.length + w.motions.length} · {t('scCache')}{' '}
            {s.simulationCaches.length}
            <br />
            {(stage.b.bytes / 1048576).toFixed(2)} MiB · {s.lights.length} {tr('lights', '조명')}
          </small>
          <input type="range" min={170} max={350} value={width} onChange={(v) => resize(+v.target.value)} />
        </aside>
      )}
      <section style={position} className="scTop">
        <button onClick={() => fold(!left)}>◧</button>
        {(['free', 'program', 'camera', 'multi'] as const).map((k, i) => (
          <button key={k} aria-pressed={mode === k} onClick={() => view(k)}>
            {[t('scFree'), t('scProgram'), t('scCameras'), t('scMulti')][i]}
          </button>
        ))}
        <select value={quality} onChange={(v) => q(+v.target.value)}>
          {[360, 540, 720, 960, 1280, 1920].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <button onClick={() => hide(!right)}>◨</button>
        {mode === 'free' && (
          <>
            <select
              onChange={(v) =>
                stage.view(
                  (
                    [
                      [0.8, 0.66, 1],
                      [0, 0, 1],
                      [0, 0, -1],
                      [-1, 0, 0],
                      [1, 0, 0],
                      [0, 1, 0],
                      [0, -1, 0]
                    ] as V[]
                  )[+v.target.value],
                  undefined,
                  +v.target.value > 0
                )
              }
            >
              {tr('Reset,Front,Back,Left,Right,Top,Bottom', '초기화,앞,뒤,왼쪽,오른쪽,위,아래')
                .split(',')
                .map((v, i) => (
                  <option key={v} value={i}>
                    {v}
                  </option>
                ))}
            </select>
            <select value={display} onChange={(v) => setMode(v.target.value)}>
              {['lit', 'solid', 'wire', 'normal'].map((v, i) => (
                <option key={v} value={v}>
                  {tr('Lit,Solid,Wireframe,Normals', '조명,단색,와이어,법선').split(',')[i]}
                </option>
              ))}
            </select>
            <button onClick={focus}>F</button>
            <button aria-pressed={grid} onClick={() => show(!grid)}>
              {t('scGrid')}
            </button>
            <button aria-pressed={guides} onClick={() => path(!guides)}>
              {t('scPath')}
            </button>
            <button aria-pressed={safe} onClick={() => area(!safe)}>
              {tr('Safe', '안전 영역')}
            </button>
          </>
        )}
        {mode === 'multi' && (
          <select value={angles} onChange={(v) => multi(+v.target.value)}>
            {[1, 2, 4, 6, 9].map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        )}
      </section>
      {mode === 'multi' && (
        <div
          tabIndex={0}
          onKeyDown={(v) => {
            if (!v.nativeEvent.isComposing && /^[1-9]$/.test(v.key)) switchCamera(+v.key - 1)
          }}
          className="scMulti"
          style={{
            ...position,
            gridTemplateColumns: 'repeat(' + Math.ceil(Math.sqrt(cameras.length)) + ',1fr)'
          }}
        >
          {cameras.map((c, i) => (
            <button disabled={busy} onClick={() => switchCamera(i)} key={c.id}>
              <canvas
                ref={(v) => {
                  if (v && !busy) stage.draw(v, e, frame, 384, 216, undefined, c)
                }}
              />
              {i + 1} · {c.name}
            </button>
          ))}
        </div>
      )}
      {!right && (
        <aside style={{ width: size }} className="scRight">
          <div className="scTabs">
            {['object', 'camera', 'time', 'output'].map((k, i) => (
              <button data-testid={'scene-tab-' + k} key={k} aria-pressed={tab === k} onClick={() => set(k)}>
                {[t('scDetails'), t('scPath'), t('scTime'), t('scOutput')][i]}
              </button>
            ))}
          </div>
          <fieldset disabled={p.disabled} hidden={tab === 'output'}>
            <Inspector {...controls} tab={tab} />
          </fieldset>
          <div hidden={tab !== 'output'}>
            <Output {...controls} />
          </div>
          <input type="range" min={260} max={450} value={size} onChange={(v) => adjust(+v.target.value)} />
        </aside>
      )}
      <fieldset disabled={p.disabled} style={position} className="scBottom">
        <div className="scPlay">
          <button onClick={() => play(!playing)}>{playing ? t('scPause') : t('scPlay')}</button>
          <input
            type="number"
            min={0}
            max={s.endFrame - 1}
            value={frame}
            onChange={(v) => seek(Math.min(s.endFrame - 1, Math.max(0, Math.floor(+v.target.value))))}
          />{' '}
          / {s.endFrame}
          <input
            type="range"
            min={0}
            max={s.endFrame - 1}
            value={frame}
            onChange={(v) => seek(+v.target.value)}
          />
          <span ref={stats} />
        </div>
        <Shots {...controls} current={cut} />
      </fieldset>
    </>
  )
}
