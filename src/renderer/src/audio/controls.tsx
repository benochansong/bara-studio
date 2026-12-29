import { useEffect, useState, type ReactNode } from 'react'
import { clamp } from '../../../shared/audio/dsp'
export function Num({
  label,
  value,
  on,
  min = -1e12,
  max = 1e12,
  id,
  step = 1
}: {
  label: string
  value: number
  on: (v: number) => void
  min?: number
  max?: number
  id?: string
  step?: number
}) {
  const [text, set] = useState(String(value))
  useEffect(() => set(String(value)), [value])
  return (
    <label>
      {label}
      <input
        id={id}
        aria-label={label}
        type="number"
        step={step}
        min={min}
        max={max}
        value={text}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        onBlur={() => {
          const n = text && Number.isFinite(+text) ? clamp(+text, min, max) : value
          if (n !== value) on(n)
          set(String(n))
        }}
      />
    </label>
  )
}
export function Pick<T extends string>({
  label,
  value,
  list,
  on,
  names
}: {
  label: string
  value: T
  list: readonly T[]
  on: (v: T) => void
  names?: readonly string[]
}) {
  return (
    <label>
      {label}
      <select aria-label={label} value={value} onChange={(e) => on(e.target.value as T)}>
        {list.map((v, i) => (
          <option key={v} value={v}>
            {names?.[i] ?? v}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Toggle({ label, value, on }: { label: string; value: boolean; on: (v: boolean) => void }) {
  return (
    <label>
      {label}
      <input type="checkbox" checked={value} onChange={(e) => on(e.target.checked)} />
    </label>
  )
}
export function Row({ children }: { children: ReactNode }) {
  return <div className="aud-row">{children}</div>
}
