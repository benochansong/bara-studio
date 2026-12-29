import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { RhythmLink } from '../rhythm/Workspace'
import { RankingLink } from '../ranking/Workspace'
import { DataLink } from '../visualization/Workspace'
import { createPortal } from 'react-dom'
import { useEffect, useRef, useState } from 'react'
import { Layers3, Undo2, Redo2, X, Check, Download } from 'lucide-react'
import { useLabel } from '../components/engine/state'
import { useComposer } from './session'
import { Library } from './Library'
import { Stage } from './Stage'
import { Inspector } from './Inspector'
import { Timeline } from './Timeline'
import { Review } from './Review'
import { tr } from './labels'
import './composer.css'
export const openGraphics = (id?: string) =>
  window.dispatchEvent(new CustomEvent('bara-graphic', { detail: id }))
export function GraphicLink({ id }: { id?: string }) {
  const l = useLabel()
  return (
    <>
      <RhythmLink />
      <RankingLink />
      <DataLink id={id} />
      <button data-testid="gc-open" onClick={() => openGraphics(id)}>
        <Layers3 size={14} /> {l(...ui55.graphics.uiGraphicComposer)}
      </button>
    </>
  )
}
export function Graphics() {
  const [active, show] = useState<{ id?: string }>()
  useEffect(() => {
    const open = (e: Event) => show({ id: (e as CustomEvent<string>).detail ?? undefined })
    const keyboard = (e: KeyboardEvent) => {
      if (
        e.code === 'KeyG' &&
        e.ctrlKey &&
        e.shiftKey &&
        e.altKey &&
        !e.repeat &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        e.stopPropagation()
        show({})
      }
    }
    window.addEventListener('bara-graphic', open)
    window.addEventListener('keydown', keyboard, true)
    return () => {
      window.removeEventListener('bara-graphic', open)
      window.removeEventListener('keydown', keyboard, true)
    }
  }, [])
  return active
    ? createPortal(<Workspace initial={active.id} close={() => show(undefined)} />, document.body)
    : null
}
function Workspace({ initial, close }: { initial?: string; close: () => void }) {
  const uiText55 = useLocaleText()

  const s = useComposer(initial),
    ref = useRef<HTMLDialogElement>(null),
    { l, ko, d, change } = s
  const [format, as] = useState<'png' | 'svg' | 'sequence' | 'mov'>('png')
  useEffect(() => {
    const dlg = ref.current!
    dlg.showModal()
    return () => dlg.close()
  }, [])
  function exit() {
    if (
      !(s.dirty || s.busy || s.plans.length) ||
      window.confirm(l(...ui55.graphics.uiDiscardOutstandingDrafts))
    )
      close()
  }
  return (
    <dialog
      ref={ref}
      data-testid="gc"
      className="gc"
      onCancel={(e) => {
        e.preventDefault()
        exit()
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if ((e.target as Element).closest('input,textarea,select')) return
        if (e.ctrlKey) {
          const key = e.key.toLowerCase()
          if (key === 'z' || key === 'y') {
            e.preventDefault()
            s.undo(key === 'y' || e.shiftKey)
          }
          if (['c', 'v', 'd'].includes(key)) {
            e.preventDefault()
            s.edit(key === 'c' ? 'copy' : key === 'd' ? 'duplicate' : 'paste')
          }
        }
        if (e.key === 'Delete') s.edit('remove')
      }}
    >
      <header className="gc-row">
        <Layers3 size={19} />
        <strong>{l(...ui55.graphics.uiGraphicComposer)}</strong>
        <select
          data-testid="gc-shot"
          value={s.r?.c.id ?? ''}
          onChange={(e) => {
            if (!s.dirty || window.confirm(l(...ui55.graphics.uiDiscardThisDraft)))
              s.switchRow(e.target.value)
          }}
        >
          {!s.a.rows.length && <option>{l(...ui55.graphics.uiTransparentCanvas)}</option>}
          {s.a.rows.map((r) => (
            <option key={r.c.id} value={r.c.id}>
              {r.index + 1} · {r.c.name}
            </option>
          ))}
        </select>
        <button title={l(...ui55.common.uiUndo)} onClick={() => s.undo()}>
          <Undo2 size={14} />
        </button>
        <button title={l(...ui55.common.uiRedo)} onClick={() => s.undo(true)}>
          <Redo2 size={14} />
        </button>
        <button aria-pressed={s.review} data-testid="gc-review" onClick={() => s.reviewAs(!s.review)}>
          {s.review ? l(...ui55.common.uiEdit) : l(...ui55.graphics.uiDirector)}
        </button>
        {!s.review && (
          <>
            <select value={format} onChange={(e) => as(e.target.value as typeof format)}>
              <option value="png">PNG</option>
              <option value="sequence">{l(...ui55.common.uiPngSequence)}</option>
              <option value="svg">SVG</option>
              <option value="mov">ProRes 4444</option>
            </select>
            <button
              data-testid="gc-export"
              title={l(...ui55.graphics.uiTransparentExport)}
              onClick={() => s.file({ op: 'render', doc: d, n: s.n, format })}
            >
              <Download size={14} />
            </button>
            {!s.locked && (
              <button
                data-testid="gc-apply"
                className="gc-primary"
                disabled={s.stale || s.busy}
                onClick={() => s.apply()}
              >
                <Check size={14} />
                {l(...ui55.common.uiApplyToTimeline)}
              </button>
            )}
            {s.saved?.locked && <button onClick={s.unlock}>{l(...ui55.common.uiUnlock)}</button>}
          </>
        )}
        <button aria-label={uiText55('close')} data-testid="gc-close" onClick={exit}>
          <X size={16} />
        </button>
      </header>
      {!s.review ? (
        <>
          <Library s={s} />
          <Stage s={s} />
          <Inspector s={s} />
          <Timeline s={s} />
        </>
      ) : (
        <Review s={s} />
      )}
      <div className="gc-row gc-status">
        <span data-testid="gc-status">
          {s.message ||
            s.warnings.map((k) => tr(ko, k)).join(' · ') ||
            l(...ui55.graphics.uiNoSampledConflicts)}
        </span>
        {s.stale && <button onClick={s.recheck}>{l(...ui55.graphics.uiRecheckRevision)}</button>}
        {!s.review && (
          <>
            {s.link && (
              <button
                disabled={s.locked}
                onClick={() => {
                  s.list(
                    s.plans.map((q) =>
                      q.document.id === s.link
                        ? {
                            ...q,
                            document: d,
                            warnings: s.warnings,
                            status: 'Pending',
                            source: s.dirty ? 'Review' : q.source
                          }
                        : q
                    )
                  )
                  s.reviewAs(true)
                }}
              >
                {l(...ui55.graphics.uiReturnToReview)}
              </button>
            )}
            <label>
              <input
                type="checkbox"
                disabled={s.locked}
                checked={d.locked}
                onChange={() => change({ ...d, locked: !d.locked })}
              />
              {l(...ui55.graphics.uiLockOnApply)}
            </label>
            <label>
              <input
                type="checkbox"
                checked={d.reduce}
                onChange={() => change({ ...d, reduce: !d.reduce })}
              />
              {l(...ui55.graphics.uiReduceMotion)}
            </label>
            <button onClick={s.position}>{l(...ui55.graphics.uiAutoLayout)}</button>
            <span>
              {d.width} × {d.height} · {d.fps.toFixed(2)} fps
            </span>
          </>
        )}
      </div>
    </dialog>
  )
}
