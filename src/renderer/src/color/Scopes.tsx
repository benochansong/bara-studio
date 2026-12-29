import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { sample, scopes, analyze, type Scope } from '../../../shared/color/analysis'
import { clamp, y709, yuv } from '../../../shared/color/space'
import { gainFromNeutral, matte } from '../../../shared/color/correction'
import { emptyHSL, type RGB } from '../../../shared/color/model'
import { sequenceSettings } from '../../../shared/project'
import { useLabel } from '../components/engine/state'
import { useColor, useTarget, get, set, edit, saveLib, attempt, type Target } from './state'
import { session } from './runtime'
import { pixels, reduced } from './batch'
import { Pick } from './Fields'
import css from './desk.module.css'
const ramp = [
  [58, 33, 120],
  [32, 96, 255],
  [26, 196, 166],
  [150, 150, 150],
  [235, 183, 108],
  [255, 228, 85],
  [255, 52, 64]
]
const refMode = (view: string) => view.startsWith('ref')
export function Overlay({ scale, x, y }: { scale: number; x: number; y: number }) {
  const { p, ref, g } = useTarget(),
    s = sequenceSettings(p),
    c = useRef<HTMLCanvasElement>(null)
  const { view, tool, split, filter, zebra, group, region } = useColor()
  const horizontal = view === 'horizontal',
    wipe = horizontal || view.endsWith('Split') || view === 'vertical'
  useEffect(() => {
    const node = c.current!,
      ctx = node.getContext('2d', { willReadFrequently: true })!
    let version = -1
    const img = new Image()
    if (ref && refMode(view)) {
      img.onload = () => {
        version = -1
      }
      img.src = ref.preview
    }
    function draw() {
      if (!session.after || !session.before || session.version === version) return
      version = session.version
      const left = refMode(view) ? (img.naturalWidth ? img : undefined) : session.before,
        right = session.after,
        w = right.width,
        h = right.height
      if (view === 'after' && filter === 'off' && region.w === 1 && region.h === 1) {
        if (node.width !== 1) node.width = 1
        return
      }
      node.width = w
      node.height = h
      if (!left) return
      if (view === 'after' && filter === 'off') ctx.clearRect(0, 0, w, h)
      else if (view === 'before' || view === 'reference') ctx.drawImage(left, 0, 0, w, h)
      else if (wipe) {
        ctx.drawImage(right, 0, 0)
        ctx.save()
        ctx.beginPath()
        ctx.rect(0, 0, horizontal ? w : w * split, horizontal ? h * split : h)
        ctx.clip()
        ctx.drawImage(left, 0, 0, w, h)
        ctx.restore()
        ctx.fillStyle = '#eee'
        ctx.fillRect(
          horizontal ? 0 : w * split,
          horizontal ? h * split : 0,
          horizontal ? w : Math.max(1, w / 640),
          horizontal ? Math.max(1, w / 640) : h
        )
      } else if (view === 'side' || view === 'refSide') {
        ctx.fillStyle = '#141517'
        ctx.fillRect(0, 0, w, h)
        ctx.drawImage(left, 0, h / 4, w / 2, h / 2)
        ctx.drawImage(right, w / 2, h / 4, w / 2, h / 2)
      } else if (view === 'difference' || view === 'refDiff') {
        ctx.drawImage(right, 0, 0)
        ctx.globalCompositeOperation = 'difference'
        ctx.drawImage(left, 0, 0, w, h)
        ctx.globalCompositeOperation = 'source-over'
      } else if (filter !== 'off') ctx.drawImage(filter === 'matte' ? session.before : right, 0, 0)
      if (filter !== 'off') {
        const f = pixels(node),
          a = f.data
        for (let k = 0, i = 0; k < a.length; k += 4, i++) {
          const r = a[k],
            b = a[k + 2],
            g1 = a[k + 1],
            t = y709(r, g1, b) / 255
          if (filter === 'matte') {
            const m = 255 * matte([r / 255, g1 / 255, b / 255], g, group)
            a[k] = a[k + 1] = a[k + 2] = m
          } else if (filter === 'false')
            a.set(
              ramp[t < 0.03 ? 0 : t < 0.2 ? 1 : t < 0.4 ? 2 : t < 0.6 ? 3 : t < 0.8 ? 4 : t < 0.95 ? 5 : 6],
              k
            )
          else if (filter === 'rgb') {
            a[k] = r >= 254 || r <= 1 ? 255 : 0
            a[k + 1] = g1 >= 254 || g1 <= 1 ? 255 : 0
            a[k + 2] = b >= 254 || b <= 1 ? 255 : 0
          } else if (filter === 'zebra' && t * 100 >= zebra && ((i % w) + Math.floor(i / w)) % 14 < 7)
            a.set([255, 230, 0], k)
          else if (filter === 'clip' && (t * 100 >= zebra || t < 0.01))
            a.set(t < 0.01 ? [22, 72, 255] : [255, 36, 55], k)
        }
        ctx.putImageData(f, 0, 0)
      }
      if (region.w < 1 || region.h < 1) {
        ctx.lineWidth = Math.max(1, w / 700)
        ctx.strokeStyle = '#53b1ff'
        ctx.strokeRect(region.x * w, region.y * h, region.w * w, region.h * h)
      }
    }
    draw()
    const t = setInterval(draw, 40)
    return () => clearInterval(t)
  }, [g, view, filter, zebra, horizontal, wipe, split, group, ref, region])
  const anchor = useRef([0, 0])
  function point(e: PointerEvent, down = false) {
    if (!down && !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const r = e.currentTarget.getBoundingClientRect(),
      u = clamp((e.clientX - r.left) / r.width),
      v = clamp((e.clientY - r.top) / r.height)
    if (tool === 'area') {
      if (down) anchor.current = [u, v]
      else {
        const [x, y] = anchor.current
        set({ region: { x: Math.min(x, u), y: Math.min(y, v), w: Math.abs(x - u), h: Math.abs(y - v) } })
      }
    } else if (tool === 'off' && wipe) set({ split: horizontal ? v : u })
    else if (down && session.before && session.after) {
      const { size, points } = get()
      const read = (canvas: HTMLCanvasElement) =>
        sample(
          pixels(canvas),
          Math.min(canvas.width - 1, Math.floor(u * canvas.width)),
          Math.min(canvas.height - 1, Math.floor(v * canvas.height)),
          size
        )
      const before = read(session.before),
        after = read(session.after)
      if (tool === 'white')
        attempt(() => {
          edit({ wb: gainFromNeutral(before.rgb) })
          set({ view: 'after' })
        })
      else if (tool === 'hsl') {
        edit({
          hsl: { ...g.hsl, custom: { ...(g.hsl.custom ?? emptyHSL('custom')), center: before.hsl[0] } }
        })
        set({ view: 'after', group: 'custom' })
      } else set({ points: [before, after, ...points].slice(0, 12) })
    }
  }
  return (
    <aside
      style={{
        position: 'absolute',
        width: s.width * scale,
        height: s.height * scale,
        transform: 'translate(' + x + 'px,' + y + 'px)',
        pointerEvents: tool === 'off' && !wipe ? 'none' : 'auto',
        zIndex: 8,
        cursor: tool === 'off' ? (horizontal ? 'ns-resize' : 'ew-resize') : 'crosshair'
      }}
      onPointerDown={(e) => {
        e.stopPropagation()
        e.currentTarget.setPointerCapture(e.pointerId)
        point(e, true)
      }}
      onPointerMove={(e) => point(e)}
      onPointerUp={() => {
        if (tool === 'area') set({ tool: 'off' })
      }}
    >
      <canvas
        data-color-overlay=""
        style={{ width: '100%', height: '100%', display: 'block', background: 'transparent' }}
        ref={c}
      />
    </aside>
  )
}
export function Bar({ v }: { v: Target }) {
  const uiText55 = useLocaleText()

  const { view, filter, size, points, tool, zebra, gpu, draft } = useColor(),
    l = useLabel(),
    [engine, update] = useState('CPU'),
    held = useRef('after')
  useEffect(() => {
    const t = setInterval(() => update(session.engine + (session.issue ? ' · ' + session.issue : '')), 300)
    return () => clearInterval(t)
  }, [])
  return (
    <div className={css.bar}>
      <div className={css.row}>
        <Pick
          name={l(...ui55.common.uiCompare)}
          value={view}
          values={[
            'after',
            'before',
            'vertical',
            'horizontal',
            'side',
            'difference',
            ...(v.ref ? ['reference', 'refSide', 'refSplit', 'refDiff'] : [])
          ]}
          labels={
            l('e', 'k') === 'e'
              ? [
                  'After',
                  'Before',
                  'Vertical split',
                  'Horizontal split',
                  'Side by side',
                  'Difference',
                  'Reference',
                  'Reference pair',
                  'Reference split',
                  'Reference difference'
                ]
              : [
                  '보정 후',
                  '원본',
                  '세로 분할',
                  '가로 분할',
                  '나란히',
                  '차이',
                  '기준 이미지',
                  '기준과 나란히',
                  '기준 분할',
                  '기준 차이'
                ]
          }
          on={(view) => set({ view, tool: 'off' })}
        />
        <button
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            held.current = view
            set({ view: 'before' })
          }}
          onLostPointerCapture={() => set({ view: held.current })}
        >
          {l(...ui55.color.uiHoldA)}
        </button>
        <Pick
          name={l(...ui55.color.uiExposureGuides)}
          values={['off', 'zebra', 'clip', 'false', 'rgb', 'matte']}
          labels={
            l('e', 'k') === 'e'
              ? ['Guides off', 'Zebra', 'Clipping', 'False color', 'RGB clip', 'HSL matte']
              : ['가이드 끔', '제브라', '클리핑', '의사 색상', 'RGB 클리핑', 'HSL 매트']
          }
          value={filter}
          on={(filter) => set({ filter })}
        />
        {['zebra', 'clip'].includes(filter) && (
          <input
            type="range"
            aria-label="%"
            min="40"
            max="100"
            value={zebra}
            title={zebra + '%'}
            onChange={(e) => set({ zebra: +e.target.value })}
          />
        )}
        <button
          aria-pressed={tool !== 'off'}
          onClick={() => set({ view: 'after', tool: tool === 'off' ? 'pick' : 'off' })}
        >
          {tool === 'white' ? 'WB' : tool === 'hsl' ? 'HSL' : l(...ui55.color.uiPicker)}
        </button>
        <Pick
          name={l(...ui55.color.uiSample)}
          value={String(size)}
          values={['1', '3', '5', '11']}
          on={(v) => set({ size: +v })}
        />
        <button
          aria-pressed={gpu}
          onClick={() => {
            session.gpu = !gpu
            set({ gpu: !gpu })
            session.refresh?.()
          }}
        >
          GPU
        </button>
        <button
          aria-pressed={draft}
          onClick={() => {
            session.draft = !draft
            set({ draft: !draft })
            session.refresh?.()
          }}
        >
          {l(...ui55.common.uiDraft)}
        </button>
        <small data-engine="">{engine}</small>
      </div>
      {filter === 'false' && (
        <div>
          sRGB{' '}
          {ramp.map((a, i) => (
            <b style={{ background: 'rgb(' + a.join(',') + ')', color: i < 3 ? 'white' : 'black' }} key={i}>
              　{[0, 3, 20, 40, 60, 80, 95][i]}%　
            </b>
          ))}
        </div>
      )}
      {tool === 'pick' && (
        <div className={css.readout}>
          <button onClick={() => set({ points: [] })}>{l(...ui55.common.uiClear)}</button>
          {points.map((x, i) => (
            <div key={i}>
              {i % 2 ? 'B' : 'A'}{' '}
              <button
                style={{ borderLeft: '12px solid ' + x.hex }}
                onClick={() => attempt(() => navigator.clipboard.writeText(x.hex))}
              >
                {x.hex}
              </button>
              <button
                aria-label={uiText55('aAdd')}
                onClick={() => saveLib({ samples: [x.hex, ...v.lib.samples].slice(0, 128) })}
              >
                +
              </button>
              sRGB {x.rgb.map(Math.round).join('/')} Y {x.luma.toFixed(3)} α {x.alpha.toFixed(2)} HSL{' '}
              {x.hsl.map((n) => +n.toFixed(2)).join('/')} HSV {x.hsv.map((n) => +n.toFixed(2)).join('/')}
            </div>
          ))}
          {v.lib.samples.map((x, i) => (
            <button
              key={i}
              title={x}
              style={{ background: x }}
              onClick={() => attempt(() => navigator.clipboard.writeText(x))}
            />
          ))}
        </div>
      )}
    </div>
  )
}
type Kind = Scope | 'hist'
const inks = ['#fc6767', '#63e5a2', '#64a1ff', '#eef4fd']
function Plot({
  kind,
  source,
  channel,
  grid,
  precision,
  intensity,
  zoom,
  units,
  rate,
  log,
  level
}: {
  kind: Kind
  source: string
  channel: string
  grid: boolean
  precision: number
  intensity: number
  zoom: number
  units: string
  rate: number
  log: boolean
  level: number
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    region = useColor((s) => s.region),
    [summary, write] = useState('')
  useEffect(() => {
    const c = ref.current!,
      ctx = c.getContext('2d')!,
      w = c.width
    let last = -1
    function draw() {
      const a = source === 'before' ? session.before : session.after
      if (!a || last === session.version) return
      last = session.version
      const f = pixels(reduced(a, precision)),
        vector = kind === 'vector'
      ctx.fillStyle = '#101113'
      ctx.fillRect(0, 0, w, 256)
      const line = (x: number, y: number, X: number, Y: number, color = '#ffffff28') => {
        ctx.strokeStyle = color
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(X, Y)
        ctx.stroke()
      }
      if (kind === 'hist') {
        const { hist, stats } = analyze(f, false, region)
        const list = channel === 'all' ? [0, 1, 2] : [+channel]
        const scale = (x: number) => (log ? Math.log(1 + x) : x)
        const top = Math.max(1, ...list.map((k) => scale(Math.max(...hist[k]))))
        ctx.globalCompositeOperation = 'lighter'
        for (const k of list) {
          ctx.fillStyle = inks[k] + 'a0'
          for (let x = 0; x < 256; x++)
            ctx.fillRect((x * w) / 256, 256, Math.ceil(w / 256), (-scale(hist[k][x]) * 250) / top)
        }
        ctx.globalCompositeOperation = 'source-over'
        write(
          'Y ' +
            (100 * stats.mean).toFixed(1) +
            '%　↓ ' +
            (stats.black * 100).toFixed(2) +
            '%　↑ ' +
            (100 * stats.white).toFixed(2) +
            '%'
        )
      } else {
        const a = scopes(f, kind, w, 1, zoom, region)
        const pic = ctx.getImageData(0, 0, w, 256),
          d = pic.data
        for (let j = 0; j < 3; j++) {
          const mono = kind === 'luma' || vector
          if (!mono && channel !== 'all' && +channel < 3 && j !== +channel) continue
          const ch = a.channels[j]
          for (let i = 0; i < ch.length; i++)
            if (ch[i]) {
              const value = 25 + Math.log(1 + ch[i]) * intensity
              for (let k = 0; k < 3; k++)
                d[i * 4 + k] += value * (mono ? [0.76, 1, 0.94][k] : k === j ? 1 : 0.15)
            }
        }
        ctx.putImageData(pic, 0, 0)
      }
      if (!grid) return
      ctx.font = '15px monospace'
      if (vector) {
        line(128, 0, 128, 256)
        line(0, 128, 256, 128)
        line(128, 128, 67, 24, '#ffc79699')
        for (const r of [32, 64, 96, 124]) {
          ctx.beginPath()
          ctx.arc(128, 128, r, 0, 2 * Math.PI)
          ctx.strokeStyle = '#fff3'
          ctx.stroke()
        }
        const colors: RGB[] = [
          [1, 0, 0],
          [1, 1, 0],
          [0, 1, 0],
          [0, 1, 1],
          [0, 0, 1],
          [1, 0, 1]
        ]
        colors.forEach((rgb, i) => {
          const [, u, v] = yuv(rgb),
            x = 128 + (u - 128) * 0.75,
            y = 128 - (v - 128) * 0.75
          ctx.fillStyle = 'rgb(' + rgb.map((k) => k * 255) + ')'
          ctx.fillText('RYGCBM'[i], x - 4, y + 4)
          ctx.strokeRect(x - 9, y - 10, 18, 18)
        })
      } else {
        for (let i = 0; i <= 4; i++) {
          const n = i / 4,
            y = (1 - n) * 255
          line(0, y, w, y)
          line(w * n, 0, w * n, 256)
          ctx.fillStyle = '#eee'
          ctx.fillText(
            String(Math.round(units === 'IRE' ? n * 100 : units === 'TV' ? 16 + 219 * n : n * 255)),
            2,
            clamp(y - 2, 14, 254)
          )
        }
        if (kind !== 'hist') line(0, (1 - level / 100) * 255, w, (1 - level / 100) * 255, '#faae6080')
      }
    }
    draw()
    const id = setInterval(draw, 1000 / rate)
    return () => clearInterval(id)
  }, [kind, source, region, grid, channel, precision, intensity, zoom, log, units, rate, level])
  return (
    <div className={css.plot}>
      <canvas
        data-plot={kind}
        ref={ref}
        width={kind === 'vector' ? 256 : 512}
        height={256}
        style={{ objectFit: kind === 'vector' ? 'contain' : 'fill' }}
      />
      <small>
        {source === 'before' ? 'A' : 'B'} ·{' '}
        {kind === 'hist' ? summary : kind === 'vector' ? 'Cb / Cr · ' + zoom + '×' : units}
      </small>
    </div>
  )
}
export function Scopes() {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    [kind, choose] = useState<Kind | 'all'>('all'),
    [channel, select] = useState('all'),
    [source, compare] = useState('after'),
    [units, scale] = useState('IRE'),
    [rate, hz] = useState(5),
    [log, toggle] = useState(true),
    [grid, show] = useState(true),
    [precision, res] = useState(480),
    [intensity, gain] = useState(46),
    [zoom, magnify] = useState(1),
    [level, reference] = useState(90)
  const group: Kind[] = kind === 'all' ? ['hist', 'luma', 'parade', 'vector'] : [kind]
  return (
    <div className={css.scopes}>
      <div className={css.row}>
        <Pick
          name={l(...ui55.color.uiScopes)}
          value={kind}
          values={['all', 'hist', 'luma', 'rgb', 'parade', 'yuv', 'vector'] as const}
          labels={
            l('e', 'k') === 'e'
              ? [
                  'All scopes',
                  'Histogram',
                  'Waveform',
                  'RGB waveform',
                  'RGB parade',
                  'YUV parade',
                  'Vectorscope'
                ]
              : [
                  '전체 스코프',
                  '히스토그램',
                  '파형',
                  'RGB 파형',
                  'RGB 퍼레이드',
                  'YUV 퍼레이드',
                  '벡터스코프'
                ]
          }
          on={choose}
        />
        <Pick
          name="A/B"
          values={['before', 'after', 'both']}
          labels={['A', 'B', 'A + B']}
          value={source}
          on={compare}
        />
        <Pick
          name={l(...ui55.common.uiChannels)}
          value={channel}
          values={['all', '0', '1', '2', '3']}
          labels={['RGB', 'R', 'G', 'B', 'Y']}
          on={select}
        />
        <Pick name={l(...ui55.color.uiScale)} value={units} values={['IRE', '0–255', 'TV']} on={scale} />
        <button aria-pressed={log} onClick={() => toggle(!log)}>
          Log
        </button>
        <button aria-label={uiText55('aGrid')} aria-pressed={grid} onClick={() => show(!grid)}>
          ▦
        </button>
        <Pick
          name="Hz"
          value={String(rate)}
          values={['1', '5', '12', '24']}
          labels={['1 Hz', '5 Hz', '12 Hz', '24 Hz']}
          on={(x) => hz(+x)}
        />
        <Pick
          name={l(...ui55.color.uiPrecision)}
          value={String(precision)}
          values={['240', '480', '960', '3840']}
          on={(x) => res(+x)}
        />
        <Pick
          name={l(...ui55.common.uiZoom)}
          value={String(zoom)}
          values={['1', '2', '4']}
          labels={['1×', '2×', '4×']}
          on={(x) => magnify(+x)}
        />
        <input
          type="range"
          title={l(...ui55.color.uiDensity)}
          value={intensity}
          min={5}
          max={125}
          onChange={(e) => gain(+e.target.value)}
        />
        <input
          type="range"
          title={l(...ui55.color.uiReferenceLevel)}
          value={level}
          min={0}
          max={100}
          onChange={(e) => reference(+e.target.value)}
        />
        <button onClick={() => set({ tool: 'area', view: 'after' })}>{l(...ui55.color.uiRegion)}</button>
        <button
          aria-label={uiText55('aReset')}
          onClick={() => set({ region: { x: 0, y: 0, w: 1, h: 1 }, tool: 'off' })}
        >
          ↺
        </button>
        <small>sRGB · Full</small>
      </div>
      <div className={css.plots}>
        {group.flatMap((k) =>
          (source === 'both' ? ['before', 'after'] : [source]).map((s) => (
            <Plot
              key={k + s}
              kind={k}
              source={s}
              {...{ channel, grid, precision, intensity, zoom, log, units, rate, level }}
            />
          ))
        )}
      </div>
    </div>
  )
}
