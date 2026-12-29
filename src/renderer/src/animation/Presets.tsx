import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { modes, type Mode } from '../../../shared/animation/model'
import {
  names,
  defaults,
  libraryEntry,
  savePreset,
  createAnimationPlan,
  applyAnimationBatch,
  type Preset
} from '../../../shared/animation/presets'
import { primary, type Visual } from '../transform/state'
import { useLabel } from '../components/engine/state'
import { commit, set } from './state'
import { modeNames } from './chart'
const store = 'bara.motion.library.v1'
function read() {
  try {
    return libraryEntry.array().parse(JSON.parse(localStorage.getItem(store) ?? '[]'))
  } catch {
    return []
  }
}
export function MotionPresets({ list }: { list: Visual[] }) {
  const l = useLabel(),
    v = primary(list)
  const [own, save] = useState(read),
    [id, pick] = useState('0'),
    [name, rename] = useState(''),
    [message, notice] = useState(''),
    [options, edit] = useState({ ...defaults, duration: Math.min(defaults.duration, v.clip.durationFrames) })
  const entry = own.find((p) => p.id === id),
    data = entry ?? Number(id)
  const short = list.some((v) => options.duration + options.delay > v.clip.durationFrames)
  function run() {
    const plans = list.map((a) => createAnimationPlan(a, data, options))
    return applyAnimationBatch(
      list.map((v) => v.clip),
      plans
    )
  }
  const fail = () => notice(l(...ui55.animation.uiCheckTheNameJSONOrSpace))
  function write(rows: Preset[], next?: Preset) {
    if (
      new Set(rows.map((p) => p.name)).size !== rows.length ||
      new Set(rows.map((p) => p.id)).size !== rows.length
    )
      return fail()
    localStorage.setItem(store, JSON.stringify(libraryEntry.array().max(150).parse(rows)))
    save(rows)
    pick(next?.id ?? '0')
    rename(next?.name ?? '')
    notice('')
  }
  async function manage(op: string) {
    try {
      if (op === 'load' || op === 'export') {
        const r = await window.studio!.motionPreset(op === 'load' ? null : entry!)
        if (r === 'failed') return fail()
        if (r === 'saved') notice(l(...ui55.common.uiSaved))
        if (typeof r === 'object') {
          write([...own, r], r)
          edit({ ...options, duration: r.duration })
        }
        return
      }
      if (op === 'delete') return write(own.filter((p) => p !== entry))
      const next =
        op === 'save'
          ? savePreset(v, name)
          : {
              ...entry!,
              name: op === 'copy' ? entry!.name + ' · ' + (own.length + 1) : name,
              id: op === 'copy' ? crypto.randomUUID() : id
            }
      write([...own.filter((p) => p.id !== next.id), next], next)
    } catch {
      fail()
    }
  }
  return (
    <div className="motionPresets">
      <select
        aria-label={l(...ui55.animation.uiAnimationPreset)}
        value={id}
        onChange={(e) => {
          const p = own.find((p) => p.id === e.target.value)
          pick(e.target.value)
          rename(p?.name ?? '')
          notice('')
          if (p) edit({ ...options, duration: p.duration })
        }}
      >
        {names.map((pair, i) => (
          <option key={i} value={i}>
            {String(i + 1).padStart(2, '0')}　{l(pair[0], pair[1])}
          </option>
        ))}
        {own.map((p) => (
          <option key={p.id} value={p.id}>
            ★　{p.name}
          </option>
        ))}
      </select>
      {(['duration', 'delay', 'intensity'] as const).map((k, i) => (
        <label key={k}>
          {
            [
              l(...ui55.common.uiDurationFrames),
              l(...ui55.animation.uiDelayFrames),
              l(...ui55.animation.uiIntensity)
            ][i]
          }
          <input
            type="number"
            min={i === 0 ? 2 : 0}
            step={i === 2 ? 0.1 : 1}
            value={options[k]}
            onChange={(e) => edit({ ...options, [k]: +e.target.value })}
          />
        </label>
      ))}
      {!entry && (
        <select
          aria-label={l(...ui55.animation.uiEasing)}
          value={options.mode}
          onChange={(e) => edit({ ...options, mode: e.target.value as Mode })}
        >
          {modes.map((m) => (
            <option key={m} value={m}>
              {l(modeNames[m][0], modeNames[m][1])}
            </option>
          ))}
        </select>
      )}
      <div className="tfButtons">
        <button
          onClick={() => edit({ ...options, direction: options.direction === 1 ? -1 : 1 })}
          aria-pressed={options.direction === -1}
        >
          {l(...ui55.common.uiReverseDirection)}
        </button>
        <button onClick={() => edit({ ...options, relative: !options.relative })}>
          {options.relative ? l(...ui55.animation.uiRelative) : l(...ui55.animation.uiAbsolute)}
        </button>
        <button
          aria-pressed={options.replace}
          onClick={() => edit({ ...options, replace: !options.replace })}
        >
          {options.replace ? l(...ui55.animation.uiReplaceChannels) : l(...ui55.animation.uiMerge)}
        </button>
      </div>
      {short && <small role="alert">{l(...ui55.animation.uiShortenTheDurationToFitThis)}</small>}
      <div className="tfButtons">
        <button
          disabled={short || options.duration < 2}
          className="tfAccent"
          onClick={() => {
            if (
              options.replace &&
              list.some((x) => x.clip.animation) &&
              !window.confirm(l(...ui55.animation.uiReplaceAffectedAnimationChannels))
            )
              return
            if (commit(list, run, 'motionPreset')) set({ view: 'lanes', ids: [] })
            else notice(l(...ui55.animation.uiCheckKeyframeConflictsAndSettings))
          }}
        >
          {l(...ui55.animation.uiApplyAnimation)}
        </button>
      </div>
      <input
        placeholder={l(...ui55.common.uiCustomPresetName)}
        maxLength={80}
        value={name}
        onChange={(e) => rename(e.target.value)}
      />
      <div className="tfButtons">
        {['save', 'load', 'export', 'rename', 'copy', 'delete'].map((k, i) => (
          <button key={k} disabled={i >= 2 && !entry} onClick={() => void manage(k)}>
            {
              [
                l(...ui55.common.uiSave),
                l(...ui55.common.uiImport),
                l(...ui55.common.uiExport),
                l(...ui55.common.uiRename),
                l(...ui55.common.uiDuplicate),
                l(...ui55.common.uiDelete)
              ][i]
            }
          </button>
        ))}
      </div>
      {message && <small role="status">{message}</small>}
    </div>
  )
}
