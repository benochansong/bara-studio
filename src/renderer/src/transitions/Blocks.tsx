import { useMemo, type PointerEvent } from 'react'
import { active, type TimelineTrack } from '../../../shared/project'
import type { Transition } from '../../../shared/transitions/model'
import { settings, labels } from '../../../shared/transitions/registry'
import { cuts, keyOf, measure } from '../../../shared/transitions/timing'
import { useLabel } from '../components/engine/state'
import { useProjectStore } from '../stores/editor'
import { clear, get, set, useFX, draft, selectCut, resize, apply, problem } from './state'
import s from './transition.module.css'
export function FXBlocks({
  track,
  px,
  first,
  last
}: {
  track: TimelineTrack
  px: number
  first: number
  last: number
}) {
  const l = useLabel(),
    p = useProjectStore((s) => s.project),
    { key, over, drag, preview, open } = useFX()
  const seq = active(p),
    points = useMemo(() => cuts(seq, true).filter((c) => c.track.id === track.id), [seq, track])
  const lookup = new Map(points.map((c) => [c.key, c]))
  function grip(e: PointerEvent, t: Transition, sign: number) {
    e.stopPropagation()
    e.preventDefault()
    if (track.locked || t.locked) return
    const c = lookup.get(keyOf(t))!
    selectCut(c)
    const start = e.clientX,
      ctrl = new AbortController(),
      opts = { signal: ctrl.signal }
    const move = (ev: globalThis.PointerEvent) => resize(t, Math.round((sign * (ev.clientX - start)) / px))
    const cancel = () => {
      ctrl.abort()
      clear()
    }
    window.addEventListener('pointermove', move, opts)
    window.addEventListener('pointercancel', cancel, opts)
    window.addEventListener('blur', cancel, opts)
    window.addEventListener(
      'keydown',
      (ev) => {
        if (ev.key === 'Escape') cancel()
      },
      opts
    )
    window.addEventListener(
      'pointerup',
      () => {
        ctrl.abort()
        if (get().preview) apply()
      },
      opts
    )
  }
  const list = active(preview ?? p).transitions ?? []
  return (
    <>
      {list.map((t) => {
        if (t.trackId !== track.id || t.endFrame * px < first || t.startFrame * px > last) return null
        const c = lookup.get(keyOf(t))
        if (!c) return null
        const name = l(labels[t.presetId - 1][0], labels[t.presetId - 1][1]),
          text =
            (t.locked ? '▣ ' : '') +
            (t.hold ? '⚠ ' : '') +
            name +
            ' · ' +
            t.durationFrames +
            'f · ' +
            l('Center|Start|End', '중앙|시작|끝').split('|')[['center', 'start', 'end'].indexOf(t.alignment)]
        return (
          <button
            className={s.block}
            key={t.id}
            data-transition={t.presetId}
            data-fx-frame={t.cutFrame}
            style={{
              left: t.startFrame * px,
              width: Math.max(7, t.durationFrames * px),
              opacity: t.enabled ? 1 : 0.55
            }}
            title={text}
            aria-label={text}
            aria-pressed={open && keyOf(t) === key}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              if (!(e.target as Element).closest('i')) selectCut(c)
            }}
            draggable={!track.locked && !t.locked}
            onDragStart={(e) => {
              e.dataTransfer.setData('application/x-bara-transition', t.id)
              set({ drag: { recipe: settings(t), move: t.id } })
            }}
            onDragEnd={() => set({ drag: undefined, over: '' })}
          >
            <i onPointerDown={(e) => grip(e, t, -1)} />
            <span>{text}</span>
            <i onPointerDown={(e) => grip(e, t, 1)} />
          </button>
        )
      })}
      {drag && (
        <div
          className={s.drop}
          onDragOver={(e) => {
            e.preventDefault()
            e.stopPropagation()
            set({ over: '' })
          }}
          onDrop={(e) => {
            e.preventDefault()
            e.stopPropagation()
            set({ open: true, drag: undefined })
            problem('transitionRange')
          }}
        >
          {points
            .filter(
              (c) =>
                c.frame * px >= first - 25 &&
                c.frame * px <= last + 25 &&
                (drag.recipe.presetId === 9
                  ? !c.out
                  : drag.recipe.presetId === 10
                    ? !c.into
                    : c.into && c.out)
            )
            .map((c) => {
              const ok =
                !track.locked &&
                c.out?.enabled !== false &&
                c.into?.enabled !== false &&
                (!drag.move || !list.some((t) => keyOf(t) === c.key && t.id !== drag.move)) &&
                measure(
                  p,
                  c,
                  drag.recipe,
                  list.filter((t) => t.id !== drag.move)
                ).duration > 0 &&
                !list.find((t) => keyOf(t) === c.key)?.locked
              return (
                <div
                  key={c.key}
                  style={{ left: c.frame * px - 11 }}
                  data-fx-target={c.frame}
                  data-valid={ok}
                  data-active={over === c.key}
                  onDragOver={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    if (over !== c.key) set({ over: c.key })
                  }}
                  onDrop={(e) => {
                    e.stopPropagation()
                    e.preventDefault()
                    selectCut(c)
                    draft(c, drag.recipe, drag.move, true)
                    set({ drag: undefined, over: '' })
                  }}
                />
              )
            })}
        </div>
      )}
    </>
  )
}
