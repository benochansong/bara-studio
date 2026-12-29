import { ui55 } from '../i18n/labels'
import { useState, useRef, useLayoutEffect } from 'react'
import { z } from 'zod'
import { initialTransform, transform } from '../../../shared/project'
import {
  names,
  attributes,
  preset,
  paste,
  map,
  type Item,
  type Attribute
} from '../../../shared/transformTools'
import { useLabel } from '../components/engine/state'
import { copyTransform, apply, primary, useTools } from './state'
const storage = 'bara.visualPresets.1'
const size = z.object({ width: z.number().positive().max(65536), height: z.number().positive().max(65536) })
const schema = z
  .array(
    z.tuple([z.string().min(1).max(100), z.object({ id: z.string(), t: transform, src: size, frame: size })])
  )
  .max(200)
function read() {
  try {
    return new Map(schema.parse(JSON.parse(localStorage.getItem(storage) ?? '[]')))
  } catch {
    return new Map<string, Item>()
  }
}
export function VisualPresets({ list }: { list: Item[] }) {
  const l = useLabel(),
    [rows, change] = useState(read),
    [id, choose] = useState<string>('pipBR'),
    [value, edit] = useState(''),
    [error, fail] = useState(false)
  const labels = [
    l(...ui55.transform.uiFullScreen),
    l(...ui55.transform.uiCenteredImage),
    l(...ui55.transform.uiPipBottomRight),
    l(...ui55.transform.uiPipBottomLeft),
    l(...ui55.transform.uiPipTopRight),
    l(...ui55.transform.uiPipTopLeft),
    l(...ui55.transform.uiLeftHalf),
    l(...ui55.transform.uiRightHalf),
    l(...ui55.transform.uiTopHalf),
    l(...ui55.transform.uiBottomHalf),
    l(...ui55.transform.uiGridTopLeft),
    l(...ui55.transform.uiGridTopRight),
    l(...ui55.transform.uiGridBottomLeft),
    l(...ui55.transform.uiGridBottomRight),
    l(...ui55.transform.uiVerticalSidePanel),
    l(...ui55.transform.uiCenterSmall),
    l(...ui55.transform.uiResetToDefault)
  ]
  const own = rows.get(id.slice(1))
  function save(action: 'rename' | 'copy' | 'save' | 'delete') {
    const next = new Map(rows)
    const a = primary(list)
    const name = action === 'copy' ? (value || id) + ' · ' + (next.size + 1) : value.trim()
    if (action === 'rename' || action === 'delete') next.delete(id.slice(1))
    if (action !== 'delete') {
      if (!name || next.has(name)) {
        fail(true)
        return
      }
      const data = action === 'save' ? a : (own ?? { ...a, t: preset(a, id as (typeof names)[number]) })
      next.set(name, { id: 'preset', src: data.src, t: data.t, frame: data.frame })
    }
    try {
      const data = schema.parse([...next])
      localStorage.setItem(storage, JSON.stringify(data))
      change(next)
      choose(action === 'delete' ? 'pipBR' : '#' + name)
      edit(action === 'delete' ? '' : name)
      fail(false)
    } catch {
      fail(true)
    }
  }
  return (
    <>
      <div className="tfRow">
        <select
          aria-label={l(...ui55.transform.uiTransformPreset)}
          value={id}
          onChange={(e) => {
            choose(e.target.value)
            edit(e.target.value.startsWith('#') ? e.target.value.slice(1) : '')
          }}
        >
          {names.map((v, i) => (
            <option key={v} value={v}>
              {labels[i]}
            </option>
          ))}
          {[...rows.keys()].map((k) => (
            <option key={'#' + k} value={'#' + k}>
              {k}
            </option>
          ))}
        </select>
        <button
          className="tfAccent"
          onClick={() =>
            apply(
              map(list, (a) => (own ? paste(a, own, attributes) : preset(a, id as (typeof names)[number]))),
              'applyVisualPreset'
            )
          }
        >
          {l(...ui55.common.uiApply)}
        </button>
      </div>
      <div className="tfRow">
        <input
          aria-label={l(...ui55.transform.uiNewTransformPreset)}
          placeholder={l(...ui55.common.uiPresetName)}
          value={value}
          maxLength={72}
          onChange={(e) => edit(e.target.value)}
        />
        <button onClick={() => save('save')}>{l(...ui55.common.uiSave)}</button>
      </div>
      <div className="tfButtons">
        <button onClick={() => save('copy')}>{l(...ui55.common.uiDuplicate)}</button>
        <button disabled={!own} onClick={() => save('rename')}>
          {l(...ui55.common.uiRename)}
        </button>
        <button disabled={!own} onClick={() => save('delete')}>
          {l(...ui55.common.uiDelete)}
        </button>
      </div>
      {error && <small role="alert">{l(...ui55.transform.uiChooseAUniqueNameOrCheck)}</small>}
    </>
  )
}
export function Attributes({ list }: { list: Item[] }) {
  const l = useLabel(),
    { clip, dialog } = useTools(),
    ref = useRef<HTMLDialogElement>(null)
  const [keys, set] = useState<readonly Attribute[]>(attributes),
    [relativeA, setA] = useState(true),
    [relativeP, setP] = useState(true)
  const labels = [
    l(...ui55.common.uiPosition),
    l(...ui55.transform.uiScale),
    l(...ui55.common.uiRotation),
    l(...ui55.transform.uiAnchorPoint),
    l(...ui55.common.uiOpacity),
    l(...ui55.transform.uiCrop),
    l(...ui55.transform.uiFlipHorizontal),
    l(...ui55.transform.uiFlipVertical)
  ]
  useLayoutEffect(() => {
    if (dialog) {
      ref.current?.showModal()
      set(attributes)
    } else ref.current?.close()
  }, [dialog])
  const close = () => useTools.setState({ dialog: null })
  return (
    <>
      <div className="tfButtons">
        <button onClick={copyTransform} data-tip="Ctrl+Alt+C">
          {l(...ui55.transform.uiCopyTransform)}
        </button>
        <button disabled={!clip} onClick={() => useTools.setState({ dialog: 'paste' })} data-tip="Ctrl+Alt+V">
          {l(...ui55.transform.uiPasteAttributes)}
        </button>
        <button onClick={() => useTools.setState({ dialog: 'remove' })}>
          {l(...ui55.transform.uiRemoveAttributes)}
        </button>
        <button
          onClick={() =>
            apply(
              map(list, (a) => ({ ...initialTransform, blend: a.t.blend, animate: a.t.animate })),
              'resetVisual'
            )
          }
        >
          {l(...ui55.transform.uiResetTransform)}
        </button>
      </div>
      <dialog
        ref={ref}
        className="attributeDialog"
        onCancel={(e) => {
          e.preventDefault()
          close()
        }}
      >
        <h2>
          {dialog === 'remove'
            ? l(...ui55.transform.uiRemoveAttributes)
            : l(...ui55.transform.uiPasteAttributes)}
        </h2>
        {attributes.map((k, i) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={keys.includes(k)}
              onChange={(e) => set(e.target.checked ? [...keys, k] : keys.filter((v) => v !== k))}
            />{' '}
            {labels[i]}
          </label>
        ))}
        {dialog === 'paste' && (
          <>
            <hr />
            <label>
              <input type="checkbox" checked={relativeA} onChange={(e) => setA(e.target.checked)} />{' '}
              {l(...ui55.transform.uiRelativeAnchorOtherwiseSourcePixels)}
            </label>
            <label>
              <input type="checkbox" checked={relativeP} onChange={(e) => setP(e.target.checked)} />{' '}
              {l(...ui55.transform.uiRelativePositionOtherwiseSequencePixels)}
            </label>
          </>
        )}
        <div className="tfButtons">
          <button onClick={close}>{l(...ui55.common.uiCancel)}</button>
          <button
            className="tfAccent"
            disabled={!keys.length}
            onClick={() => {
              apply(
                map(list, (a) =>
                  dialog === 'paste' && clip
                    ? paste(a, clip, keys, relativeA, relativeP)
                    : paste(a, { ...a, t: initialTransform }, keys)
                ),
                dialog === 'paste' ? 'transformPaste' : 'resetVisual'
              )
              close()
            }}
          >
            {l(...ui55.common.uiApply)}
          </button>
        </div>
      </dialog>
    </>
  )
}
