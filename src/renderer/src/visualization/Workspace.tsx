import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { createPortal } from 'react-dom'
import { useState, useEffect, useRef } from 'react'
import { ChartColumn, Undo2, Redo2, X, Download, Check } from 'lucide-react'
import { useLabel } from '../components/engine/state'
import { useData, type Session } from './session'
import { populate } from '../../../shared/visualization/compiler'
import { diff } from '../../../shared/visualization/director'
import { kindName } from '../../../shared/visualization/catalog'
import { tr } from '../graphics/labels'
import { Grid } from './Grid'
import { Inspector } from './Inspector'
import { Library } from './Library'
import { Stage } from './Stage'
import { labels } from './labels'
import './workspace.css'
export const openData = (id?: string) => window.dispatchEvent(new CustomEvent('bara-data', { detail: id }))
export function DataLink({ id }: { id?: string }) {
  const l = useLabel()
  return (
    <button data-testid="dv-open" onClick={() => openData(id)}>
      <ChartColumn size={14} /> {l(...ui55.visualization.uiDataVisualization)}
    </button>
  )
}
export function DataWorkspace() {
  const [state, show] = useState<{ id?: string }>()
  useEffect(() => {
    const open = (e: Event) => show({ id: (e as CustomEvent<string>).detail ?? undefined })
    const key = (e: KeyboardEvent) => {
      if (
        e.ctrlKey &&
        e.altKey &&
        e.shiftKey &&
        e.code === 'KeyD' &&
        !e.repeat &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        e.stopPropagation()
        show({})
      }
    }
    window.addEventListener('bara-data', open)
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('bara-data', open)
      window.removeEventListener('keydown', key, true)
    }
  }, [])
  return state ? createPortal(<Workspace id={state.id} close={() => show(undefined)} />, document.body) : null
}
function Bottom({ s }: { s: Session }) {
  const { bottom, l, ko, doc, data, panels, issues, layout } = s
  const difference = s.old && diff(s.old.data, data)
  return (
    <div className="dv-bottom">
      <nav>
        {['Table', 'Layers', 'Checks'].map((t) => (
          <button aria-pressed={bottom === t} key={t} onClick={() => s.expand(t)}>
            {labels(t, ko)}
            {t === 'Checks' ? ' · ' + (issues.length + layout.length) : ''}
          </button>
        ))}
        <span>
          {data.name} · {data.rows.length} × {data.columns.length} · r{data.revision}
        </span>
        {difference && (
          <small>
            {l(...ui55.visualization.uiEditedCells)} {difference.cells} · Δ {difference.rows}
          </small>
        )}
        <span className="dv-grow" />
        {s.linkedPeers.length > 0 && (
          <button onClick={() => s.apply('linked')}>
            {l(...ui55.visualization.uiRefreshLinkedCharts)} ({s.linkedPeers.length})
          </button>
        )}
        {s.old && s.dirty && (
          <button onClick={() => s.replaceData(s.old!.data)}>{l(...ui55.visualization.uiRevertData)}</button>
        )}
      </nav>
      {bottom === 'Table' ? (
        <Grid s={s} />
      ) : bottom === 'Layers' ? (
        <div className="dv-inside">
          <button onClick={() => s.update(populate(doc, panels))}>
            {l(...ui55.visualization.uiDistributePanels)}
          </button>
          {panels.map((c, i) => (
            <div className="dv-row" key={c.id}>
              <button aria-pressed={s.idx === i} onClick={() => s.focus(i)}>
                {kindName(c.kind, ko)} · {c.title}
              </button>
              <span>
                {c.delay} f → {c.span || s.length} f
              </span>
              <button
                disabled={panels.length === 1 || c.locked}
                onClick={() =>
                  s.update(
                    populate(
                      doc,
                      panels.filter((p) => p !== c)
                    )
                  )
                }
              >
                {l(...ui55.common.uiRemove)}
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="dv-inside">
          {issues.map((v, i) => (
            <p key={i} className={v.level === 'Error' ? 'dv-error' : ''}>
              {v.row >= 0 ? 'R' + (v.row + 1) + ' C' + (v.column + 1) + ' · ' : ''}
              {labels(v.code, ko)}
            </p>
          ))}
          {layout.map((k) => (
            <p key={k}>{tr(ko, k)}</p>
          ))}
          {data.columns.map(
            (q, i) =>
              q.formula && (
                <p key={i}>
                  {q.name} = {labels(q.formula.op, ko)} ({data.columns[q.formula.field]?.name},{' '}
                  {q.formula.period})
                </p>
              )
          )}
          {data.edits.slice(-100).map((v, i) => (
            <p key={i}>{v}</p>
          ))}
        </div>
      )}
    </div>
  )
}
function Workspace({ id, close }: { id?: string; close: () => void }) {
  const uiText55 = useLocaleText()

  const ref = useRef<HTMLDialogElement>(null),
    s = useData(id),
    { l, ko, doc } = s
  const [format, as] = useState<'png' | 'svg' | 'sequence' | 'mov'>('png')
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  function exit() {
    if (!s.busy && (!s.dirty || window.confirm(l(...ui55.visualization.uiDiscardUnappliedChanges)))) close()
  }
  async function save() {
    s.wait(true)
    try {
      const res = await window.studio!.graphicFile({ op: 'render', doc, n: s.n, format })
      if (res !== 'cancelled')
        s.tell(
          res === 'saved'
            ? l(...ui55.visualization.uiGraphicSaved)
            : l(...ui55.visualization.uiCheckTheFormatAndChooseA)
        )
    } finally {
      s.wait(false)
    }
  }
  const disabled = s.busy || s.locked || s.stale || s.errors
  return (
    <dialog
      className="dv"
      data-testid="dv"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        exit()
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.ctrlKey && ['z', 'y'].includes(e.key.toLowerCase())) {
          e.preventDefault()
          s.undo(e.key.toLowerCase() === 'y' || e.shiftKey)
        }
      }}
    >
      <header>
        <ChartColumn size={20} color="#699dff" />
        <strong>{l(...ui55.visualization.uiDataVisualization)}</strong>
        <button aria-label={uiText55('undo')} onClick={() => s.undo()}>
          <Undo2 size={15} />
        </button>
        <button aria-label={uiText55('redo')} onClick={() => s.undo(true)}>
          <Redo2 size={15} />
        </button>
        <span className="dv-grow" data-testid="dv-message">
          {s.stale
            ? l(...ui55.visualization.uiTimelineChangedReopenTheEditor)
            : s.message || labels(s.data.sources[0].status, ko)}
        </span>
        <select value={format} onChange={(e) => as(e.target.value as typeof format)}>
          <option value="png">PNG</option>
          <option value="svg">SVG</option>
          <option value="sequence">{l(...ui55.common.uiPngSequence)}</option>
          <option value="mov">ProRes 4444</option>
        </select>
        <button aria-label={uiText55('aExport')} data-testid="dv-export" disabled={disabled} onClick={save}>
          <Download size={15} />
        </button>
        <button
          data-testid="dv-apply"
          disabled={disabled}
          className="dv-main"
          onClick={() => s.apply('single')}
        >
          <Check size={15} />
          {s.old ? l(...ui55.visualization.uiUpdateClip) : l(...ui55.visualization.uiAddToTimeline)}
        </button>
        <button aria-label={uiText55('close')} data-testid="dv-close" disabled={s.busy} onClick={exit}>
          <X size={18} />
        </button>
      </header>
      <nav>
        {['Input', 'Charts', 'Templates', 'Styles', 'Motion', 'Review'].map((f, i) => (
          <button
            key={f}
            data-testid={'dv-tab-' + f}
            aria-pressed={s.tab === f}
            onClick={() => {
              s.open(f)
              s.show(f === 'Motion' ? 'Motion' : 'Chart')
            }}
          >
            {i + 1}　{labels(f, ko)}
          </button>
        ))}
        <span className="dv-grow" />
        <small>
          {doc.width} × {doc.height} · {doc.fps.toFixed(2)} fps
        </small>
      </nav>
      <main>
        <aside className="dv-inside">
          <Library s={s} />
        </aside>
        <Stage s={s} />
        <aside className="dv-right">
          <Inspector s={s} />
        </aside>
      </main>
      <Bottom s={s} />
    </dialog>
  )
}
