import { ui55 } from '../i18n/labels'
import { useState, useEffect, useRef, type PointerEvent as ReactPointer } from 'react'
import { RotateCcw } from 'lucide-react'
import { initialTransform } from '../../../shared/project'
import { allowed, shown, map, applyValue, type Field, type Item } from '../../../shared/transformTools'
import { useT, type Key } from '../i18n'
import { useLabel } from '../components/engine/state'
import { apply, preview, useTools, primary, fieldValues, beginDrag, warn } from './state'
import { angle, turn } from '../../../shared/handles'
const fmt = (v: number) => String(+v.toFixed(4))
const num = /^[+-]?(?:\d*\.\d+|\d+\.?\d*)$/
export function Numeric({ list, k, pixels = false }: { list: Item[]; k: Field; pixels?: boolean }) {
  const l = useLabel(),
    t = useT(),
    tools = useTools()
  const names = {
    top: l(...ui55.transform.uiCropTop),
    bottom: l(...ui55.transform.uiCropBottom),
    right: l(...ui55.transform.uiCropRight),
    left: l(...ui55.transform.uiCropLeft)
  }
  const label = k in names ? names[k as keyof typeof names] : t(k as Key)
  const base = shown(primary(list), k, pixels)
  const view = list.map((a) => ({ ...a, t: tools.draft?.get(a.id) ?? a.t }))
  const value = shown(primary(view), k, pixels)
  const mixed = view.some((a) => Math.abs(shown(a, k, pixels) - value) > 1e-6)
  const [text, edit] = useState<string>()
  const input = useRef<HTMLInputElement>(null)
  const step = (e: { shiftKey: boolean; altKey: boolean }) =>
    e.altKey ? 0.1 : e.shiftKey ? (k === 'rotation' ? 15 : 10) : 1
  const bump = (n: number) => {
    edit(undefined)
    preview()
    const values = fieldValues(list, k, n, pixels)
    apply(values, 'transform', k)
  }
  const valid = (n: number) => {
    if (!Number.isFinite(n) || ((k === 'scaleX' || k === 'scaleY') && (n < 0.1 || n > 2000))) return
    const v = fieldValues(list, k, n, pixels)
    if (list.every((a) => allowed(v.get(a.id)!, a.src))) return v
  }
  const finish = (cancel = false) => {
    if (text === undefined) return
    const values = num.test(text.trim()) ? valid(Number(text)) : undefined
    edit(undefined)
    if (!cancel) {
      if (values) apply(values, 'transform', k)
      else warn('invalidTransform')
    }
    preview()
  }
  const drag = (e: ReactPointer, dial = false) => {
    if (e.button !== 0) return
    e.preventDefault()
    const start = e.clientX,
      r = e.currentTarget.getBoundingClientRect()
    const pivot = { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    let last = angle({ x: e.clientX, y: e.clientY }, pivot),
      rotation = base
    beginDrag(
      e.currentTarget,
      e.pointerId,
      (ev) => {
        if (dial) {
          const next = angle({ x: ev.clientX, y: ev.clientY }, pivot)
          rotation += turn(last, next)
          last = next
          return valid(ev.shiftKey ? Math.round(rotation / 15) * 15 : rotation)
        }
        return valid(base + (ev.clientX - start) * step(ev))
      },
      () => {}
    )
  }
  const wheel = useRef<(e: WheelEvent) => void>(() => {})
  wheel.current = (e) => {
    e.preventDefault()
    e.stopPropagation()
    bump((text && num.test(text) ? Number(text) : base) - Math.sign(e.deltaY) * step(e))
  }
  useEffect(() => {
    const el = input.current!
    const on = (e: WheelEvent) => wheel.current(e)
    el.addEventListener('wheel', on, { passive: false })
    return () => el.removeEventListener('wheel', on)
  }, [])
  const unit =
    k === 'x' || k === 'y' || k === 'anchorX' || k === 'anchorY' || pixels
      ? 'px'
      : k === 'rotation'
        ? '°'
        : '%'
  return (
    <div className="visualNumber">
      <span data-tip={l(...ui55.transform.uiDragToAdjust)} onPointerDown={(e) => drag(e)}>
        {label}
      </span>
      {k === 'rotation' && (
        <button
          className="rotationDial"
          aria-label={l(...ui55.transform.uiRotationDial)}
          onPointerDown={(e) => drag(e, true)}
        >
          <i style={{ transform: 'rotate(' + value + 'deg)' }} />
        </button>
      )}
      <label>
        <input
          role="spinbutton"
          type="text"
          inputMode="decimal"
          aria-label={label}
          autoComplete="off"
          ref={input}
          data-transform-field={k}
          value={text ?? (mixed ? '' : fmt(value))}
          placeholder={mixed ? l(...ui55.transform.uiMixed) : ''}
          onChange={(e) => {
            const v = e.target.value
            edit(v)
            const next = num.test(v.trim()) ? valid(Number(v)) : undefined
            preview(next)
          }}
          onBlur={() => finish()}
          onDoubleClick={(e) => e.currentTarget.select()}
          onPointerDown={(e) => {
            if (document.activeElement !== e.currentTarget && e.detail === 1 && e.button === 0) {
              const x = e.clientX,
                el = e.currentTarget,
                old = base
              let moved = false
              beginDrag(
                el,
                e.pointerId,
                (ev) => {
                  const dx = ev.clientX - x
                  if (!moved && Math.abs(dx) < 3) return
                  moved = true
                  return valid(old + dx * step(ev))
                },
                () => {
                  if (!moved && el.isConnected) {
                    el.focus()
                    el.select()
                  }
                }
              )
              e.preventDefault()
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'Escape') {
              e.stopPropagation()
              e.preventDefault()
              finish(e.key === 'Escape')
              requestAnimationFrame(() => input.current?.blur())
            }
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault()
              e.stopPropagation()
              bump((text && num.test(text) ? Number(text) : base) + (e.key === 'ArrowUp' ? 1 : -1) * step(e))
            }
          }}
        />
        <small>{unit}</small>
      </label>
      <button
        aria-label={l(...ui55.transform.uiReset) + label}
        data-tip={l(...ui55.transform.uiReset) + label}
        onClick={() =>
          apply(
            map(list, (a) => {
              if (k === 'scaleX' || k === 'scaleY') return { ...a.t, [k]: (Math.sign(a.t[k]) || 1) * 100 }
              return applyValue(a, k, shown({ ...a, t: initialTransform }, k, pixels), pixels, tools.keep)
            }),
            'resetVisual'
          )
        }
      >
        <RotateCcw size={13} />
      </button>
    </div>
  )
}
export function OpacitySlider({ list }: { list: Item[] }) {
  const l = useLabel(),
    draft = useTools((s) => s.draft),
    a = primary(list)
  const dragging = useRef(false)
  return (
    <input
      type="range"
      min="0"
      max="100"
      step=".1"
      aria-label={l(...ui55.transform.uiOpacitySlider)}
      value={(draft?.get(a.id) ?? a.t).opacity}
      onPointerDown={(e) => {
        e.preventDefault()
        const rect = e.currentTarget.getBoundingClientRect()
        const calc = (x: number) =>
          fieldValues(
            list,
            'opacity',
            Math.max(0, Math.min(100, Math.round((1000 * (x - rect.left)) / rect.width) / 10)),
            false
          )
        dragging.current = true
        beginDrag(
          e.currentTarget,
          e.pointerId,
          (ev) => calc(ev.clientX),
          () => {
            dragging.current = false
          },
          'transform',
          calc(e.clientX)
        )
      }}
      onChange={(e) => {
        if (!dragging.current)
          apply(fieldValues(list, 'opacity', +e.target.value, false), 'transform', 'opacity')
      }}
    />
  )
}
