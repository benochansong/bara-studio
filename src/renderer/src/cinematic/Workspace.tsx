import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Camera, Undo2, Redo2, X } from 'lucide-react'
import { useLabel } from '../components/engine/state'
import { useSession } from './session'
import { Monitor } from './Monitor'
import { Library } from './Library'
import { Inspector } from './Inspector'
import { Timeline } from './Timeline'
import './cinematic.css'
type Version = import('../../../shared/director/model').Version
export function CameraLink({ id, version }: { id?: string; version?: Version }) {
  const l = useLabel(),
    [show, open] = useState(false)
  return (
    <>
      <button data-testid="cc-open" onClick={() => open(true)}>
        <Camera size={14} /> {l(...ui55.cinematic.uiCameraDirector)}
      </button>
      {show &&
        createPortal(<Workspace version={version} initial={id} close={() => open(false)} />, document.body)}
    </>
  )
}
function Workspace({ initial, close, version }: { initial?: string; close: () => void; version?: Version }) {
  const uiText55 = useLocaleText()

  const ref = useRef<HTMLDialogElement>(null),
    s = useSession(initial, version)
  const { l, a, r, q, job, locked, k, plans } = s,
    approved = [...plans.values()].filter((x) => x.status === 'Approved')
  const [gpu] = useState(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  })
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  function exit() {
    if (!plans.size || window.confirm(l(...ui55.cinematic.uiCloseAndDiscardRemainingDrafts))) close()
  }
  const invalid = q?.warnings.some((w) => w.severity === 'Error')
  return (
    <dialog
      className="cc"
      data-testid="cc"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        exit()
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.ctrlKey && e.key.toLowerCase() === 'z' && !job) {
          e.preventDefault()
          s.undo(e.shiftKey)
        }
      }}
    >
      <header className="cc-bar">
        <Camera />
        <strong>{l(...ui55.cinematic.uiCameraDirector)}</strong>
        <span> / </span>
        {r && (
          <select data-testid="cc-select" value={s.index} onChange={(e) => s.select(+e.target.value)}>
            {a.rows.map((y) => (
              <option key={y.c.id} value={y.index}>
                {y.index + 1} · {y.c.name}
              </option>
            ))}
          </select>
        )}
        <button
          aria-label={uiText55('undo')}
          disabled={!s.past.current.length || !!job}
          onClick={() => s.undo()}
        >
          <Undo2 />
        </button>
        <button
          aria-label={uiText55('redo')}
          disabled={!s.future.current.length || !!job}
          onClick={() => s.undo(true)}
        >
          <Redo2 />
        </button>
        <span className="cc-fill" />
        <span>CPU · WebGL 2 {gpu ? '✓' : '—'}</span>
        <button aria-label={uiText55('close')} data-testid="cc-close" onClick={exit}>
          <X />
        </button>
      </header>
      {r ? (
        <>
          <Library s={s} />
          <main>
            <div className="cc-bar">
              <button data-testid="cc-analyze" disabled={locked} onClick={s.analyze}>
                {l(...ui55.common.uiAnalyzeScene)}
              </button>
              <button
                disabled={locked}
                onClick={() => s.change({}, s.subjects, s.dir?.route ?? (s.k.mode === 'Manual' ? 0 : 3))}
              >
                {l(...ui55.cinematic.uiGenerate)}
              </button>
              {r.c.camera?.locked && !r.protectedScene && r.c.camera.direction ? (
                <button onClick={s.unlock}>{l(...ui55.cinematic.uiUnlockSavedPath)}</button>
              ) : (
                r.c.camera?.direction &&
                !q && (
                  <button disabled={!!job} onClick={() => s.load(r)}>
                    {l(...ui55.cinematic.uiEditSaved)}
                  </button>
                )
              )}
              <button disabled={!!job || k.mode === 'Manual'} data-testid="cc-all" onClick={() => s.all()}>
                {l(...ui55.common.uiAnalyzeAll)}
              </button>
              {s.selected.length > 0 && (
                <button disabled={!!job || k.mode === 'Manual'} onClick={() => s.all(false, true)}>
                  {l(...ui55.cinematic.uiSelection)}
                </button>
              )}
              {plans.size > 0 && plans.size < a.rows.length && (
                <button disabled={!!job || k.mode === 'Manual'} onClick={() => s.all(true)}>
                  {l(...ui55.cinematic.uiResume)}
                </button>
              )}
              <button disabled={!!job || (!q && !r.c.camera?.direction)} onClick={s.reset}>
                {l(...ui55.common.uiReset)}
              </button>
            </div>
            <Monitor s={s} />
            <div className="cc-bar cc-status" data-testid="cc-message">
              {job ? (
                <>
                  <progress value={job.progress} max={1} />
                  {Math.round(job.progress * 100)}% · ~{job.eta}s{' '}
                  <button onClick={() => s.cancel.current?.abort()}>{l(...ui55.common.uiCancel)}</button>
                </>
              ) : (
                s.message ||
                (r.missing
                  ? l(...ui55.cinematic.uiMediaMissing)
                  : r.locked
                    ? l(...ui55.common.uiLocked)
                    : r.protected && !r.c.camera?.direction
                      ? l(...ui55.cinematic.uiManualCameraOrTransformProtected)
                      : s.changed
                        ? l(...ui55.cinematic.uiNewSequenceOnApply)
                        : l(...ui55.cinematic.uiShotPreviewCheckFinalCompositeIn))
              )}
            </div>
            <div className="cc-bar">
              <button
                data-testid="cc-approve"
                disabled={!q || invalid || !!job}
                aria-pressed={q?.status === 'Approved'}
                onClick={() => q && s.put({ ...q, status: 'Approved' })}
              >
                {l(...ui55.common.uiApprove)}
              </button>
              <button
                disabled={!q || !!job}
                aria-pressed={q?.status === 'Rejected'}
                onClick={() => q && s.put({ ...q, status: 'Rejected' })}
              >
                {l(...ui55.common.uiReject)}
              </button>
              <span className="cc-fill" />
              <button
                disabled={!!job || !plans.size || k.mode === 'Suggestion'}
                onClick={() =>
                  s.record(
                    new Map(
                      [...plans].map(([id, v]) => [
                        id,
                        v.status === 'Rejected' || v.warnings.some((w) => w.severity !== 'Info')
                          ? v
                          : { ...v, status: 'Approved' }
                      ])
                    )
                  )
                }
              >
                {l(...ui55.cinematic.uiApproveSafe)}
              </button>
              <button
                data-testid="cc-apply"
                disabled={!!job || !q || q.status !== 'Approved' || invalid}
                onClick={() => q && s.accept([q])}
              >
                {l(...ui55.common.uiApplySelected)}
              </button>
              <button
                data-testid="cc-commit"
                className="cc-apply"
                disabled={!!job || !approved.length}
                onClick={() => s.accept(approved)}
              >
                {l(...ui55.common.uiApplyApproved)} · {approved.length}
              </button>
            </div>
          </main>
          <Inspector s={s} />
          <Timeline s={s} />
        </>
      ) : (
        <p>{l(...ui55.cinematic.uiPlaceAnImageOrVideoOn)}</p>
      )}
    </dialog>
  )
}
