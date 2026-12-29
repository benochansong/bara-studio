import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Image, Undo2, Redo2, X, Download, Save, Layers3 } from 'lucide-react'
import { program } from '../preview/transport'
import { locked } from '../../../shared/thumbnail/editing'
import { empty } from '../../../shared/thumbnail/model'
import { useStudio, call } from './session'
import { word } from './words'
import { Stage } from './Stage'
import { Source, Design, Library, Batch, BrandPanel } from './Source'
import { Review, Properties, Layers, Output, Tools, Mask, Correction } from './Inspector'
import './thumbnail.css'
export function ThumbnailWorkspace() {
  const [jobs, open] = useState<string[]>()
  useEffect(() => {
    function launch(e: Event) {
      program.pause()
      open((e as CustomEvent<string[]>).detail || [])
    }
    function key(e: KeyboardEvent) {
      if (
        e.ctrlKey &&
        e.altKey &&
        e.shiftKey &&
        e.code === 'KeyT' &&
        !e.repeat &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        e.stopPropagation()
        launch(e)
      }
    }
    window.addEventListener('bara-thumbnail', launch)
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('bara-thumbnail', launch)
      window.removeEventListener('keydown', key, true)
    }
  }, [])
  return jobs
    ? createPortal(
        <Editor
          ids={jobs}
          close={() => {
            open(undefined)
            void call({ op: 'reset' })
          }}
        />,
        document.body
      )
    : null
}
function Editor({ ids, close }: { ids: string[]; close: () => void }) {
  const uiText55 = useLocaleText()

  const s = useStudio(ids, close),
    { l, d, b } = s,
    ref = useRef<HTMLDialogElement>(null)
  const [left, tab] = useState('Source'),
    [panel, resize] = useState(22)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!ref.current?.open) return
      const input = (e.target as HTMLElement)?.closest('input,textarea,select')
      const k = e.key.toLowerCase()
      if (s.busy) return
      if (e.ctrlKey && k === 's') s.save()
      else if (input) return
      else if (e.ctrlKey && ['z', 'y', 'd', 'c', 'v'].includes(k))
        s.action(
          (
            { z: e.shiftKey ? 'redo' : 'undo', y: 'redo', d: 'duplicate', c: 'copy', v: 'paste' } as Record<
              string,
              string
            >
          )[k]
        )
      else if (k === 'delete' || k === 'backspace') s.action('delete')
      else if (k.startsWith('arrow')) {
        const dx = ((k === 'arrowright' ? 1 : k === 'arrowleft' ? -1 : 0) * (e.shiftKey ? 10 : 1)) / d.width,
          dy = ((k === 'arrowdown' ? 1 : k === 'arrowup' ? -1 : 0) * (e.shiftKey ? 10 : 1)) / d.height
        s.patch(
          {
            layers: d.layers.map((a) =>
              s.sel.includes(a.id) && !locked(a, d.layers)
                ? { ...a, x: a.x + dx, y: a.y + dy, modified: true }
                : a
            )
          },
          'nudge'
        )
      } else return
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })
  const nav = (values: string[], state: string, set: (k: string) => void) => (
    <nav>
      {values.map((v) => (
        <button key={v} data-testid={'th-' + v} aria-pressed={v === state} onClick={() => set(v)}>
          {word(l, v)}
        </button>
      ))}
    </nav>
  )
  const right = ['Style', 'Adjust', 'Mask', 'Review', 'Export']
  return (
    <dialog
      className="th"
      data-testid="th"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        s.exit()
      }}
    >
      <header>
        <Image />
        <strong>{l(...ui55.common.uiThumbnailStudio)}</strong>
        <span className="grow">
          {d.name} / {d.variant}
        </span>
        <button
          onClick={() => {
            const x = empty()
            s.change({ ...b, documents: [...b.documents, x], active: x.id })
            s.select([])
          }}
        >
          ＋ {l(...ui55.thumbnail.uiNew)}
        </button>
        <button data-testid="th-open" onClick={() => s.load({ op: 'open' })}>
          {l(...ui55.common.uiOpen)}
        </button>
        <button onClick={() => s.load({ op: 'restore' })}>{l(...ui55.thumbnail.uiRecover)}</button>
        <button aria-label={uiText55('undo')} onClick={() => s.action('undo')}>
          <Undo2 />
        </button>
        <button aria-label={uiText55('redo')} onClick={() => s.action('redo')}>
          <Redo2 />
        </button>
        <button data-testid="th-save" onClick={() => s.save()}>
          <Save />
          {l(...ui55.common.uiSave)}
        </button>
        <button className="blue" data-testid="th-output" onClick={() => s.go('Export')}>
          <Download />
          {l(...ui55.common.uiExport2)}
        </button>
        <button aria-label={uiText55('close')} data-testid="th-close" onClick={s.exit}>
          <X />
        </button>
      </header>
      <main
        inert={!!s.busy}
        style={{
          gridTemplateColumns:
            'clamp(216px,' + panel + 'vw,440px) minmax(0,1fr) clamp(245px,' + panel + 'vw,440px)'
        }}
      >
        <aside>
          <div className="th-pad">
            <strong>{l(...ui55.thumbnail.uiVideoTitle)}</strong>
            <textarea
              rows={2}
              maxLength={500}
              data-testid="th-title"
              value={d.source.title}
              onChange={(e) =>
                s.patch(
                  { name: e.target.value || 'Thumbnail', source: { ...d.source, title: e.target.value } },
                  'title'
                )
              }
            />
          </div>
          {nav(['Source', 'Design', 'Templates', 'Brand', 'Batch'], left, tab)}
          <div className="th-scroll" key={left}>
            {left === 'Source' ? (
              <Source s={s} />
            ) : left === 'Design' ? (
              <Design s={{ ...s, go: tab }} close={close} />
            ) : left === 'Templates' ? (
              <Library s={s} />
            ) : left === 'Brand' ? (
              <BrandPanel s={s} />
            ) : (
              <Batch s={s} />
            )}
          </div>
          <div className="th-pad row">
            <input
              type="number"
              min={1}
              max={30}
              value={s.count}
              onChange={(e) => s.number(Math.max(1, Math.min(30, Math.round(+e.target.value))))}
            />
            <button
              data-testid="th-generate"
              className="blue grow"
              onClick={() => s.variations(s.count, !d.layers.length)}
            >
              <Layers3 />
              {l(...ui55.thumbnail.uiGenerateVariants)}
            </button>
          </div>
        </aside>
        <Stage s={s} />
        <aside>
          <div className="th-pad">
            <Tools
              s={{
                ...s,
                add: (x) => {
                  s.go('Style')
                  s.add(x)
                }
              }}
            />
          </div>
          {nav(right, s.tab, (k) => {
            s.go(k)
            if (k !== 'Mask') s.draw(undefined)
          })}
          <div className="th-scroll" key={s.tab}>
            {s.tab === 'Mask' ? (
              <Mask s={s} />
            ) : s.tab === 'Adjust' ? (
              <Correction s={s} />
            ) : s.tab === 'Review' ? (
              <Review s={s} />
            ) : s.tab === 'Export' ? (
              <Output s={s} />
            ) : (
              <Properties s={s} />
            )}
          </div>
          <Layers s={s} />
        </aside>
      </main>
      <footer>
        <input
          aria-label={l(...ui55.thumbnail.uiPanelSize)}
          style={{ width: 85 }}
          type="range"
          value={panel}
          min={16}
          max={30}
          onChange={(e) => resize(+e.target.value)}
        />
        <span data-testid="th-status">
          {s.status || l(...ui55.thumbnail.uiLocalRecoveryExcludesUnapprovedOriginals)}
        </span>
        <strong data-testid="th-error">{s.notice}</strong>
      </footer>
      {s.busy && (
        <div className="th-busy">
          <progress />
          {word(l, s.busy)} {s.status}
          <button onClick={s.stop}>{l(...ui55.common.uiStop)}</button>
        </div>
      )}
      <datalist id="th-fonts">
        {s.fonts.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </datalist>
    </dialog>
  )
}
