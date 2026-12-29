import { ui55 } from '../i18n/labels'
import { memo, useState, useRef, useEffect } from 'react'
import { Lock, Unlock, RotateCcw, ChevronRight, ChevronLeft } from 'lucide-react'
import { useLabel } from '../components/engine/state'
import { gainToDb } from '../../../shared/audio/dsp'
import { marks, decibels, position, stepped } from '../../../shared/mixer/meter'
import { limits, type Channel, type Board } from '../../../shared/mixer/schema'
import { reset } from '../../../shared/mixer/plan'
import { evaluate } from '../../../shared/mixer/engine'
import { valueOf } from '../../../shared/mixer/automation'
import { useAudio } from '../audio/playback'
import { get, set, useMixer } from './session'
import { adjust, cancel, choose, flip, patch } from './actions'
import { useProjectStore } from '../stores/editor'
import { sequenceSettings } from '../../../shared/project'
import css from './Mixer.module.css'
export type Props = { b: Board; c: Channel }
export function nameOf(c: Channel, l: ReturnType<typeof useLabel>) {
  const labels = ['narration', 'music', 'soundEffects', 'ambience', 'Master']
  const i = labels.indexOf(c.name)
  return i < 0 ? c.name : l(...ui55.mixer.uiNarrationBackgroundMusicSoundEffectsAmbient).split(',')[i]
}
export const db = (v: number) => (v > 0 ? gainToDb(v).toFixed(1) : '−∞')
export function NumberField({
  value,
  on,
  min,
  max,
  label,
  id,
  disabled
}: {
  value: number
  on: (v: number) => void
  min: number
  max: number
  label: string
  id?: string
  disabled?: boolean
}) {
  const [text, edit] = useState<string>()
  return (
    <input
      id={id}
      disabled={disabled}
      type="number"
      step="any"
      aria-label={label}
      min={min}
      max={max}
      value={text ?? Number(value.toFixed(3))}
      onChange={(e) => edit(e.target.value)}
      onBlur={() => {
        if (text && Number.isFinite(+text)) on(Math.max(min, Math.min(max, +text)))
        edit(undefined)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') edit(undefined)
      }}
    />
  )
}
export function Param({ c, path, label, id }: { c: Channel; path: string; label: string; id?: string }) {
  const [lo, hi] = limits(path, c),
    value = valueOf(c, path)
  return (
    <label>
      {label}
      <NumberField
        id={id}
        label={label}
        min={lo}
        max={hi}
        value={value}
        disabled={c.locked}
        on={(v) => adjust(c, path, v, true)}
      />
    </label>
  )
}
function Level({ id }: { id: string }) {
  const l = useLabel()
  const frame = useAudio((s) => s.meters?.channels?.[id])
  const [levels, show] = useState([-120, -120, -120, -120, -120, -120])
  const reset = useMixer((s) => s.reset)
  const at = useRef([0, 0])
  useEffect(() => {
    show(Array(6).fill(-120))
    at.current = [0, 0]
  }, [reset])
  useEffect(() => {
    const update = () =>
      show((old) => {
        const { hold, decay } = get()
        if (!frame && old.every((v) => v <= -120)) return old
        const values = [frame?.left, frame?.right, frame?.rmsL, frame?.rmsR, frame?.left, frame?.right]
        return values.map((v, i) => {
          const next = gainToDb(v ?? 0)
          if (i >= 4) {
            if (next >= old[i]) at.current[i - 4] = performance.now()
            else if (performance.now() - at.current[i - 4] < hold * 1000) return old[i]
          }
          return Math.max(-120, next, old[i] - decay / 10)
        })
      })
    update()
    const t = window.setInterval(update, 100)
    return () => clearInterval(t)
  }, [frame])
  const range = useMixer((s) => s.range),
    pct = (v: number) => Math.min(100, Math.max(0, 100 * (1 + v / range))) + '%'
  const peak = Math.max(...levels)
  return (
    <button
      className={css.meters}
      onClick={() => set({ reset: get().reset + 1 })}
      data-peak={peak.toFixed(2)}
      title={l(...ui55.mixer.uiPeakHoldReset)}
    >
      <small style={{ color: peak >= 0 ? '#ff3b30' : '' }}>{peak <= -120 ? '−∞' : peak.toFixed(1)}</small>
      {[0, 1].map((i) => (
        <span key={i}>
          <i style={{ clipPath: 'inset(calc(100% - ' + pct(levels[i]) + ') 0 0 0)' }} />
          <em style={{ bottom: pct(levels[i + 2]) }} />
          <b style={{ bottom: pct(levels[i + 4]) }} />
        </span>
      ))}
    </button>
  )
}
function Fader({ c }: { c: Channel }) {
  const l = useLabel(),
    drag = useRef<{ y: number; db: number } | undefined>(undefined)
  const cursor = useAudio((s) =>
    c.mode !== 'off' && c.lanes.some((l) => l.path === 'fader') ? Math.floor(s.cursor / 4800) * 4800 : -1
  )
  const hz = useProjectStore((s) => sequenceSettings(s.project).sampleRate)
  const v = cursor < 0 ? c.faderDb : evaluate(c, 'fader', cursor, hz, c.faderDb)
  const move = (e: React.PointerEvent<HTMLDivElement>, done = false) => {
    if (!drag.current) return
    const r = e.currentTarget.getBoundingClientRect()
    const next = e.shiftKey
      ? drag.current.db + (drag.current.y - e.clientY) * 0.1
      : decibels((r.bottom - e.clientY) / r.height)
    adjust(c, 'fader', stepped(next, e.shiftKey), done)
    if (done) drag.current = undefined
  }
  const step = (up: boolean, fine: boolean) =>
    adjust(c, 'fader', v < -60 && up ? -60 : stepped(v + (up ? 1 : -1) * (fine ? 0.1 : 0.5), fine), true)
  const slider = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = slider.current!
    function wheel(e: WheelEvent) {
      e.preventDefault()
      step(e.deltaY < 0, e.shiftKey)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  })
  return (
    <div className={css.fader}>
      <div
        ref={slider}
        className={css.rail}
        tabIndex={0}
        role="slider"
        aria-orientation="vertical"
        aria-label={nameOf(c, l) + ' dB'}
        aria-valuenow={v}
        aria-valuemin={-120}
        aria-valuemax={24}
        onPointerDown={(e) => {
          if (c.locked) return
          drag.current = { db: v, y: e.clientY }
          e.currentTarget.setPointerCapture(e.pointerId)
          move(e)
        }}
        onPointerMove={(e) => move(e)}
        onPointerUp={(e) => move(e, true)}
        onPointerCancel={() => {
          drag.current = undefined
          cancel()
        }}
        onDoubleClick={() => adjust(c, 'fader', 0, true)}
        onKeyDown={(e) => {
          if (e.key.startsWith('Arrow')) step(['ArrowUp', 'ArrowRight'].includes(e.key), e.shiftKey)
          else if (e.key === 'Home' || e.key === 'End') adjust(c, 'fader', e.key === 'Home' ? 0 : -120, true)
          else if (e.key === 'Escape') {
            drag.current = undefined
            cancel()
          } else return
          e.stopPropagation()
          e.preventDefault()
        }}
      >
        {marks.slice(0, -1).map((n) => (
          <small key={n} style={{ bottom: position(n) * 100 + '%', color: n === 0 ? 'white' : '' }}>
            {n === -120 ? '−∞' : n > 0 ? '+' + n : n}
          </small>
        ))}
        <strong style={{ bottom: position(v) * 100 + '%' }} />
      </div>
      <Level id={c.id} />
    </div>
  )
}
export function Route({ b, c }: Props) {
  const l = useLabel()
  return c.type === 'master' ? (
    <small>Σ · Stereo L / R</small>
  ) : (
    <select
      disabled={c.locked}
      aria-label={l(...ui55.common.uiOutput)}
      value={c.output!}
      onChange={(e) => patch(c, { output: e.target.value })}
    >
      {b.channels
        .filter((x) => x !== c && x.type !== 'track')
        .map((x) => (
          <option key={x.id} value={x.id}>
            → {nameOf(x, l)}
          </option>
        ))}
    </select>
  )
}
export const Strip = memo(
  function Strip({ b, c, n, selected }: { b: Board; c: Channel; n: string; selected: boolean }) {
    const l = useLabel(),
      master = c.type === 'master',
      fold = useMixer((s) => s.collapsed.includes(c.id))
    const name = nameOf(c, l)
    const tab = (tab: string) => {
      choose(c)
      set({ tab })
    }
    return (
      <section
        data-channel={c.id}
        data-selected={selected}
        data-master={master}
        data-fold={fold}
        style={{ '--stripe': c.color } as React.CSSProperties}
        className={css.strip}
        onPointerDown={(e) => {
          if (!selected || e.ctrlKey) choose(c, e.ctrlKey)
        }}
      >
        <button
          className={css.name}
          title={name}
          onClick={(e) => {
            if (!e.ctrlKey) choose(c)
          }}
          onDoubleClick={() => tab('strip')}
        >
          <b>{n}</b>
          {name}
        </button>
        <div>
          <button
            title={l(...ui55.common.uiLock)}
            aria-pressed={c.locked}
            onClick={() => patch(c, { locked: !c.locked })}
          >
            {c.locked ? <Lock size={13} /> : <Unlock size={13} />}
          </button>
          <button
            title={l(...ui55.mixer.uiResetChannel)}
            disabled={c.locked}
            onClick={() => patch(c, reset(c))}
          >
            <RotateCcw size={13} />
          </button>
          <button
            title={l(...ui55.mixer.uiFold)}
            onClick={() =>
              set({
                collapsed: fold ? get().collapsed.filter((x) => x !== c.id) : [...get().collapsed, c.id]
              })
            }
          >
            {fold ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
          </button>
        </div>
        {!fold && (
          <>
            <Param c={c} path="input" label={l(...ui55.mixer.uiTrim)} />
            <div>
              <button onClick={() => tab('fx')}>FX {c.inserts.length}</button>
              {!master && (
                <button onClick={() => tab('send')}>
                  {l(...ui55.mixer.uiSend)} {c.sends.length}
                </button>
              )}
            </div>
            <label className={css.pan}>
              <i style={{ transform: 'rotate(' + c.pan * 1.35 + 'deg)' }} />
              <input
                type="range"
                min="-100"
                max="100"
                aria-label={l(...ui55.common.uiPan)}
                disabled={c.locked}
                value={c.pan}
                onChange={(e) => adjust(c, 'pan', +e.target.value, !e.currentTarget.matches(':active'))}
                onPointerUp={(e) => adjust(c, 'pan', +e.currentTarget.value, true)}
                onDoubleClick={() => adjust(c, 'pan', 0, true)}
              />
              {c.pan || 'C'}
            </label>
          </>
        )}
        <div>
          <button
            className={css.mute}
            title={l(...ui55.common.uiMute)}
            aria-pressed={c.muted}
            onClick={() => flip(c, 'muted')}
          >
            M
          </button>
          {!master && (
            <button
              className={css.solo}
              title={l(...ui55.mixer.uiSoloAltForExclusive)}
              aria-pressed={c.solo}
              onClick={(e) => flip(c, 'solo', e.altKey)}
            >
              S
            </button>
          )}
        </div>
        <Fader c={c} />
        {!fold && (
          <>
            <Param c={c} path="fader" label="dB" />
            <Route b={b} c={c} />
            <button className={css.mode} onClick={() => tab('auto')}>
              {l(
                c.mode,
                ['끔', '읽기', '쓰기', '터치', '래치'][
                  ['off', 'read', 'write', 'touch', 'latch'].indexOf(c.mode)
                ]
              )}{' '}
              · {c.lanes.length}
            </button>
          </>
        )}
      </section>
    )
  },
  (x, y) =>
    x.c === y.c &&
    x.n === y.n &&
    x.selected === y.selected &&
    x.b.channels.length === y.b.channels.length &&
    x.b.channels.every((c, i) => c.name === y.b.channels[i].name && c.id === y.b.channels[i].id)
)
