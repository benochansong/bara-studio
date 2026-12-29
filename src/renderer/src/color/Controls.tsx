import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { knots } from '../../../shared/color/mask'
import { RegionEditor } from './RegionEditor'
import { clipTime, range as sourceBounds } from '../../../shared/time/mapping'
import { rate } from '../../../shared/transitions/timing'
import { useState, useRef, useEffect, type PointerEvent } from 'react'
import * as m from '../../../shared/color/model'
import { table, withKey } from '../../../shared/color/curves'
import { describe, unsupported, clamp, wrap } from '../../../shared/color/space'
import { gainFromNeutral } from '../../../shared/color/correction'
import { analyze } from '../../../shared/color/analysis'
import { modes } from '../../../shared/animation/model'
import { beginGesture } from '../stores/editor'
import { program } from '../preview/transport'
import { useLabel } from '../components/engine/state'
import {
  edit,
  replace,
  apply,
  set,
  get,
  now,
  useColor,
  attempt,
  alertColor,
  addLayer,
  layers,
  commit,
  type Target
} from './state'
import { Pick, Val, numeric, title, Slider } from './Fields'
import { session } from './runtime'
import css from './desk.module.css'
const base = m.freshGrade('none')
const bi = [-100, 100],
  range = [0.1, 4]
const basic = {
  exposure: [-5, 5],
  saturation: [0, 200],
  gamma: [0.1, 3],
  pivot: [0.01, 0.99],
  softClip: [0, 100],
  brightness: bi,
  contrast: bi,
  highlights: bi,
  shadows: bi,
  whites: bi,
  blacks: bi
}
function Input({ v }: { v: Target }) {
  const { asset, g } = v,
    l = useLabel(),
    a = asset?.metadata.colorInfo ?? describe({}, v.c?.type === 'video')
  const request = () =>
    attempt(async () => {
      if (!asset) return
      const r = await window.studio?.colorFile({ op: 'info', id: asset.id })
      if (!r?.info) throw Error('file')
      const { p } = now()
      if (p.id === v.p.id)
        commit({
          ...p,
          mediaAssets: p.mediaAssets.map((x) =>
            x.id === asset.id ? { ...x, metadata: { ...x.metadata, colorInfo: r.info } } : x
          )
        })
    })
  return (
    <details>
      <summary>
        {l(...ui55.common.uiInput)} · {a.transfer} {a.assumed ? '*' : ''} → sRGB → 709
      </summary>
      <p>
        {a.primaries} / {a.matrix} / {a.range} / {a.format} · {a.depth} bit · ICC {a.icc}{' '}
        {a.assumed && l(...ui55.color.uiAssumedDefaults)}
      </p>
      {v.c?.type === 'video' && <button onClick={request}>FFprobe</button>}
      <Pick
        name={l(...ui55.common.uiInput)}
        value={g.inputColorSpace}
        labels={[l(...ui55.common.uiAuto), 'sRGB', 'Rec.709', 'Log', 'HDR']}
        values={m.inputs}
        on={(inputColorSpace) => edit({ inputColorSpace })}
      />
      <Pick
        name={l(...ui55.color.uiDecodedRGB)}
        values={m.ranges}
        value={g.range}
        labels={[l(...ui55.common.uiAuto), l(...ui55.color.uiFull), l(...ui55.color.uiLimited)]}
        on={(range) => edit({ range })}
      />
      {(unsupported(a) || ['hdr', 'log'].includes(g.inputColorSpace)) && (
        <p role="alert">{l(...ui55.color.uiUnsupportedInput)}</p>
      )}
    </details>
  )
}
function WB({ g }: { g: m.Grade }) {
  const uiText55 = useLocaleText()

  const l = useLabel()
  const list = ['Auto', 'Daylight', 'Cloudy', 'Shade', 'Tungsten', 'Fluorescent', 'Studio', 'Custom']
  return (
    <>
      <div className={css.row}>
        <Pick
          name="WB"
          values={list}
          labels={
            l('a', 'b') === 'a'
              ? list
              : ['자동', '주광', '흐림', '그늘', '백열등', '형광등', '스튜디오', '사용자']
          }
          value={g.wb.preset}
          on={(preset) =>
            attempt(() => {
              const c = session.before
              if (!c) throw Error('empty')
              const [temperature, tint] = [
                [0, 0],
                [5, 0],
                [14, 1],
                [24, 2],
                [-28, -2],
                [-6, 12],
                [2, -2],
                [0, 0]
              ][list.indexOf(preset)]
              edit({
                wb: {
                  ...(preset === 'Auto'
                    ? gainFromNeutral(
                        analyze(c.getContext('2d')!.getImageData(0, 0, c.width, c.height), true, undefined, 4)
                          .stats.neutral
                      )
                    : preset === 'Custom'
                      ? g.wb
                      : { ...base.wb, temperature, tint }),
                  preset
                }
              })
            })
          }
        />
        <button onClick={() => set({ tool: 'white', view: 'before' })}>
          {l(...ui55.color.uiPickNeutral)}
        </button>
        <button aria-label={uiText55('aReset')} onClick={() => reset('wb')}>
          ↺
        </button>
      </div>
      {numeric('wb', g.wb, base.wb, (wb, k) => edit({ wb: { ...wb, preset: 'Custom' } }, k), {
        red: range,
        green: range,
        blue: range,
        temperature: bi,
        tint: bi
      })}
    </>
  )
}
function Wheels({ g }: { g: m.Grade }) {
  const l = useLabel(),
    [key, choose] = useState<(typeof m.wheels)[number]>('lift')
  const a = g.wheels[key] ?? m.emptyWheel(),
    path = 'wheels.' + key
  const action = (v: m.Wheel, k: string) => edit({ wheels: { ...now().raw.wheels, [key]: v } }, k)
  const move = (e: PointerEvent) => {
    if (!e.buttons) return
    const r = e.currentTarget.getBoundingClientRect(),
      x = (e.clientX - r.left) / r.width - 0.5,
      y = (e.clientY - r.top) / r.height - 0.5
    const hue = wrap((Math.atan2(y, x) * 180) / Math.PI),
      strength = Math.min(100, 200 * Math.hypot(x, y))
    const { raw, n } = now()
    let v = { ...raw, wheels: { ...raw.wheels, [key]: { ...a, hue, strength } } }
    for (const k of ['hue', 'strength'] as const)
      if (raw.animationChannels.some((x) => x.path === path + '.' + k))
        v = withKey(v, path + '.' + k, n, k === 'hue' ? hue : strength, get().mode, {
          x1: 0.32,
          y1: 0.03,
          x2: 0.68,
          y2: 0.97
        })
    edit(v, path)
  }
  return (
    <>
      <div className={css.row}>
        {m.wheels.map((k) => (
          <button key={k} aria-pressed={k === key} onClick={() => choose(k)}>
            {title(k, l)}
          </button>
        ))}
      </div>
      <div
        className={css.wheel}
        onPointerDown={(e) => {
          beginGesture(e.currentTarget, e.pointerId)
          e.currentTarget.setPointerCapture(e.pointerId)
          move(e)
        }}
        onPointerMove={move}
        onDoubleClick={() => reset(path)}
      >
        <i style={{ transform: 'rotate(' + a.hue + 'deg) translateX(' + a.strength * 0.91 + 'px)' }} />
      </div>
      {numeric(path, a, m.emptyWheel(), action, { hue: [0, 360], strength: [0, 100], luma: bi })}
      <button onClick={() => reset(path)}>{l(...ui55.color.uiResetWheel)}</button>
    </>
  )
}
function Graph({ g }: { g: m.Grade }) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    [k, choose] = useState<(typeof m.curves)[number]>('master'),
    copy = useRef<m.Curve | undefined>(undefined),
    drag = useRef(-1),
    [index, select] = useState(0)
  const c = g.curves[k] ?? m.emptyCurve(k),
    h = k.startsWith('hue'),
    a = c.points,
    n = a.length - 1,
    i = Math.min(n, index),
    t = table(c, h)
  function update(next: m.Curve) {
    if (h)
      next = {
        ...next,
        points: next.points.map((p, j) => (j === next.points.length - 1 ? { ...p, y: next.points[0].y } : p))
      }
    edit({ curves: { ...now().raw.curves, [k]: next } }, 'curves.' + k)
  }
  const coords = (e: PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp(1 - (e.clientY - r.top) / r.height) }
  }
  function move(j: number, p: m.Point) {
    const b = now().raw.curves[k]?.points ?? a
    if (j < 0 || j >= b.length) return
    const x = !j || j === b.length - 1 ? b[j].x : clamp(p.x, b[j - 1].x + 0.00001, b[j + 1].x - 0.00001)
    update({
      ...c,
      points: b.map((v, z) =>
        j === z ? { x, y: p.y } : h && j === b.length - 1 && !z ? { ...v, y: p.y } : v
      )
    })
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    beginGesture(e.currentTarget, e.pointerId)
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = coords(e)
    let j = a.findIndex((v) => Math.hypot(p.x - v.x, p.y - v.y) < 0.04)
    if (j < 0) j = a.findIndex((v) => Math.abs(p.x - v.x) < 0.002)
    if (j < 0 && a.length < 128) {
      j = a.findIndex((v) => v.x > p.x)
      const b = a.slice()
      b.splice(j, 0, p)
      update({ ...c, points: b })
    }
    if (j >= 0) select((drag.current = j))
  }
  return (
    <>
      <div className={css.row}>
        <Pick
          name={l(...ui55.color.uiCurve)}
          values={m.curves}
          value={k}
          labels={m.curves.map((x) => title(x, l))}
          on={(v) => {
            choose(v)
            select(0)
          }}
        />
        <button aria-pressed={c.smooth} onClick={() => update({ ...c, smooth: !c.smooth })}>
          {c.smooth ? l(...ui55.common.uiSmooth) : l(...ui55.color.uiLinear)}
        </button>
      </div>
      <svg
        className={css.graph}
        viewBox="0 0 256 256"
        onPointerDown={down}
        onPointerMove={(e) => {
          if (e.buttons) move(drag.current, coords(e))
        }}
        onPointerUp={() => (drag.current = -1)}
        onLostPointerCapture={() => (drag.current = -1)}
      >
        <path stroke="#fff4" d={m.curves.indexOf(k) < 5 ? 'M0 256L256 0' : 'M0 128H256'} />
        <polyline
          stroke={
            ({ red: '#ff7878', green: '#46ce8e', blue: '#56aaff' } as Record<string, string>)[k] ?? '#eee'
          }
          strokeWidth="2"
          fill="none"
          points={Array.from({ length: 257 }, (_, i) => i + ',' + (256 - 256 * t[i * 16])).join(' ')}
        />
        {a.map((p, j) => (
          <circle
            key={j}
            cx={p.x * 256}
            cy={256 - 256 * p.y}
            r="5"
            stroke="white"
            fill={j === i ? '#4285ff' : '#1c1d21'}
          />
        ))}
      </svg>
      {h && (
        <div
          style={{ height: 5, background: 'linear-gradient(to right,red,yellow,lime,cyan,blue,magenta,red)' }}
        />
      )}
      <div className={css.row}>
        {(['x', 'y'] as const).map((axis) => (
          <Val
            key={axis}
            name={axis}
            min={0}
            max={1}
            value={a[i][axis]}
            on={(v) => move(i, { ...a[i], [axis]: v })}
          />
        ))}
        <button
          disabled={!i || i === n}
          onClick={() => {
            update({ ...c, points: a.filter((_, j) => i !== j) })
            select(0)
          }}
        >
          {l(...ui55.color.uiDeletePoint)}
        </button>
        <button aria-label={uiText55('aReset')} onClick={() => update(m.emptyCurve(k))}>
          ↺
        </button>
        <button onClick={() => (copy.current = c)}>{l(...ui55.common.uiCopy)}</button>
        <button onClick={() => copy.current && update(copy.current)}>{l(...ui55.common.uiPaste)}</button>
        <button onClick={() => update({ ...c, points: a.map((v) => ({ ...v, y: 1 - v.y })) })}>
          {l(...ui55.common.uiInvert)}
        </button>
        <button onClick={() => set({ page: 'custom' })}>{l(...ui55.color.uiSaveAsLook)}</button>
      </div>
    </>
  )
}
function Hsl({ g }: { g: m.Grade }) {
  const k = useColor((s) => s.group),
    l = useLabel(),
    a = g.hsl[k] ?? m.emptyHSL(k)
  const put = (v: m.HSL, key?: string) => edit({ hsl: { ...g.hsl, [k]: v } }, key)
  return (
    <>
      <div className={css.row}>
        <Pick
          name="HSL"
          values={m.hueGroups}
          labels={m.hueGroups.map((x) => title(x, l))}
          value={k}
          on={(group) => set({ group })}
        />
        <button onClick={() => set({ tool: 'hsl', view: 'before' })}>{l(...ui55.color.uiPickHue)}</button>
        <button onClick={() => set({ filter: get().filter === 'matte' ? 'off' : 'matte' })}>
          {l(...ui55.color.uiMatte)}
        </button>
        <button aria-pressed={a.invert} onClick={() => put({ ...a, invert: !a.invert })}>
          {l(...ui55.common.uiInvert)}
        </button>
      </div>
      {numeric('hsl.' + k, a, m.emptyHSL(k), put, {
        center: [0, 360],
        width: [0, 180],
        hue: [-180, 180],
        saturation: bi,
        luminance: bi
      })}
    </>
  )
}
function Selective({ g }: { g: m.Grade }) {
  const [k, choose] = useState<(typeof m.selectiveGroups)[number]>('reds'),
    l = useLabel(),
    a = g.selective[k] ?? m.emptySelective()
  const put = (v: m.Selective, key?: string) => edit({ selective: { ...g.selective, [k]: v } }, key)
  return (
    <>
      <Pick
        name="CMYK"
        values={m.selectiveGroups}
        labels={m.selectiveGroups.map((x) => title(x, l))}
        value={k}
        on={choose}
      />
      <button onClick={() => put({ ...a, relative: !a.relative })}>
        {a.relative ? l(...ui55.color.uiRelative) : l(...ui55.color.uiAbsolute)}
      </button>
      {numeric('selective.' + k, a, m.emptySelective(), put, {
        cyan: bi,
        magenta: bi,
        yellow: bi,
        black: bi
      })}
    </>
  )
}
function Effects({ g, detail }: { g: m.Grade; detail: boolean }) {
  const l = useLabel(),
    keys = detail ? m.details : m.effects,
    [k, choose] = useState<string>(keys[0])
  const path = detail ? 'detail' : 'creative',
    current = g.detail[k as (typeof m.details)[number]] ?? g.creative[k as (typeof m.effects)[number]]
  const empty = detail ? m.emptyDetail() : m.emptyCreative(),
    a = current ?? empty
  function put(v: m.Detail | m.Creative, key?: string) {
    edit({ [path]: { ...now().raw[path], [k]: v } }, key)
  }
  const props =
    k === 'temporal'
      ? ['amount', 'motion', 'frames']
      : detail
        ? ['amount', 'radius', 'threshold', 'strength', 'protection']
        : [
            'amount',
            'blend',
            ...(['grain', 'bloom', 'glow', 'vignette', 'halation', 'aberration', 'posterize'].includes(k)
              ? ['radius']
              : []),
            ...(k === 'grain'
              ? ['seed']
              : ['glow', 'bloom', 'vignette', 'halation', 'split'].includes(k)
                ? ['threshold']
                : [])
          ]
  return (
    <>
      <Pick name={title(path, l)} value={k} values={keys} labels={keys.map((x) => title(x, l))} on={choose} />
      <button aria-pressed={a.enabled} onClick={() => put({ ...a, enabled: !a.enabled })}>
        {l(...ui55.common.uiEnable)}
      </button>
      {numeric(
        path + '.' + k,
        a,
        empty,
        put,
        { amount: [0, 100], radius: detail ? [0.1, 40] : [0, 1], frames: [1, 4, 1], seed: [0, 1e9, 1] },
        props
      )}
      {'quality' in a ? (
        <Pick
          name={l(...ui55.common.uiQuality)}
          value={a.quality}
          values={['draft', 'fine'] as const}
          labels={[l(...ui55.common.uiDraft), l(...ui55.color.uiFine)]}
          on={(quality) => put({ ...a, quality })}
        />
      ) : (
        ['duotone', 'split', 'halation', 'glow', 'vintage'].includes(k) &&
        (['color', 'second'] as const)
          .slice(0, ['duotone', 'split'].includes(k) ? 2 : 1)
          .map((key) => (
            <input
              type="color"
              key={key}
              value={a[key]}
              onChange={(e) => put({ ...a, [key]: e.target.value }, path + k + key)}
            />
          ))
      )}
      <div className={css.row}>
        {Object.entries(g[path]).map(([n, v]) => (
          <button key={n} onClick={() => choose(n)}>
            {title(n, l)} {v.enabled ? Math.round(v.amount) : '–'}
          </button>
        ))}
      </div>
    </>
  )
}
function SourceKeys({ a }: { a: NonNullable<m.Grade['mask']> }) {
  const { p, c, frame, a: layer } = now(),
    l = useLabel()
  if (!c || layer || c.type !== 'video') return <p>{l(...ui55.color.uiUseOnAVideoClip)}</p>
  const r = rate(p),
    b = sourceBounds(c, r)
  const t = clipTime(c, r, Math.max(0, Math.min(c.durationFrames - 1, frame - c.startFrame)))
  const points = a.positions ?? []
  function add(time: number) {
    const { x, y, w, h } = a
    const positions = [...points.filter((v) => Math.abs(v.time - time) > 1e-7), { x, y, w, h, time }].sort(
      (u, v) => u.time - v.time
    )
    edit({ mask: { ...a, positions, reviewed: false } })
  }
  return (
    <div>
      <p>{l(...ui55.color.uiSetBoundsBelowAndPinAt)}</p>
      <div className={css.row}>
        <button onClick={() => add(b.start)}>+ In</button>
        <button onClick={() => add(t)}>+ {t.toFixed(4)} s</button>
        <button onClick={() => add(Math.max(b.start, b.end - 1 / b.sr))}>+ Out</button>
        <button aria-pressed={!!a.reviewed} onClick={() => edit({ mask: { ...a, reviewed: !a.reviewed } })}>
          {l(...ui55.common.uiReviewed)}
        </button>
      </div>
      <div className={css.row}>
        {points.map((k) => (
          <button
            key={k.time}
            onClick={() =>
              edit({ mask: { ...a, reviewed: false, positions: points.filter((v) => v !== k) } })
            }
          >
            {k.time.toFixed(3)} ×
          </button>
        ))}
      </div>
    </div>
  )
}
function Mask({ g }: { g: m.Grade }) {
  const l = useLabel(),
    a = g.mask
  return (
    <>
      <Pick
        name={title('mask', l)}
        values={['off', 'rectangle', 'ellipse', 'alpha', 'luma', 'tracking', 'bezier'] as const}
        labels={[
          l(...ui55.common.uiNone),
          l(...ui55.color.uiRectangle),
          l(...ui55.color.uiEllipse),
          l(...ui55.color.uiAlpha),
          l(...ui55.color.uiLuma),
          l(...ui55.color.uiSourceTrackingManual),
          l(...ui55.color.uiBZier)
        ]}
        value={a?.kind ?? 'off'}
        on={(kind) =>
          edit({
            mask:
              kind === 'off'
                ? undefined
                : {
                    x: 0.5,
                    y: 0.5,
                    w: 0.6,
                    h: 0.6,
                    feather: 0.1,
                    opacity: 1,
                    invert: false,
                    ...a,
                    kind,
                    reviewed: false,
                    ...(kind === 'bezier' ? { knots: a?.knots ?? knots } : {})
                  }
          })
        }
      />
      {a && (
        <>
          <RegionEditor a={a} />
          {a.kind === 'tracking' && <SourceKeys a={a} />}
          <button
            aria-pressed={a.invert}
            onClick={() => edit({ mask: { ...a, reviewed: false, invert: !a.invert } })}
          >
            {l(...ui55.color.uiOutside)}
          </button>
          {numeric(
            'mask',
            a,
            a,
            (mask, k) => edit({ mask: { ...mask, reviewed: false } }, k),
            {},
            ['alpha', 'luma'].includes(a.kind) ? ['opacity'] : ['x', 'y', 'w', 'h', 'feather', 'opacity']
          )}
        </>
      )}
    </>
  )
}
function Stack({ v }: { v: Target }) {
  const uiText55 = useLocaleText()

  const { a, seq, grades, i, raw, id } = v,
    l = useLabel(),
    list = seq.adjustments ?? []
  function change(p: Partial<m.Adjustment>, key?: string) {
    layers(
      list.map((x) => (x === a ? { ...x, ...p } : x)),
      key
    )
  }
  const move = (j: number) => {
    const b = grades.slice()
    b.splice(j, 0, ...b.splice(i, 1))
    replace(b)
    set({ idx: j })
  }
  return (
    <>
      <div className={css.row}>
        <button onClick={addLayer}>{l(...ui55.color.uiAdjustmentLayer)}</button>
        {a && (
          <button
            onClick={() => {
              layers(list.filter((x) => x !== a))
              set({ layer: '' })
            }}
          >
            {l(...ui55.common.uiRemoveLayer)}
          </button>
        )}
      </div>
      {a && (
        <>
          <div className={css.row}>
            <input
              aria-label={l(...ui55.common.uiLayer)}
              value={a.name}
              maxLength={80}
              onChange={(e) => change({ name: e.target.value }, a.id)}
            />
            <button aria-pressed={a.enabled} onClick={() => change({ enabled: !a.enabled })}>
              {l(...ui55.color.uiActive)}
            </button>
          </div>
          <Slider
            path="opacity"
            min={0}
            reset={100}
            value={a.opacity}
            on={(opacity) => change({ opacity }, 'opacity')}
          />
          <div className={css.row}>
            {l(...ui55.common.uiRange)}{' '}
            <Val
              name="In"
              min={0}
              max={a.end - 1}
              step={1}
              value={a.start}
              on={(start) => change({ start })}
            />{' '}
            –{' '}
            <Val
              name="Out"
              min={a.start + 1}
              max={1e9}
              step={1}
              value={a.end}
              on={(end) => change({ end })}
            />
          </div>
          <div className={css.row}>
            <button aria-pressed={!a.tracks.length} onClick={() => change({ tracks: [] })}>
              {l(...ui55.color.uiAllTracks)}
            </button>
            {seq.tracks
              .filter((t) => t.kind === 'video')
              .map((t) => (
                <button
                  key={t.id}
                  aria-pressed={a.tracks.includes(t.id)}
                  onClick={() =>
                    change({
                      tracks: a.tracks.includes(t.id)
                        ? a.tracks.filter((v) => v !== t.id)
                        : [...a.tracks, t.id]
                    })
                  }
                >
                  {t.name}
                </button>
              ))}
          </div>
        </>
      )}
      {grades.map((x, j) => (
        <div className={css.row} key={x.id}>
          <button
            aria-label={uiText55('aPick')}
            aria-pressed={x.enabled}
            onClick={() => replace(grades.map((y) => (x === y ? { ...x, enabled: !x.enabled } : y)))}
          >
            ◉
          </button>
          <button aria-pressed={i === j} onClick={() => set({ idx: j })}>
            {j + 1} ·{' '}
            {x.presetId ||
              x.auto?.style ||
              v.lib.luts.find((t) => t.id === x.lut.id)?.name ||
              l(...ui55.color.uiCorrection)}
          </button>
          {i === j && (
            <>
              <button aria-label={uiText55('aUp')} disabled={!i} onClick={() => move(i - 1)}>
                ↑
              </button>
              <button
                aria-label={uiText55('aDown')}
                disabled={i === grades.length - 1}
                onClick={() => move(i + 1)}
              >
                ↓
              </button>
            </>
          )}
        </div>
      ))}
      <div className={css.row}>
        <button onClick={() => id && apply([m.freshGrade(id)], undefined, true)}>
          {l(...ui55.color.uiCorrection2)}
        </button>
        <button onClick={() => apply([raw], undefined, true)}>{l(...ui55.common.uiDuplicate)}</button>
        <button onClick={() => replace(grades.filter((x) => x !== raw))}>{l(...ui55.common.uiRemove)}</button>
        <button onClick={() => set({ clipboard: grades })}>{l(...ui55.common.uiCopy)}</button>
        <button disabled={!get().clipboard.length} onClick={() => apply(get().clipboard)}>
          {l(...ui55.color.uiPaste)}
        </button>
        <button onClick={() => replace([])}>{l(...ui55.color.uiResetAll)}</button>
      </div>
    </>
  )
}
function reset(path: string) {
  const { raw } = now()
  const a = structuredClone(raw)
  a.animationChannels = a.animationChannels.filter((x) => !x.path.startsWith(path + '.'))
  a.muted = a.muted.filter((k) => k !== path && !k.startsWith(path + '.'))
  if (path.startsWith('wheels.')) delete a.wheels[path.split('.')[1] as (typeof m.wheels)[number]]
  else Object.assign(a, { [path]: Reflect.get(base, path) })
  edit(a)
}
export function Controls({ v }: { v: Target }) {
  const uiText55 = useLocaleText()

  const { g, raw, n, start } = v,
    l = useLabel(),
    { tab, mode } = useColor()
  const hasSection = !['auto', 'stack'].includes(tab)
  useEffect(() => {
    if (!v.id) set({ idx: 0 })
  }, [v.id])
  return (
    <>
      {hasSection && (
        <>
          <div className={css.row}>
            <button onClick={() => edit({ enabled: !raw.enabled })} aria-pressed={raw.enabled}>
              {l(...ui55.color.uiGrade)} {v.i + 1}
            </button>
            <button
              onClick={() =>
                edit({
                  muted: raw.muted.includes(tab) ? raw.muted.filter((x) => x !== tab) : [...raw.muted, tab]
                })
              }
              disabled={tab === 'mask'}
              aria-pressed={!raw.muted.includes(tab)}
            >
              {title(tab, l)}
            </button>
            <button aria-label={uiText55('aReset')} onClick={() => reset(tab)}>
              ↺
            </button>
            <Pick
              name={l(...ui55.color.uiKeyframe)}
              values={modes}
              value={mode}
              labels={l('e', 'k') === 'e' ? [...modes] : ['선형', '유지', '가속', '감속', '가감속', '베지어']}
              on={(mode) => set({ mode })}
            />
          </div>
          <Slider
            path="intensity"
            value={g.intensity}
            min={0}
            reset={100}
            on={(intensity) => edit({ intensity }, 'level')}
          />
        </>
      )}
      {tab === 'stack' && <Stack v={v} />}
      {tab === 'basic' && (
        <>
          <Input v={v} />
          {numeric('basic', g.basic, base.basic, (basic, k) => edit({ basic }, k), basic)}
        </>
      )}
      {tab === 'wb' && <WB g={g} />}
      {tab === 'wheels' && <Wheels g={g} />}
      {tab === 'curves' && <Graph g={g} />}
      {tab === 'hsl' && <Hsl g={g} />}
      {tab === 'selective' && <Selective g={g} />}
      {tab === 'mask' && <Mask g={g} />}
      {(tab === 'creative' || tab === 'detail') && <Effects key={tab} g={g} detail={tab === 'detail'} />}
      {tab === 'lut' && (
        <>
          <Pick
            name="LUT"
            value={g.lut.id}
            values={['', ...v.lib.luts.map((x) => x.id)]}
            labels={[l(...ui55.color.uiNoLUT), ...v.lib.luts.map((x) => x.name)]}
            on={(id) => edit({ lut: { ...g.lut, id } })}
          />
          <Pick
            name="LUT interpolation"
            value={g.lut.method}
            values={['trilinear', 'tetrahedral'] as const}
            labels={[l(...ui55.color.uiTrilinear), l(...ui55.color.uiTetrahedral)]}
            on={(method) => edit({ lut: { ...g.lut, method } })}
          />
          <Slider
            path="lut.intensity"
            min={0}
            value={g.lut.intensity}
            reset={100}
            on={(intensity) => edit({ lut: { ...g.lut, intensity } }, 'lut')}
          />
          <button onClick={() => set({ page: 'lut' })}>{l(...ui55.color.uiManageLUTs)}</button>
        </>
      )}
      {hasSection &&
        raw.animationChannels.map((x) => (
          <div className={css.row} key={x.path}>
            {x.path}{' '}
            {x.keys.slice(0, 50).map((k) => (
              <button key={k.id} aria-pressed={n === k.frame} onClick={() => program.seek(k.frame + start)}>
                {k.frame} ◆
              </button>
            ))}
          </div>
        ))}
      {g.lut.id && !v.lib.luts.some((x) => x.id === g.lut.id) && (
        <p
          role="alert"
          onClick={() => {
            alertColor('missingLut')
            set({ page: 'lut' })
          }}
        >
          {l(...ui55.color.uiMissingLUTRelink)}
        </p>
      )}
    </>
  )
}
