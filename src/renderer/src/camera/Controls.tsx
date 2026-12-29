import { ui55 } from '../i18n/labels'
import { useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { useLabel } from '../components/engine/state'
import { intensities, type Camera } from '../../../shared/camera/model'
import { modes, type Mode } from '../../../shared/animation/model'
import s from './camera.module.css'
export function Group({
  title,
  icon,
  children,
  open = false
}: {
  title: string
  icon?: ReactNode
  children: ReactNode
  open?: boolean
}) {
  const [visible, set] = useState(open)
  return (
    <details open={visible} onToggle={(e) => set(e.currentTarget.open)}>
      <summary>
        <ChevronRight size={13} />
        {icon}
        {title}
      </summary>
      {visible && <div className={s.body}>{children}</div>}
    </details>
  )
}
export function Value({
  label,
  n,
  min = 0,
  max = 1,
  step = 0.01,
  change,
  range = true
}: {
  label: string
  n: number
  min?: number
  max?: number
  step?: number
  change: (n: number) => void
  range?: boolean
}) {
  const [raw, set] = useState<string>()
  return (
    <div className={s.row}>
      <span>{label}</span>
      {range && (
        <input
          type="range"
          aria-label={label + ' ↔'}
          value={n}
          min={min}
          max={max}
          step={step}
          onChange={(e) => change(e.target.valueAsNumber)}
        />
      )}
      <input
        type="number"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={raw ?? +n.toFixed(5)}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') set(undefined)
        }}
        onBlur={() => {
          if (raw?.trim() && Number.isFinite(+raw))
            change(Math.max(min, Math.min(max, step === 1 ? Math.round(+raw) : +raw)))
          set(undefined)
        }}
      />
    </div>
  )
}
export function Pick<T extends string>({
  label,
  value,
  options,
  labels,
  on,
  blocked = []
}: {
  label: string
  value: T
  options: readonly T[]
  labels?: string[]
  on: (v: T) => void
  blocked?: T[]
}) {
  return (
    <label className={s.row}>
      {label}
      <select aria-label={label} value={value} onChange={(e) => on(e.target.value as T)}>
        {options.map((o, i) => (
          <option key={o} disabled={blocked.includes(o)} value={o}>
            {labels?.[i] ?? o}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Check({ label, value, on }: { label: string; value: boolean; on: (v: boolean) => void }) {
  return (
    <label className={s.check}>
      <input type="checkbox" checked={value} onChange={(e) => on(e.target.checked)} />
      {label}
    </label>
  )
}
export function Strength({
  value,
  on
}: {
  value: Camera['intensity']
  on: (x: Camera['intensity']) => void
}) {
  const l = useLabel()
  return (
    <Pick
      label={l(...ui55.common.uiIntensity)}
      value={value}
      options={intensities}
      labels={l('Minimal|Subtle|Normal|Dynamic|Extreme', '최소|약하게|보통|역동적|최대').split('|')}
      on={on}
    />
  )
}
export function Ease({ value, on }: { value: Mode; on: (x: Mode) => void }) {
  const l = useLabel()
  return (
    <Pick
      label={l(...ui55.common.uiEasing)}
      value={value}
      options={modes}
      labels={l(
        'Linear|Hold|Ease in|Ease out|Ease in-out|Bézier',
        '선형|유지|가속|감속|가속 및 감속|베지어'
      ).split('|')}
      on={on}
    />
  )
}
export const enough = (c: Camera) =>
  new Set(c.layers.filter((l) => l.visible).map((l) => l.assetId)).size >= 2
export function Metrics() {
  const l = useLabel(),
    [out, set] = useState('')
  return (
    <>
      <button
        onClick={async () => {
          set('…')
          const m = await window.studio?.diagnostics().catch(() => null)
          set(
            m
              ? 'CPU ' +
                  m.cpu.toFixed(1) +
                  '% · GPU ' +
                  (m.gpu == null ? 'N/A' : m.gpu.toFixed(1) + '%') +
                  ' · ' +
                  Math.round(m.memory) +
                  ' MiB'
              : 'N/A'
          )
        }}
      >
        {l(...ui55.camera.uiSampleAppUsage)}
      </button>
      <output>{out}</output>
    </>
  )
}
