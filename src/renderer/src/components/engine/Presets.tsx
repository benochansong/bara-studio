import { ui55 } from '../../i18n/labels'
import { useState } from 'react'
import { options, type Options, audioFormats } from '../../../../shared/engine'
import type { ProjectSettings } from '../../../../shared/project'
import { Pick } from './Common'
import { useLabel, useNative } from './state'

export const soundOnly = (o: Options) => audioFormats.some((f) => f === o.format)
import { renderPresets } from '../../../../shared/renderPresets'
export { full } from '../../../../shared/renderPresets'
const key = 'bara.render.presets.1'
export function recent(o: Options) {
  try {
    localStorage.setItem(key + '.last', JSON.stringify(o))
  } catch {
    return
  }
}
function read(last = false) {
  const rows = new Map<string, Options>()
  try {
    const data = JSON.parse(localStorage.getItem(key + (last ? '.last' : '')) ?? 'null')
    for (const [name, item] of last ? [['last', data]] : (data ?? [])) {
      const parsed = options.safeParse(item)
      if (parsed.success && typeof name === 'string') rows.set(name, parsed.data)
    }
  } catch {
    return rows
  }
  return rows
}
export function Presets({
  o,
  settings,
  id,
  apply
}: {
  o: Options
  settings: ProjectSettings
  id: string
  apply: (id: string, o: Options) => void
}) {
  const l = useLabel(),
    { caps: c } = useNative(),
    [items, update] = useState(() => read()),
    [label, setLabel] = useState(''),
    [error, fail] = useState(false)
  const rows = renderPresets(settings)
  rows.set('custom', o)
  for (const [k, v] of read(true)) rows.set(k, v)
  for (const [k, v] of items) rows.set('#' + k, v)
  const disabled = (k: string) => {
    const v = rows.get(k)!
    return (
      k !== 'custom' &&
      ((!soundOnly(v) && !c.encoders.includes(v.video === 'dnxhr' ? 'dnxhd' : v.video)) ||
        (v.audio !== 'none' && !c.encoders.includes(v.audio)))
    )
  }
  const select = (k: string) => {
    apply(k, { ...rows.get(k)!, name: o.name, collision: o.collision })
    setLabel(k.startsWith('#') ? k.slice(1) : '')
  }
  const persist = (mode: 'new' | 'rename' | 'delete' | 'copy') => {
    const next = new Map(items)
    const name = mode === 'copy' ? (label || id) + ' · ' + (next.size + 1) : label.trim()
    if (mode !== 'new' && mode !== 'copy') next.delete(id.slice(1))
    if (mode !== 'delete') {
      if (!name || next.has(name)) {
        fail(true)
        return
      }
      next.set(name, { ...o, name: 'BARA', collision: 'rename' })
    }
    try {
      localStorage.setItem(key, JSON.stringify([...next]))
      update(next)
      fail(false)
      apply(mode === 'delete' ? 'custom' : '#' + name, o)
      setLabel(mode === 'delete' ? '' : name)
    } catch {
      fail(true)
    }
  }
  return (
    <>
      <Pick
        label={l(...ui55.common.uiPreset)}
        value={id}
        on={select}
        list={[...rows.keys()]}
        disable={disabled}
        show={(k) =>
          (k === 'custom'
            ? l(...ui55.engine.uiCustom)
            : k === 'match'
              ? l(...ui55.engine.uiMatchSequenceSettings)
              : k === 'last'
                ? l(...ui55.engine.uiRecentExport)
                : k === 'High Quality MP4' ? l(k,'고화질 MP4') : k === 'Preview Draft'
                  ? l(k, '초안 미리보기')
                  : k === 'Audio Master'
                    ? l(k, '오디오 마스터')
                    : k === 'Professional Audio Stems'
                      ? l(k, '전문 오디오 스템')
                      : k.replace(/^#/, '')) + (disabled(k) ? l(...ui55.engine.uiEncoderUnavailable) : '')
        }
      />
      <details>
        <summary>{l(...ui55.engine.uiManagePresets)}</summary>
        <input
          aria-label={l(...ui55.common.uiPresetName)}
          maxLength={64}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <div className="engActions">
          <button onClick={() => persist('new')}>{l(...ui55.engine.uiSaveAs)}</button>
          <button onClick={() => persist('copy')}>{l(...ui55.common.uiDuplicate)}</button>
          {id.startsWith('#') && (
            <>
              <button onClick={() => persist('rename')}>{l(...ui55.common.uiRename)}</button>
              <button onClick={() => persist('delete')}>{l(...ui55.common.uiDelete)}</button>
            </>
          )}
        </div>
        {error && <small role="alert">{l(...ui55.engine.uiUseAUniqueNameAndCheck)}</small>}
      </details>
    </>
  )
}
