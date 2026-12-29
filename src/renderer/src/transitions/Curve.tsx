import { ui55 } from '../i18n/labels'
import { type Recipe, easings } from '../../../shared/transitions/model'
import { solve, smooth } from '../../../shared/animation/curves'
import { clamp } from '../../../shared/transitions/timing'
import { useLabel } from '../components/engine/state'
import { Pick, Value } from '../camera/Controls'
import { progress } from '../../../shared/transitions/timing'
import type { Transition } from '../../../shared/transitions/model'
import s from './transition.module.css'
export function CurveMenu({ value, on }: { value: Recipe['easing']; on: (v: Recipe['easing']) => void }) {
  const l = useLabel()
  return (
    <Pick
      value={value}
      options={easings}
      label={l(...ui55.common.uiEasing)}
      on={on}
      labels={l(
        'Linear|Ease in|Ease out|Ease in-out|Smooth step|Cubic Bézier|Custom curve',
        '선형|가속|감속|가속 및 감속|부드럽게|3차 베지어|사용자 곡선'
      ).split('|')}
    />
  )
}
export function Curve({ t, on }: { t: Transition; on: (v: Partial<Recipe>) => void }) {
  const c = t.curve ?? smooth,
    edit = t.easing === 'cubic-bezier' || t.easing === 'custom'
  const points = Array.from({ length: 61 }, (_, i) => {
    const n = i / 60
    const y = edit ? solve(n, c) : progress({ ...t, durationFrames: 61, startFrame: 0 }, i)
    return 10 + n * 180 + ',' + (94 - clamp(y) * 84)
  })
  return (
    <>
      <CurveMenu value={t.easing} on={(easing) => on({ easing })} />
      <svg viewBox="0 0 200 105" className={s.graph}>
        <path d="M10 10V94H190M10 94L190 10" fill="none" stroke="#3a4457" />
        <polyline points={points.join(' ')} stroke="#6da4ff" fill="none" strokeWidth={2} />
        {edit &&
          ([1, 2] as const).map((i) => {
            const x = 10 + c[i === 1 ? 'x1' : 'x2'] * 180,
              y = 94 - c[i === 1 ? 'y1' : 'y2'] * 84
            return (
              <g key={i}>
                <line x1={i === 1 ? 10 : 190} y1={i === 1 ? 94 : 10} x2={x} y2={y} stroke="#eda944" />
                <circle
                  cx={x}
                  cy={y}
                  r="5"
                  fill="#eda944"
                  onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
                  onPointerMove={(e) => {
                    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
                    const b = e.currentTarget.ownerSVGElement!.getBoundingClientRect()
                    on({
                      curve: {
                        ...c,
                        ['x' + i]: clamp((((e.clientX - b.left) * 200) / b.width - 10) / 180),
                        ['y' + i]: clamp((94 - ((e.clientY - b.top) * 105) / b.height) / 84)
                      }
                    })
                  }}
                />
              </g>
            )
          })}
      </svg>
      {edit &&
        (['x1', 'y1', 'x2', 'y2'] as const).map((k) => (
          <Value n={c[k]} key={k} label={k} change={(v) => on({ curve: { ...c, [k]: v } })} />
        ))}
    </>
  )
}
