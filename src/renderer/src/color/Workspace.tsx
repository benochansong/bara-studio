import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { memo, useLayoutEffect, useState } from 'react'
import { PanelLeft, PanelRight, PanelBottom } from 'lucide-react'
import { useLibrary, useProcessing } from '../features/media'
import { useLabel } from '../components/engine/state'
import { Monitor } from '../components/preview/Monitor'
import { useSelectionStore } from '../stores/editor'
import { program } from '../preview/transport'
import { assetUrl } from '../../../shared/media'
import { sections } from '../../../shared/color/model'
import { useTarget, useColor, set, pick, cancel, type Target } from './state'
import { Bar, Scopes } from './Scopes'
import { Auto } from './Auto'
import { Pick, title } from './Fields'
import { Controls } from './Controls'
import { Library } from './Library'
import css from './desk.module.css'
function StripView({ v }: { v: Target }) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    { all, p, ids, c } = v
  const tasks = useProcessing((s) => s.tasks)
  const assets = new Map(p.mediaAssets.map((a) => [a.id, a]))
  return (
    <div id="color-timeline" tabIndex={0} className={css.strip}>
      <button
        onClick={() => useSelectionStore.setState({ clipIds: all.map((x) => x.c.id), clipId: c?.id ?? null })}
      >
        {l(...ui55.color.uiSelectAll)}
        <br />
        {ids.length} / {all.length}
      </button>
      {all.map(({ c: x, t }, i) => {
        const a = assets.get(x.assetId!)
        return (
          <button
            key={x.id}
            title={x.name}
            data-color-clip={i}
            aria-pressed={v.ids.includes(x.id) || c === x}
            onClick={(e) => pick(x.id, e.ctrlKey, e.shiftKey)}
          >
            {a?.thumbnailKey && tasks[a.id] === 'ready' && (
              <img alt={uiText55('aPreview')} loading="lazy" src={assetUrl(a.id, a.thumbnailKey, 'thumb')} />
            )}
            <b>
              {t.name} · {i + 1} {x.grades?.length ? '●' : ''}
            </b>
            <span>{x.name}</span>
          </button>
        )
      })}
    </div>
  )
}
const Strip = memo(StripView, (a, b) => a.v.p === b.v.p && a.v.c === b.v.c && a.v.ids === b.v.ids)
const Sidebar = memo(
  Library,
  (a, b) => a.v.p === b.v.p && a.v.c === b.v.c && a.v.i === b.v.i && a.v.a === b.v.a && a.v.ref === b.v.ref
)
function Inspector({ v }: { v: Target }) {
  const { seq, a, c } = v,
    { tab, plan, busy } = useColor(),
    l = useLabel()
  return (
    <div className={css.panel}>
      <Pick
        name={l(...ui55.common.uiLayer)}
        values={['', ...(seq.adjustments ?? []).map((x) => x.id)]}
        labels={[c?.name ?? l(...ui55.color.uiSelectClip), ...(seq.adjustments ?? []).map((x) => x.name)]}
        value={a?.id ?? ''}
        on={(layer) => set({ layer, idx: 0 })}
      />
      <div className={css.row}>
        {[...sections, 'mask', 'stack', 'auto'].map((k) => (
          <button
            disabled={!!plan || !!busy}
            data-tab={k}
            key={k}
            aria-pressed={tab === k}
            onClick={() => set({ tab: k, filter: 'off', tool: 'off' })}
          >
            {title(k, l)}
          </button>
        ))}
      </div>
      <div className={css.scroll} key={tab}>
        {tab === 'auto' ? (
          <Auto v={v} />
        ) : v.id || tab === 'stack' ? (
          <Controls v={v} />
        ) : (
          <p>{l(...ui55.color.uiAddAnImageOrVideoOn)}</p>
        )}
      </div>
    </div>
  )
}
export function Grading() {
  const l = useLabel(),
    v = useTarget(),
    [left, A] = useState(true),
    [right, B] = useState(true),
    [bottom, C] = useState(true),
    [height, size] = useState(30),
    { message } = useColor()
  useLayoutEffect(() => {
    useLibrary.setState({ source: false })
    program.pause()
    return () => cancel()
  }, [])
  const msg: Record<string, string> = {
    saved: l(...ui55.color.uiSaved),
    file: l(...ui55.color.uiCheckTheFileOrChooseA),
    reference: l(...ui55.color.uiChooseAReferenceFirst),
    missingLut: l(...ui55.color.uiMissingLUTRelinkInLibrary),
    badNeutral: l(...ui55.color.uiPickAnUnclippedMidtone),
    stale: l(...ui55.color.uiProjectChangedReanalyze),
    large: l(...ui55.color.uiSizeLimitExceeded),
    locked: l(...ui55.color.uiNoClipOrTrackLocked),
    empty: l(...ui55.color.uiNoImageOrSettings)
  }
  return (
    <div
      data-color=""
      className={css.desk}
      style={{
        gridTemplateColumns:
          (left ? 'clamp(196px,18vw,350px) ' : '') +
          'minmax(0,1fr)' +
          (right ? ' clamp(304px,22vw,420px)' : ''),
        gridTemplateRows: '32px minmax(0,1fr) ' + (bottom ? height + 'vh' : '78px')
      }}
    >
      <div className={css.top}>
        <button aria-label={l(...ui55.color.uiLibrary)} aria-pressed={left} onClick={() => A(!left)}>
          <PanelLeft size={14} />
        </button>
        <button aria-label={l(...ui55.color.uiScopesPanel)} aria-pressed={bottom} onClick={() => C(!bottom)}>
          <PanelBottom size={14} />
        </button>
        <button aria-label={l(...ui55.common.uiInspector)} aria-pressed={right} onClick={() => B(!right)}>
          <PanelRight size={14} />
        </button>
        <strong>{l(...ui55.common.uiColor)}</strong>
        <small>SDR　/　sRGB → Rec.709</small>
        {bottom && (
          <input
            title={l(...ui55.color.uiPanelHeight)}
            type="range"
            min="21"
            max="52"
            value={height}
            onChange={(e) => size(+e.target.value)}
          />
        )}
        {message && (
          <button role="status" onClick={() => set({ message: '' })}>
            {msg[message] ??
              (message.startsWith('cube')
                ? l(...ui55.color.uiInvalidCUBEDataOrSize)
                : l(...ui55.color.uiCheckInputSourceAndSelection))}
            　×
          </button>
        )}
      </div>
      {left && <Sidebar v={v} />}
      <div className={css.center}>
        <Bar v={v} />
        <Monitor />
      </div>
      {right && <Inspector v={v} />}
      <div className={css.dock}>
        <Strip v={v} />
        {bottom && <Scopes />}
      </div>
    </div>
  )
}
