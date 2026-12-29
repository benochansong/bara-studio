import { ui55 } from '../i18n/labels'
import { useState, useRef, type PointerEvent } from 'react'
import type { TimelineClip as Clip } from '../../../shared/project'
import { key } from '../../../shared/time/curves'
import { range, evaluate } from '../../../shared/time/mapping'
import { migrate } from '../../../shared/time/controller'
import type { Mapping } from '../../../shared/time/model'
import { select } from '../timeline/actions'
import { openDialog } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { apply } from './actions'
import css from './time.module.css'
export function Lane({ c, r }: { c: Clip; r: number }) {
  const l = useLabel(),
    [expanded, toggle] = useState(false),
    [draft, show] = useState<Mapping>(),
    [issue, warn] = useState(false)
  const start = useRef<{ index: number; m: Mapping } | null>(null)
  const m = draft ?? migrate(c, r),
    b = range(c, r),
    len = c.durationFrames
  const label =
    m.mode === 'freeze'
      ? '❚❚'
      : m.mode === 'ping'
        ? '↔'
        : m.mode === 'loop'
          ? '↻'
          : m.mode === 'speed' || m.mode === 'time'
            ? '∿'
            : (m.reverse ? '◀ ' : '') + +(m.rate * 100).toFixed(1) + '%'
  const color =
    m.mode === 'freeze'
      ? '#38bdf8'
      : m.reverse
        ? '#c993ff'
        : m.rate > 1
          ? '#f5a623'
          : m.rate < 1
            ? '#22c55e'
            : '#8cb6ff'
  const edit = () => {
    select([c.id])
    openDialog('timeRemap')
  }
  const y = (value: number) => 50 - (48 * Math.asinh(value)) / Math.asinh(10)
  function point(e: PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    return {
      frame: Math.max(0, Math.min(len, Math.round((len * (e.clientX - rect.left)) / rect.width))),
      value: +Math.sinh(((50 - (100 * (e.clientY - rect.top)) / rect.height) * Math.asinh(10)) / 48).toFixed(
        2
      )
    }
  }
  function change(e: PointerEvent<SVGSVGElement>) {
    const g = start.current
    if (!g) return
    const { index: i, m } = g,
      a = m.keys,
      p = point(e)
    const frame =
      !i || i === a.length - 1
        ? a[i].frame
        : Math.max(a[i - 1].frame + 1, Math.min(a[i + 1].frame - 1, p.frame))
    show({ ...m, keys: a.map((k, j) => (j === i ? { ...k, frame, value: p.value } : k)) })
  }
  const current = start.current && draft ? evaluate(draft, b, draft.keys[start.current.index].frame) : null
  return (
    <span
      className={css.badge}
      style={{ color }}
      data-expanded={expanded}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => {
        e.stopPropagation()
        edit()
      }}
    >
      <span title={l(...ui55.time.uiSpeedCurveDoubleClickToEdit)} onClick={() => toggle(!expanded)}>
        {label} {m.interpolation.method.slice(0, 2)} {m.audio === 'pitch' ? '♫' : ''} {expanded ? '▴' : '▾'}
      </span>
      {expanded && (
        <>
          <span onClick={edit}>
            {' '}
            {issue ? '⚠' : current ? current.speed + '× ' + current.time.toFixed(2) + 's' : '↗'}{' '}
          </span>
          <svg
            viewBox="0 0 1000 100"
            preserveAspectRatio="none"
            onPointerDown={(e) => {
              if (!['constant', 'speed'].includes(m.mode) || m.offset || m.inserts?.length || m.reverse) {
                edit()
                return
              }
              const p = point(e),
                a = m.keys.length ? m.keys.slice() : [key(0, m.rate), key(len, m.rate)]
              let index = a.findIndex((k) => Math.abs(k.frame - p.frame) <= Math.max(1, len * 0.025))
              if (index >= 0 && a[index].metadata?.locked) return
              if (index < 0) {
                a.push(key(p.frame, p.value))
                a.sort((x, y) => x.frame - y.frame)
                index = a.findIndex((k) => k.frame === p.frame)
              } else if (e.altKey && index && index < a.length - 1) {
                a.splice(index, 1)
                warn(!apply(c, 'set', { ...m, mode: 'speed', keys: a }))
                return
              }
              start.current = { index, m: { ...m, mode: 'speed', keys: a } }
              e.currentTarget.setPointerCapture(e.pointerId)
              change(e)
            }}
            onPointerMove={(e) => e.buttons && change(e)}
            onPointerUp={() => {
              if (draft) warn(!apply(c, 'set', draft))
              start.current = null
              show(undefined)
            }}
            onPointerCancel={() => {
              start.current = null
              show(undefined)
            }}
          >
            <path d="M0 50H1000" stroke="#fff6" />
            <polyline
              fill="none"
              vectorEffect="non-scaling-stroke"
              stroke={color}
              strokeWidth={1.6}
              points={Array.from(
                { length: 65 },
                (_, i) => (i * 1000) / 64 + ',' + y(evaluate(m, b, (i * len) / 64).speed)
              ).join(' ')}
            />
            {m.keys.map((k) => (
              <ellipse
                key={k.id}
                cx={(1000 * (k.frame - m.offset)) / len}
                cy={y(evaluate(m, b, k.frame - m.offset).speed)}
                rx={10}
                ry={9}
                fill="white"
              />
            ))}
          </svg>
        </>
      )}
    </span>
  )
}
