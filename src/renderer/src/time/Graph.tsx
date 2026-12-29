import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useRef, useState, type PointerEvent } from 'react'
import { modes, type Mark } from '../../../shared/animation/model'
import { smooth } from '../../../shared/animation/curves'
import { key, curve } from '../../../shared/time/curves'
import type { Mapping } from '../../../shared/time/model'
import type { Range } from '../../../shared/time/mapping'
import { useLabel } from '../components/engine/state'
import { Num, Pick, Check } from './Fields'
import css from './time.module.css'
let copied: Pick<Mapping, 'mode' | 'keys'> | undefined
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export function Graph({
  m,
  b,
  on,
  cursor
}: {
  m: Mapping
  b: Range
  on: (v: Partial<Mapping>) => void
  cursor: number
}) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    [idx, select] = useState(0),
    [zoom, z] = useState(1),
    drag = useRef(false)
  const a = m.keys,
    time = m.mode === 'time',
    i = Math.min(idx, a.length - 1),
    k = a[i],
    d = Math.max(a.at(-1)?.frame ?? 1, 1)
  const max = time ? b.end - b.start : Math.max(10, ...a.map((k) => Math.abs(k.value))) * 1.2
  const min = time ? 0 : Math.min(-1.2, ...a.map((k) => k.value * 1.12))
  const graph = (v: number) => (time ? v : Math.asinh(v * 2))
  const low = graph(min),
    high = graph(max)
  const y = (v: number) => 218 - ((graph(v) - low) * 204) / (high - low)
  const x = (n: number) => 54 + (n * 604) / d
  function coords(e: PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect(),
      n = clamp(Math.round((((680 * (e.clientX - r.left)) / r.width - 54) * d) / 604), 0, d)
    const u = low + ((218 - (240 * (e.clientY - r.top)) / r.height) * (high - low)) / 204
    return {
      frame: n,
      value: +clamp(time ? u : Math.sinh(u) / 2, time ? 0 : -100, time ? max : 100).toFixed(3)
    }
  }
  function change(p: Partial<Mark>) {
    if (k.metadata?.locked && !p.metadata) return
    const frame =
      p.frame === undefined
        ? k.frame
        : !i
          ? 0
          : clamp(Math.round(p.frame), a[i - 1].frame + 1, (a[i + 1]?.frame ?? 1e9) - 1)
    on({ keys: a.map((v, j) => (i === j ? { ...k, ...p, frame } : v)) })
  }
  function add(n: number, v: number) {
    if (a.some((k) => k.frame === n)) return
    const next = [...a, key(n, v)].sort((x, y) => x.frame - y.frame)
    select(next.findIndex((k) => k.frame === n))
    on({ keys: next })
  }
  if (!k || a.length < 2) return null
  const fun = curve(a),
    sample = (n: number) => {
      const q = fun.at(n, time, b.fps)
      return time ? q.value : q.speed
    }
  const easing = k.easing ?? smooth
  return (
    <section className={css.graph}>
      <div className={css.line}>
        <b>{time ? l(...ui55.time.uiSourceTimeS) : l(...ui55.time.uiPlaybackSpeed2)}</b>
        <button aria-label={uiText55('aZoomIn')} onClick={() => z(Math.min(6, zoom + 1))}>
          ＋
        </button>
        <button aria-label={uiText55('aZoomOut')} onClick={() => z(Math.max(1, zoom - 1))}>
          −
        </button>
        <button onClick={() => z(1)}>{l(...ui55.common.uiFit)}</button>
        <button
          onClick={() => {
            copied = { mode: m.mode, keys: structuredClone(a) }
          }}
        >
          {l(...ui55.common.uiCopy)}
        </button>
        <button onClick={() => copied && on(structuredClone(copied))}>{l(...ui55.common.uiPaste)}</button>
        <button onClick={() => on({ keys: [key(0, time ? 0 : 1), key(d, time ? max : 1)] })}>
          {l(...ui55.common.uiReset)}
        </button>
      </div>
      <div style={{ overflow: 'auto' }}>
        <svg
          data-curve={m.mode}
          viewBox="0 0 680 240"
          style={{ width: zoom * 100 + '%', height: 235 }}
          preserveAspectRatio="none"
          onPointerDown={(e) => {
            const p = coords(e),
              index = a.findIndex(
                (v) => Math.abs(x(v.frame) - x(p.frame)) < 8 && Math.abs(y(v.value) - y(p.value)) < 12
              )
            if (index < 0) add(p.frame, p.value)
            else select(index)
            drag.current = true
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (drag.current && e.buttons) change(coords(e))
          }}
          onLostPointerCapture={() => (drag.current = false)}
        >
          {(time ? [0, 0.25 * max, 0.5 * max, 0.75 * max, max] : [0, 0.25, 0.5, 1, 2, 4, 10, -1]).map((v) => (
            <g key={v}>
              <path d={'M50 ' + y(v) + 'H658'} stroke={v === 0 ? '#38bdf8' : '#393b42'} />
              <text x={6} y={y(v) + 3} fill="#a1a1aa">
                {+v.toFixed(2)}
                {time ? 's' : '×'}
              </text>
            </g>
          ))}
          <path d={'M' + x(cursor + m.offset) + ' 8V222'} stroke="#f5a623" />
          <polyline
            fill="none"
            stroke={time ? '#4bd9c2' : '#679dff'}
            strokeWidth={2}
            points={Array.from(
              { length: 401 },
              (_, j) => x((j * d) / 400) + ',' + y(sample((j * d) / 400))
            ).join(' ')}
          />
          {a.map((v, j) => (
            <circle
              key={v.id}
              cx={x(v.frame)}
              cy={y(v.value)}
              r={j === i ? 6 : 4}
              fill={j === i ? 'white' : v.value < 0 ? '#a855f7' : '#4285ff'}
            />
          ))}
          <text x={54} y={236} fill="white">
            0 f
          </text>
          <text x={653} y={236} textAnchor="end" fill="white">
            {d} f
          </text>
        </svg>
      </div>
      <div className={css.grid}>
        <Num label={l(...ui55.time.uiOutputFrame)} v={k.frame} on={(frame) => change({ frame })} step={1} />
        <Num
          label={time ? l(...ui55.time.uiSourceFromInS) : l(...ui55.time.uiPointSpeed)}
          v={k.value}
          on={(value) => change({ value })}
        />
        <Pick
          label={l(...ui55.common.uiEasing)}
          items={modes}
          ko="선형|유지|감속|가속|가감속|베지어"
          v={k.mode}
          on={(mode) => change({ mode })}
        />
        <Check
          label={l(...ui55.common.uiLocked2)}
          v={!!k.metadata?.locked}
          on={(locked) => change({ metadata: { locked } })}
        />
        {k.mode === 'cubic-bezier' &&
          (['x1', 'y1', 'x2', 'y2'] as const).map((f) => (
            <Num
              key={f}
              label={f}
              v={easing[f]}
              min={0}
              max={1}
              on={(v) => change({ easing: { ...easing, [f]: v } })}
            />
          ))}
      </div>
      <div className={css.line}>
        <button
          disabled={!i || a.length < 3 || !!k.metadata?.locked}
          onClick={() => {
            select(i - 1)
            on({ keys: a.filter((v) => v !== k) })
          }}
        >
          {l(...ui55.time.uiDeletePoint)}
        </button>
        <button onClick={() => change({ value: time ? a[Math.max(0, i - 1)].value : 0, mode: 'hold' })}>
          {l(...ui55.time.uiFreeze)}
        </button>
        <button onClick={() => change({ mode: 'ease-in-out' })}>{l(...ui55.common.uiSmooth)}</button>
        {time && a[i + 1] && (
          <button
            disabled={!!k.metadata?.locked || !!a[i + 1].metadata?.locked}
            onClick={() =>
              on({
                keys: a.map((v, j) =>
                  j === i ? { ...v, value: a[i + 1].value } : j === i + 1 ? { ...v, value: k.value } : v
                )
              })
            }
          >
            {l(...ui55.time.uiReverseSegment)}
          </button>
        )}
        {!time && (
          <button
            onClick={() => {
              const sum = fun.sums.at(-1)!
              if (sum > 0)
                on({
                  keys: a.map((k) => ({ ...k, value: (k.value * (maxSource(b) - m.anchor) * b.fps) / sum }))
                })
            }}
          >
            {l(...ui55.time.uiFitSpeedToSource)}
          </button>
        )}
        <small>{l(...ui55.time.uiClickToAddDragAPoint)}</small>
      </div>
    </section>
  )
}
const maxSource = (b: Range) => b.end - b.start
