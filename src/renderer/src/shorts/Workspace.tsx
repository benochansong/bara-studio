import { ui55 } from '../i18n/labels'
import { launchThumbnail } from '../thumbnail/session'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, PanelsTopLeft, Undo2, Redo2 } from 'lucide-react'
import { openProject } from '../features/projects'
import { program } from '../preview/transport'
import { useShorts, type Studio } from './session'
import { Inspector, message } from './Inspector'
import { Monitor } from './Monitor'
import { Source } from './Source'
import './shorts.css'
export function launchShorts() {
  window.dispatchEvent(new Event('bara-shorts'))
}
export function ShortsWorkspace() {
  const [shown, show] = useState(false)
  useEffect(() => {
    function open() {
      program.pause()
      show(true)
    }
    function onKey(e: KeyboardEvent) {
      if (
        e.code === 'KeyS' &&
        e.ctrlKey &&
        e.altKey &&
        e.shiftKey &&
        !e.repeat &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        e.stopPropagation()
        open()
      }
    }
    window.addEventListener('bara-shorts', open)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('bara-shorts', open)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [])
  return shown ? createPortal(<Workspace close={() => show(false)} />, document.body) : null
}
function Dashboard({ s }: { s: Studio }) {
  const { v, c, l, busy } = s
  const [query, filter] = useState(''),
    [sort, order] = useState(false)
  const list = v.candidates
    .map((x, i) => ({ x, i }))
    .filter(({ x }) => (x.title + ' ' + x.description).toLowerCase().includes(query.toLowerCase()))
  if (sort) list.sort((a, b) => b.x.score - a.x.score)
  const mark = (selected: boolean) =>
    s.change({
      candidates: v.candidates.map((x) =>
        list.some((y) => y.x === x) && x.status !== 'Rejected' ? { ...x, selected } : x
      )
    })
  return (
    <fieldset disabled={!!busy} className="ss-dashboard">
      <div className="ss-row">
        <strong>
          {l(...ui55.shorts.ui02Candidates)} · {v.candidates.length} /{' '}
          {v.options.count || l(...ui55.common.uiAuto)}
        </strong>
        <input
          placeholder={l(...ui55.common.uiSearch)}
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
        <button aria-pressed={sort} onClick={() => order(!sort)}>
          {l(...ui55.shorts.uiScore)}
        </button>
        <button disabled={!list.length} onClick={() => void s.validate()}>
          {l(...ui55.shorts.uiCheckSelected)}
        </button>
        <button
          onClick={() =>
            s.change({ candidates: v.candidates.map((x) => ({ ...x, selected: x.status === 'Approved' })) })
          }
        >
          {l(...ui55.shorts.uiApproved)}
        </button>
        {v.jobs.some((j) => j.value.state === 'Completed') && (
          <button
            data-testid="ss-covers"
            onClick={() => {
              s.close()
              launchThumbnail(v.jobs.filter((j) => j.value.state === 'Completed').map((j) => j.value.id))
            }}
          >
            {l(...ui55.shorts.uiMakeCovers)}
          </button>
        )}
        <button onClick={() => mark(true)}>{l(...ui55.common.uiAll)}</button>
        <button onClick={() => mark(false)}>{l(...ui55.shorts.uiNone)}</button>
        {c && (
          <>
            <button onClick={() => s.edit(c, { locked: !c.locked }, false)}>
              {c.locked ? l(...ui55.common.uiUnlock) : l(...ui55.common.uiLock)}
            </button>
            <button onClick={s.clone} disabled={v.candidates.length === 60}>
              {l(...ui55.common.uiDuplicate)}
            </button>
            <button
              disabled={c.locked}
              onClick={() =>
                s.edit(
                  c,
                  {
                    status: c.status === 'Rejected' ? 'Pending' : 'Rejected',
                    selected: c.status === 'Rejected'
                  },
                  false
                )
              }
            >
              {c.status === 'Rejected' ? l(...ui55.common.uiRestore2) : l(...ui55.shorts.uiReject)}
            </button>
            <button
              disabled={c.status === 'Rejected'}
              onClick={() => s.edit(c, { status: 'Approved', selected: true }, false)}
            >
              {l(...ui55.common.uiApprove)}
            </button>
          </>
        )}
      </div>
      <div className="ss-list">
        {list.map(({ x, i }) => {
          const j = v.jobs.find((y) => y.candidateId === x.id)?.value
          return (
            <article key={x.id} className={v.selected === i ? 'current' : ''} data-testid="ss-candidate">
              <input
                type="checkbox"
                checked={x.selected}
                disabled={x.status === 'Rejected'}
                onChange={(e) => s.edit(x, { selected: e.target.checked }, false)}
              />
              <button onClick={() => s.change({ selected: i }, false)}>
                <b>
                  {i + 1} · {x.title}
                </b>
                <small>
                  {x.score}
                  {l(...ui55.shorts.uiPts)} · {(x.options ?? s.o).duration}s · {x.segments[0].from} →{' '}
                  {x.segments.at(-1)!.to} {x.locked ? '🔒' : ''}
                </small>
                {s.reviewed[x.id] && (
                  <small>
                    {s.reviewed[x.id] === 'ok' ? l(...ui55.shorts.uiChecked) : message(l, s.reviewed[x.id])}
                  </small>
                )}
                <small>
                  {j
                    ? message(l, j.state) +
                      ' ' +
                      Math.round(j.progress * 100) +
                      '% ' +
                      (j.error ? message(l, j.error) : '')
                    : x.status === 'Pending'
                      ? l(...ui55.common.uiPending)
                      : x.status === 'Rejected'
                        ? l(...ui55.shorts.uiRejected)
                        : l(...ui55.common.uiApproved2)}
                </small>
              </button>
              {j?.state === 'Completed' && (
                <button data-testid="ss-output" title={j.outputs.join('\n')} onClick={() => s.reveal(j.id)}>
                  ↗
                </button>
              )}
            </article>
          )
        })}
        {!list.length && <p>{l(...ui55.shorts.uiChooseASourceAndAnalyzeTo)}</p>}
      </div>
    </fieldset>
  )
}
function Workspace({ close }: { close: () => void }) {
  const s = useShorts(close),
    { l, v, busy, err, preview } = s
  const dialog = useRef<HTMLDialogElement>(null),
    right = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    return () => d.close()
  }, [])
  const notice =
    err || (s.stale && v.candidates.length && 'stale') || preview?.error || preview?.quality?.errors[0]
  const marks = program.get()
  const selected = v.candidates.filter((x) => x.selected).length
  return (
    <dialog
      ref={dialog}
      data-testid="ss"
      className="ss"
      onKeyDown={(e) => {
        e.stopPropagation()
        if (
          e.ctrlKey &&
          !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName) &&
          ['KeyZ', 'KeyY'].includes(e.code)
        ) {
          e.preventDefault()
          s.undo(e.code === 'KeyY' || e.shiftKey)
        }
      }}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <header className="ss-row">
        <PanelsTopLeft size={19} />
        <strong>{l(...ui55.common.uiShortsStudio)}</strong>
        <button disabled={!!busy} onClick={() => void s.media()}>
          {l(...ui55.shorts.uiImportVideo)}
        </button>
        <button
          disabled={!!busy}
          onClick={() => {
            close()
            void openProject()
          }}
        >
          {l(...ui55.shorts.uiOpenProject)}
        </button>
        <button
          disabled={!!busy || marks.inFrame === null || marks.outFrame === null}
          onClick={() =>
            void s.search(false, { asset: '', mode: 'Manual', from: marks.inFrame!, to: marks.outFrame! })
          }
        >
          {l(...ui55.shorts.uiFromInOut)}
        </button>
        <button
          onClick={() => {
            const d = right.current?.querySelector<HTMLDetailsElement>('[data-export]')
            if (d) {
              d.open = true
              d.scrollIntoView()
            }
          }}
        >
          {l(...ui55.shorts.uiSettings)}
        </button>
        <button
          aria-label={l(...ui55.common.uiUndo)}
          disabled={!!busy || !s.canUndo}
          onClick={() => s.undo()}
        >
          <Undo2 size={15} />
        </button>
        <button
          aria-label={l(...ui55.common.uiRedo)}
          disabled={!!busy || !s.canRedo}
          onClick={() => s.undo(true)}
        >
          <Redo2 size={15} />
        </button>
        <span style={{ flex: 1 }} />
        <button data-testid="ss-insert" disabled={!!busy || !selected} onClick={() => void s.batch(true)}>
          {l(...ui55.shorts.uiGenerateSequences)}
        </button>
        <button
          data-testid="ss-export"
          className="ss-blue"
          disabled={!!busy || !selected}
          onClick={() => void s.batch()}
        >
          {l(...ui55.shorts.uiBatchExport)} · {selected}
        </button>
        <button
          data-testid="ss-close"
          disabled={!!busy}
          aria-label={l(...ui55.common.uiClose)}
          onClick={close}
        >
          <X size={17} />
        </button>
      </header>
      <div className="ss-body">
        <aside>
          <Source s={s} />
        </aside>
        <Monitor s={s} />
        <div className="ss-right" ref={right}>
          <Inspector s={s} />
        </div>
      </div>
      <div className="ss-row ss-alert" role="status">
        {busy && (
          <>
            <strong>
              {busy === 'export' ? l(...ui55.common.uiProductionQueue) : l(...ui55.shorts.uiProcessing)}
            </strong>
            {busy === 'analyze' && <progress value={s.progress} max="1" />}
            {busy === 'export' && (
              <>
                <button onClick={() => s.stop(true, true)}>{l(...ui55.common.uiPause2)}</button>
                <button onClick={() => s.stop(false)}>{l(...ui55.shorts.uiSkipItem)}</button>
              </>
            )}
            {['export', 'analyze', 'insert'].includes(busy) && (
              <button data-testid="ss-cancel" onClick={() => s.stop()}>
                {l(...ui55.shorts.uiStopAll)}
              </button>
            )}
          </>
        )}
        {notice ? (
          <span data-testid="ss-error">{message(l, notice)}</span>
        ) : s.report ? (
          <small data-testid="ss-report">{s.report}</small>
        ) : (
          <small>
            {preview?.quality?.warnings.map((x) => message(l, x)).join('  ·  ') ||
              l(...ui55.shorts.uiCheckRightsSourceContextAndFraming)}
          </small>
        )}
        {v.candidates.length > 0 && v.candidates.length < (v.options.count || 1) && (
          <small>{l(...ui55.shorts.uiFewerCandidatesAfterDurationContextAnd)}</small>
        )}
      </div>
      <Dashboard s={s} />
    </dialog>
  )
}
