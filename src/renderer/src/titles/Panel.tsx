import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { active, sequenceSettings } from '../../../shared/project'
import { face, type Title } from '../../../shared/titles/model'
import { catalog, template } from '../../../shared/titles/templates'
import { useLabel } from '../components/engine/state'
import { useProjectStore, useSelectionStore } from '../stores/editor'
import { useT } from '../i18n'
import { program } from '../preview/transport'
import {
  add,
  commit,
  reset,
  update,
  show,
  begin,
  finish,
  close,
  set,
  duplicate,
  blocked,
  rate,
  titles,
  prefs,
  useTitles,
  change
} from './state'
import { Group, Pick, Field, Fields, Toggle, Num } from './Fields'
import { Graphics } from './Graphics'
import { Style, type Props } from './Style'
import { Motion } from './Motion'
import { Batch } from './Batch'
import { BrandPanel } from './Brand'
import { measure } from './Overlay'
import css from './titles.module.css'
function Transform({ c }: Props) {
  const l = useLabel(),
    p = useProjectStore((s) => s.project),
    ids = useSelectionStore((s) => s.clipIds)
  const { guides, customX, customY, grid } = useTitles(),
    { width, height } = sequenceSettings(p)
  const selected = titles(p).filter((v) => ids.includes(v.id) && !blocked(v)),
    tr = c.transform
  function align(axis: 'x' | 'y', type: number) {
    const dim = axis === 'x' ? 'w' : 'h',
      extent = axis === 'x' ? width : height
    const items = selected.map((v) => ({ v, b: measure(v).box })).sort((a, b) => a.b[axis] - b.b[axis])
    const space = (extent - items.reduce((sum, t) => sum + t.b[dim], 0)) / (items.length + 1)
    let offset = space
    commit(
      change(
        p,
        items.map(({ b, v }) => {
          const target = type === 3 ? offset : (type * (extent - b[dim])) / 2
          offset += b[dim] + space
          return { ...v, transform: { ...v.transform, [axis]: target - b[axis] } }
        })
      )
    )
  }
  function group(v?: string) {
    commit(
      change(
        p,
        selected.map((item) => ({
          ...item,
          text: { ...item.text, design: { ...face(item.text).design, group: v } }
        }))
      )
    )
  }
  return (
    <>
      <Fields
        obj={tr}
        fields="x:-100000:100000:.1 y:-100000:100000:.1 scaleX:1:2000:.1 scaleY:1:2000:.1 rotation:-360:360:.1 anchorX:-100000:100000:.1 anchorY:-100000:100000:.1 opacity:0:100:.1"
        on={(transform, k) => {
          if (transform.linked && (k === 'scaleX' || k === 'scaleY'))
            transform.scaleX = transform.scaleY = transform[k]
          update({ ...c, transform }, k)
        }}
      />
      <Toggle
        label={l(...ui55.titles.uiLinkScales)}
        value={tr.linked}
        on={(linked) => update({ ...c, transform: { ...tr, linked } })}
      />
      <div className={css.row}>
        <button disabled={selected.length < 2} onClick={() => group(crypto.randomUUID())}>
          {l(...ui55.common.uiGroup)}
        </button>
        <button onClick={() => group()}>{l(...ui55.common.uiUngroup)}</button>
      </div>
      {(['x', 'y'] as const).map((axis, i) => (
        <div className={css.row} key={axis}>
          {(i
            ? l('Top|Middle|Bottom|Space Y', '위|중앙|아래|세로 분배')
            : l('Left|Center|Right|Space X', '왼쪽|중앙|오른쪽|가로 분배')
          )
            .split('|')
            .map((v, j) => (
              <button key={v} disabled={j === 3 && selected.length < 2} onClick={() => align(axis, j)}>
                {v}
              </button>
            ))}
        </div>
      ))}
      <Toggle
        label={l(...ui55.titles.uiActionTitleSafeAreas)}
        value={guides}
        on={(guides) => set({ guides })}
      />
      <Toggle label={l(...ui55.titles.uiRuleOfThirds)} value={grid} on={(grid) => set({ grid })} />
      <Num
        label={l(...ui55.titles.uiGuideX)}
        value={customX}
        step={0.01}
        max={1}
        on={(customX) => set({ customX })}
      />
      <Num
        label={l(...ui55.titles.uiGuideY)}
        value={customY}
        step={0.01}
        max={1}
        on={(customY) => set({ customY })}
      />
    </>
  )
}
function Edit({ clip }: { clip: Title }) {
  const p = useProjectStore((s) => s.project),
    ids = useSelectionStore((s) => s.clipIds),
    kit = prefs(p)
  const { edit, tab, fonts } = useTitles(),
    [name, title] = useState(''),
    l = useLabel()
  const c = edit ?? clip,
    f = face(c.text),
    d = f.design
  const lock = active(p).tracks.find((t) => t.id === c.trackId)?.locked
  const props: Props = {
    c,
    f,
    write: (delta, key) => update({ ...c, text: { ...f, design: { ...d, ...delta, edited: true } } }, key),
    setFace: (a, k) => update({ ...c, text: { ...f, ...a, design: { ...(a.design ?? d), edited: true } } }, k)
  }
  const tabs = ['style', 'graphics', 'motion', 'transform'] as const
  return (
    <>
      <div className={css.row}>
        {tabs.map((v, i) => (
          <button key={v} aria-pressed={tab === v} onClick={() => set({ tab: v })}>
            {l('Style|Graphic|Motion|Position', '서식|그래픽|모션|배치').split('|')[i]}
          </button>
        ))}
      </div>
      {!edit && (
        <div className={css.row}>
          <button
            disabled={!!lock}
            onClick={() =>
              update({ ...c, text: { ...f, design: { ...d, locked: !d.locked } } }, undefined, true)
            }
          >
            {d.locked ? l(...ui55.common.uiUnlock) : l(...ui55.common.uiLock)}
          </button>
          <button disabled={blocked(c)} onClick={() => update({ ...c, enabled: !c.enabled })}>
            {c.enabled ? l(...ui55.titles.uiHide) : l(...ui55.titles.uiShow)}
          </button>
          <button onClick={() => duplicate(titles(p).filter((v) => ids.includes(v.id)))}>
            {l(...ui55.common.uiDuplicate)}
          </button>
        </div>
      )}
      {!!fonts.length &&
        [f.font, d.graphic.secondaryFont, d.graphic.numberFont, ...d.runs.map((r) => r.style.font)].some(
          (v) => v && !fonts.includes(v)
        ) && <p className={css.warn}>{l(...ui55.titles.uiMissingFontSelectAReplacementBefore)}</p>}
      {measure(c, p).overflow && (
        <p className={css.warn}>{l(...ui55.titles.uiOverflowEnlargeTheBoxOrReduce)}</p>
      )}
      {c.text.rejectedDesign !== undefined && (
        <button
          disabled={blocked(c)}
          onClick={() => update({ ...c, text: { ...f, rejectedDesign: undefined } })}
        >
          {l(...ui55.titles.uiDamagedEffectsRestoreBasicText)}
        </button>
      )}
      <fieldset disabled={blocked(c)} key={c.id}>
        {!edit && (
          <button
            onClick={() => {
              if (
                program.get().frame < c.startFrame ||
                program.get().frame >= c.startFrame + c.durationFrames
              )
                program.seek(c.startFrame + Math.floor(c.durationFrames / 2))
              begin(c)
            }}
          >
            {l(...ui55.titles.uiEditOnMonitor)}
          </button>
        )}
        {tab === 'graphics' ? (
          <Graphics {...props} />
        ) : tab === 'motion' ? (
          <Motion {...props} />
        ) : tab === 'transform' ? (
          <Transform {...props} />
        ) : (
          <>
            <Style {...props} />
            <Group label={l(...ui55.titles.uiClipTemplates)}>
              <Field
                label={l(...ui55.titles.uiClipName)}
                value={c.name}
                on={(name) => {
                  if (name.trim()) update({ ...c, name }, 'name')
                }}
              />
              <Pick
                label={l(...ui55.common.uiTemplate)}
                value={String(d.template)}
                options={catalog.map((v) => String(v.id))}
                labels={catalog.map((v) => l(v.name, v.ko))}
                on={(v) => {
                  const a = template(+v, f.value, rate())
                  update({ ...c, text: { ...a, design: { ...a.design, runs: d.runs } } })
                }}
              />
              <Field label={l(...ui55.common.uiPresetName)} value={name} on={title} />
              <button
                disabled={!!edit || !name.trim() || kit.saved.length >= 100}
                onClick={() => {
                  if (commit({ ...p, kits: { ...kit, saved: [...kit.saved, { name, text: f }] } })) title('')
                }}
              >
                {l(...ui55.common.uiSaveTemplate)}
              </button>
            </Group>
          </>
        )}
      </fieldset>
    </>
  )
}
export function TitlePanel() {
  const l = useLabel(),
    t = useT(),
    p = useProjectStore((s) => s.project),
    id = useSelectionStore((s) => s.clipId),
    c = titles(p).find((v) => v.id === id)
  const { tab, edit, warning, point } = useTitles()
  return (
    <div className={css.panel} data-title-panel="">
      <div className={css.row}>
        <strong>{l(...ui55.titles.uiTitles)}</strong>
        <button disabled={!!edit} onClick={() => show(tab === 'batch' ? 'style' : 'batch')}>
          {tab === 'batch' ? l(...ui55.common.uiEdit) : l(...ui55.common.uiAuto)}
        </button>
        <button disabled={!!edit} onClick={() => show(tab === 'kit' ? 'style' : 'kit')}>
          {tab === 'kit' ? l(...ui55.common.uiEdit) : l(...ui55.common.uiKit)}
        </button>
        <button aria-label={l(...ui55.common.uiClose)} onClick={close}>
          ×
        </button>
      </div>
      {warning && (
        <p role="alert" className={css.warn}>
          {t(warning)}
        </p>
      )}
      {point && <p>{l(...ui55.titles.uiClickATargetOnTheMonitor)}</p>}
      <div className={css.scroll}>
        {tab === 'kit' ? (
          <BrandPanel />
        ) : tab === 'batch' ? (
          <Batch />
        ) : c ? (
          <Edit clip={c} />
        ) : (
          <>
            <p>{l(...ui55.titles.uiAddATitleAtThePlayhead)}</p>
            <button onClick={() => add(undefined, undefined, undefined, true)}>
              {l(...ui55.common.uiAddAtPlayhead)}
            </button>
          </>
        )}
      </div>
      {edit && (
        <div className={css.row}>
          <button onClick={reset}>{l(...ui55.common.uiCancel)}</button>
          <button className={css.primary} onClick={finish}>
            {l(...ui55.titles.uiDone)} · Ctrl+Enter
          </button>
        </div>
      )}
    </div>
  )
}
