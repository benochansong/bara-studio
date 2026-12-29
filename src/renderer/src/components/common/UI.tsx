import { beginGesture, endMerge } from '../../stores/editor'
import { useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { usePreferencesStore } from '../../stores/preferences'
import { useT, type Key } from '../../i18n'
import { shortcuts } from '../../features/commands'
import { RotateCcw } from 'lucide-react'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { label: Key; active?: boolean; extra?: string }
export function Button({ label, active, extra, disabled, children, className = '', ...rest }: ButtonProps) {
  const t = useT()
  const tips = usePreferencesStore((s) => s.tooltips)
  const combo = shortcuts[label as keyof typeof shortcuts]
  const name = [t(label), extra].filter(Boolean).join(' ')
  return (
    <button
      type="button"
      aria-label={name}
      aria-pressed={active}
      disabled={disabled}
      className={'btn ' + className}
      data-tip={
        tips
          ? [name, combo, disabled && !rest.onClick ? t('future') : null].filter(Boolean).join('  ·  ')
          : undefined
      }
      {...rest}
    >
      {children ?? t(label)}
    </button>
  )
}
export function Range({
  label,
  value,
  min,
  max,
  step = 1,
  onChange
}: {
  label: Key
  value: number
  min: number
  max: number
  step?: number
  onChange: (n: number) => void
}) {
  const t = useT()
  return (
    <input
      aria-label={t(label)}
      type="range"
      onPointerDown={(e) => {
        if (label === 'opacity') beginGesture(e.currentTarget, e.pointerId)
      }}
      value={value}
      min={min}
      max={max}
      step={step}
      style={{
        background:
          'linear-gradient(to right, var(--accent-primary) ' +
          ((value - min) * 100) / (max - min) +
          '%, #414550 0)'
      }}
      onChange={(e) => onChange(e.target.valueAsNumber)}
    />
  )
}
export function Numeric({
  label,
  value,
  onChange,
  min = -100000,
  max = 100000,
  reset
}: {
  label: Key
  value: number
  onChange: (n: number) => void
  min?: number
  max?: number
  reset?: number
}) {
  const t = useT()
  const input = useRef<HTMLInputElement>(null)
  return (
    <label className="field">
      {t(label)}
      <span className="inline">
        <input
          ref={input}
          type="number"
          onBlur={endMerge}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          min={min}
          max={max}
          step="any"
          value={value}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const n = e.target.valueAsNumber
            if (Number.isFinite(n) && n >= min && n <= max) onChange(n)
          }}
        />
        {reset !== undefined && (
          <Button label="reset" onClick={() => onChange(reset)}>
            <RotateCcw size={13} />
          </Button>
        )}
      </span>
    </label>
  )
}
export function Empty({ icon, title, children }: { icon: ReactNode; title: Key; children?: ReactNode }) {
  const t = useT()
  return (
    <div className="empty">
      {icon}
      <strong>{t(title)}</strong>
      {children}
    </div>
  )
}
export function Logo() {
  const t = useT()
  return (
    <span className="brand">
      <svg width="27" height="27" viewBox="0 0 32 32" fill="white" aria-hidden>
        <path
          fillRule="evenodd"
          d="M3 2h15.6c7.9 0 11.7 8.1 6.1 13.5C32 20.7 27.7 30 19.6 30H3v-6h5v1h10.7c5.3 0 5.7-6.5.3-6.5h-1.5v-5H19c4.4 0 4.5-6.5-.4-6.5H8v1H3Z"
        />
        <path d="M3 9.3 15.1 16 3 22.7Z" />
      </svg>
      {t('brand')}
    </span>
  )
}
