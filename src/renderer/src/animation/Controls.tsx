import { ui55 } from '../i18n/labels'
import { useRef } from 'react'
import { Timer, ChevronLeft, ChevronRight, Diamond, ChartSpline } from 'lucide-react'
import { get, type Field } from '../../../shared/animation/model'
import { watch } from '../../../shared/animation/commands'
import { program } from '../preview/transport'
import type { Visual } from '../transform/state'
import { useLabel } from '../components/engine/state'
import { useSelectionStore } from '../stores/editor'
import { useMotion, toggleView, commit, jump, set, local } from './state'
import './motion.css'
export const captions = {
  x: ['Position X', '위치 X'],
  y: ['Position Y', '위치 Y'],
  scaleX: ['Scale X', '크기 X'],
  scaleY: ['Scale Y', '크기 Y'],
  rotation: ['Rotation', '회전'],
  anchorX: ['Anchor X', '기준점 X'],
  anchorY: ['Anchor Y', '기준점 Y'],
  opacity: ['Opacity', '불투명도'],
  left: ['Crop left', '왼쪽 자르기'],
  right: ['Crop right', '오른쪽 자르기'],
  top: ['Crop top', '위 자르기'],
  bottom: ['Crop bottom', '아래 자르기'],
  flipX: ['Flip H', '좌우 반전'],
  flipY: ['Flip V', '상하 반전']
} as const
export function MotionTabs() {
  const l = useLabel(),
    view = useMotion((s) => s.view),
    id = useSelectionStore((s) => s.clipId)
  return (
    <div className="motionTab">
      {(['lanes', 'graph'] as const).map((mode, i) => {
        const name = i ? l(...ui55.animation.uiGraphEditor) : l(...ui55.animation.uiKeyframeTimeline)
        return (
          <button
            key={mode}
            disabled={!id && view !== mode}
            aria-label={name}
            data-tip={name}
            aria-pressed={view === mode}
            onClick={() => (view === mode ? set({ view: 'closed' }) : toggleView(mode))}
          >
            {i ? <ChartSpline size={15} /> : <Diamond size={15} />}
          </button>
        )
      })}
    </div>
  )
}
export function Control({ v, paths, title }: { v: Visual; paths: Field[]; title?: string }) {
  const l = useLabel()
  const dialog = useRef<HTMLDialogElement>(null)
  const a = v.clip.animation,
    n = program.use((s) => s.frame) - v.clip.startFrame
  const enabled = paths.every((f) => get(a, f)?.enabled)
  const filled = paths.every((f) => get(a, f)?.keys.some((k) => k.frame === n))
  const apply = (op: Parameters<typeof watch>[3]) => {
    dialog.current?.close()
    if (commit([v], () => new Map([[v.id, watch(v.clip, local(v), paths, op, v.src)]]))) {
      set({ field: paths[0], ids: [], ...(op === 'on' ? { view: 'lanes' as const } : {}) })
    }
  }
  const name = title ?? l(captions[paths[0]][0], captions[paths[0]][1])
  const watchName =
    (enabled ? l(...ui55.animation.uiDisableAnimation) : l(...ui55.animation.uiEnableAnimation)) +
    ' · ' +
    name
  const keyName =
    (filled ? l(...ui55.animation.uiRemoveKeyframe) : l(...ui55.animation.uiAddKeyframe)) + ' · ' + name
  return (
    <div className="motionControl" data-paths={paths.join(' ')}>
      <button
        aria-label={watchName}
        title={watchName}
        aria-pressed={enabled}
        onClick={() => {
          program.pause()
          if (enabled) dialog.current?.showModal()
          else apply('on')
        }}
      >
        <Timer size={14} />
      </button>
      {title && <strong>{title}</strong>}
      <button title={l(...ui55.animation.uiPreviousKeyframe)} onClick={() => jump(v, 'prev', paths)}>
        <ChevronLeft size={13} />
      </button>
      <button
        aria-label={keyName}
        title={keyName}
        disabled={!enabled}
        aria-pressed={filled && enabled}
        onClick={() => apply('toggle')}
      >
        <Diamond size={12} fill={filled && enabled ? 'currentColor' : 'none'} />
      </button>
      <button title={l(...ui55.animation.uiNextKeyframe)} onClick={() => jump(v, 'next', paths)}>
        <ChevronRight size={13} />
      </button>
      {title && (
        <button
          title={l(...ui55.animation.uiAnimationOptions)}
          onClick={() => set({ view: 'graph', field: paths[0], only: true })}
        >
          <ChartSpline size={14} />
        </button>
      )}
      <dialog ref={dialog} className="motionPrompt">
        <b>{name}</b>
        <button onClick={() => apply('off')}>{l(...ui55.animation.uiDisableAndKeepKeyframes)}</button>
        <button onClick={() => apply('remove')}>
          {l(...ui55.animation.uiRemoveKeyframesAndKeepCurrentValue)}
        </button>
        <button onClick={() => dialog.current?.close()}>{l(...ui55.common.uiCancel)}</button>
      </dialog>
    </div>
  )
}
