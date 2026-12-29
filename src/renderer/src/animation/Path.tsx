import { ui55 } from '../i18n/labels'
import { useMemo, type PointerEvent as PE } from 'react'
import { get, type Animation } from '../../../shared/animation/model'
import { baseValue, evaluateTransform } from '../../../shared/animation/evaluate'
import type { Visual } from '../transform/state'
import { useLabel } from '../components/engine/state'
import { program } from '../preview/transport'
import { useMotion, set, gesture, change } from './state'
import { movePath } from './chart'
import { upsert } from '../../../shared/animation/commands'

export function pathPoints(a: Animation, v: Visual) {
  const x = get(a, 'x'),
    y = get(a, 'y')
  const times = [...new Set([x, y].flatMap((c) => (c?.enabled ? c.keys.map((k) => k.frame) : [])))].sort(
    (a, b) => a - b
  )
  if (times.length < 2) return
  const at = (n: number) => {
    const t = evaluateTransform(v.clip.transform, n, a, v.src)
    return { x: v.frame.width / 2 + baseValue(t, 'x'), y: v.frame.height / 2 + baseValue(t, 'y'), n }
  }
  const first = times[0],
    span = times.at(-1)! - first
  const dots = Array.from({ length: 49 }, (_, i) => at(first + (span * i) / 48))
  const samples = Array.from({ length: 241 }, (_, i) => at(first + (span * i) / 240))
  return { at, dots, samples, nodes: times.map(at) }
}
export function MotionPath({ v, unit, n }: { v: Visual; unit: number; n: number }) {
  const s = useMotion(),
    a = s.draft ?? v.clip.animation,
    l = useLabel()
  const path = useMemo(() => (a && s.path ? pathPoints(a, v) : undefined), [a, v.clip, s.path])
  if (!a || !path || !s.path) return null
  const current = path.at(n)
  function down(e: PE<SVGCircleElement>, p: typeof current, side: Parameters<typeof movePath>[4]) {
    if (v.locked || v.offline) return

    const base = structuredClone(v.clip.animation!)
    const ids = (['x', 'y'] as const).map(
      (f) => upsert(base, f, p.n, p[f] - v.frame[f === 'x' ? 'width' : 'height'] / 2).id
    )
    set({ ids, field: 'x' })
    const root = e.currentTarget.ownerSVGElement!.getBoundingClientRect()
    let moved = false
    gesture(
      e,
      v,
      (ev) => {
        const dx = ((ev.clientX - e.clientX) * v.frame.width) / root.width,
          dy = ((ev.clientY - e.clientY) * v.frame.height) / root.height
        moved = true
        return side === 'point'
          ? movePath(base, p.n, dx, dy, 'point', false)
          : movePath(
              base,
              p.n,
              ((ev.clientX - root.left) * v.frame.width) / root.width - p.x,
              ((ev.clientY - root.top) * v.frame.height) / root.height - p.y,
              side,
              ev.altKey
            )
      },
      (ev, out) => {
        if (!ev) return
        if (!moved) program.seek(v.clip.startFrame + p.n)
        if (out) change(v, () => out, 'motionPath')
        document.querySelector<SVGGElement>('.motionPath')?.focus({ preventScroll: true })
      }
    )
  }
  return (
    <g
      className="motionPath"
      tabIndex={-1}
      pointerEvents="none"
      aria-label={l(...ui55.animation.uiMotionPath)}
    >
      <polyline
        fill="none"
        stroke="#4d9fff"
        strokeWidth={1.6 * unit}
        points={path.samples.map((p) => p.x + ',' + p.y).join(' ')}
      />
      {path.dots.map((p, i) => {
        const prev = path.dots[i - 1]
        return i && i % 12 === 6 ? (
          <path
            key={i}
            fill="#cfe6ff"
            transform={
              'translate(' +
              p.x +
              ' ' +
              p.y +
              ') rotate(' +
              (Math.atan2(p.y - prev.y, p.x - prev.x) * 180) / Math.PI +
              ') scale(' +
              unit +
              ')'
            }
            d="M5 0L-5 4 -3 0 -5 -4Z"
          />
        ) : (
          <circle key={i} cx={p.x} cy={p.y} r={1.7 * unit} fill="#c9e4ff" />
        )
      })}
      {path.nodes.map((p, i) => {
        const hx = get(a, 'x')?.keys.find((k) => k.frame === p.n),
          hy = get(a, 'y')?.keys.find((k) => k.frame === p.n)
        const chosen = s.ids.some((id) => id === hx?.id || id === hy?.id)
        return (
          <g key={p.n}>
            {a.spatial &&
              (['incoming', 'outgoing'] as const).map((side, j) => {
                const q = path.nodes[i + (j ? 1 : -1)]
                if (!q) return null
                const x = p.x + (hx?.[side] ?? (q.x - p.x) / 3),
                  y = p.y + (hy?.[side] ?? (q.y - p.y) / 3)
                return (
                  <g key={side}>
                    <path
                      d={'M' + p.x + ' ' + p.y + 'L' + x + ' ' + y}
                      stroke="#e0e5ef"
                      strokeWidth={unit}
                      strokeDasharray={4 * unit}
                    />
                    <circle
                      data-space={side + '-' + p.n}
                      className="pathGrip"
                      cx={x}
                      cy={y}
                      r={4.8 * unit}
                      fill="#15171b"
                      stroke="#e0e5ef"
                      strokeWidth={1.7 * unit}
                      onPointerDown={(e) => down(e, p, side)}
                    />
                  </g>
                )
              })}
            <circle
              data-node={p.n}
              className="pathGrip"
              cx={p.x}
              cy={p.y}
              r={6 * unit}
              stroke={chosen ? '#4285ff' : '#fff'}
              strokeWidth={2 * unit}
              fill={chosen ? '#fff' : '#4285ff'}
              onPointerDown={(e) => down(e, p, 'point')}
            >
              <title>{p.n} f</title>
            </circle>
          </g>
        )
      })}
      <circle
        cx={current.x}
        cy={current.y}
        r={9 * unit}
        fill="none"
        stroke="#f5ad42"
        strokeWidth={2.3 * unit}
      />
    </g>
  )
}
