import { useState } from 'react'
import { useLabel } from '../components/engine/state'
export function Num({
  label,
  v,
  on,
  step = 0.01,
  min,
  max
}: {
  label: string
  v: number
  on: (n: number) => void
  step?: number
  min?: number
  max?: number
}) {
  const [draft, set] = useState('')
  const [active, focus] = useState(false)
  return (
    <label>
      {label}
      <input
        aria-label={label}
        type="number"
        min={min}
        max={max}
        step={step}
        value={active ? draft : +v.toFixed(5)}
        onFocus={(e) => {
          set(e.currentTarget.value)
          focus(true)
        }}
        onBlur={() => focus(false)}
        onChange={(e) => {
          set(e.target.value)
          if (e.target.value !== '') on(+e.target.value)
        }}
      />
    </label>
  )
}
export function Pick<T extends string>({
  label,
  v,
  on,
  items,
  en,
  ko
}: {
  label: string
  v: T
  on: (n: T) => void
  items: readonly T[]
  en?: string
  ko: string
}) {
  const l = useLabel(),
    labels = l(en ?? items.join('|'), ko).split('|')
  return (
    <label>
      {label}
      <select aria-label={label} value={v} onChange={(e) => on(e.target.value as T)}>
        {items.map((x, i) => (
          <option key={x} value={x}>
            {labels[i] ?? x}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Check({ label, v, on }: { label: string; v?: boolean; on: (b: boolean) => void }) {
  return (
    <label>
      {label}
      <input type="checkbox" checked={!!v} onChange={(e) => on(e.target.checked)} />
    </label>
  )
}
