import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { z } from 'zod'
import { defaults } from '../../../shared/director/presets'
import {
  settings,
  styles,
  gates,
  knobs,
  tempos,
  purposes,
  modes,
  type Settings
} from '../../../shared/director/model'
import { useLabel } from '../components/engine/state'
import { useText } from './labels'
const key = 'bara.director.profiles.1'
const profile = z.strictObject({
  name: z.string().max(80),
  channel: z.string().max(255),
  config: settings,
  updated: z.number(),
  version: z.int()
})
const schema = z.strictObject({
  tracking: z.boolean(),
  items: profile.array().max(32),
  last: settings.optional(),
  rejections: z.array(z.string().max(80)).max(100)
})
function load(): z.infer<typeof schema> {
  try {
    return schema.parse(JSON.parse(localStorage.getItem(key) ?? ''))
  } catch {
    return { tracking: false, items: [], rejections: [] }
  }
}
function portable(c: Settings) {
  return { ...c, tune: {}, notes: '', profile: '' }
}
export function remember(c: Settings, rejected: string[]) {
  const data = load()
  if (data.tracking)
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          ...data,
          last: portable(c),
          rejections: [...data.rejections, ...rejected].slice(-100)
        })
      )
    } catch {
      return
    }
}
type Props = { c: Settings; change: (c: Settings) => void; channel: string }
export function Profiles({ c, change, channel }: Props) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    word = useText(),
    [data, set] = useState(load),
    [name, n] = useState(''),
    [failed, error] = useState(false)
  const update = (v: typeof data) => {
    try {
      localStorage.setItem(key, JSON.stringify(schema.parse(v)))
      set(v)
      error(false)
    } catch {
      error(true)
    }
  }
  return (
    <details>
      <summary>{l(...ui55.director.uiChannelPreferences)}</summary>
      <label>
        {l(...ui55.director.uiVisualStyle)}
        <input maxLength={300} value={c.look} onChange={(e) => change({ ...c, look: e.target.value })} />
      </label>
      <label>
        {l(...ui55.director.uiEndingNote)}
        <input
          maxLength={300}
          value={c.closing}
          onChange={(e) => change({ ...c, closing: e.target.value })}
        />
      </label>
      <input
        placeholder={l(...ui55.director.uiProfileName)}
        value={name}
        maxLength={80}
        onChange={(e) => n(e.target.value)}
      />
      <button
        disabled={!name.trim()}
        onClick={() => {
          const prior = data.items.find((q) => q.name === name && q.channel === channel)
          update({
            ...data,
            items: [
              { name, channel, config: portable(c), updated: Date.now(), version: (prior?.version ?? 0) + 1 },
              ...data.items.filter((q) => q !== prior)
            ]
          })
        }}
      >
        {l(...ui55.common.uiSaveProfile)}
      </button>
      {data.items.map((q) => (
        <div key={q.updated}>
          <button onClick={() => change({ ...q.config, tune: c.tune, profile: q.name })}>
            {q.name} · v{q.version}
          </button>{' '}
          {word(q.config.style)} {q.channel === channel ? '✓' : ''}
          <button
            aria-label={uiText55('aRemove')}
            onClick={() => update({ ...data, items: data.items.filter((i) => i !== q) })}
          >
            ×
          </button>
        </div>
      ))}
      <label>
        <input
          type="checkbox"
          checked={data.tracking}
          onChange={() => update({ ...load(), tracking: !data.tracking })}
        />
        {l(...ui55.director.uiRememberLocallyOnApprovalOrRejection)}
      </label>
      {data.last && (
        <button onClick={() => change({ ...data.last!, tune: c.tune })}>
          {l(...ui55.director.uiReuse)} · {word(data.last.style)} {data.last.levels.overall}
        </button>
      )}
      <p>
        {[...new Set(data.rejections)]
          .map((k) => word(k) + ' × ' + data.rejections.filter((s) => s === k).length)
          .join(', ')}
      </p>
      <button onClick={() => update({ items: data.items, rejections: [], tracking: false })}>
        {l(...ui55.director.uiResetPreferences)}
      </button>
      {failed && <em>{l(...ui55.director.uiStorageFull)}</em>}
    </details>
  )
}
export function SettingsForm({ c, change, channel }: Props) {
  const l = useLabel(),
    word = useText()
  function list(k: 'mode' | 'tempo' | 'purpose', keys: readonly string[], label: string) {
    return (
      <label>
        {label}
        <select value={c[k]} onChange={(e) => change({ ...c, [k]: e.target.value })}>
          {keys.map((s) => (
            <option key={s} value={s}>
              {word(s)}
            </option>
          ))}
        </select>
      </label>
    )
  }
  return (
    <div className="dir-form">
      {list('mode', modes, l(...ui55.common.uiMode))}
      {list('purpose', purposes, l(...ui55.director.uiPurpose))}
      <label>
        {l(...ui55.common.uiAudience)}
        <input
          placeholder={l(...ui55.director.uiGeneralBeginnerExpert)}
          value={c.audience}
          maxLength={400}
          onChange={(e) => change({ ...c, audience: e.target.value })}
        />
      </label>
      {list('tempo', tempos, l(...ui55.common.uiPace))}
      <label>
        {l(...ui55.director.uiOpeningConcept)}
        <select
          value={c.intro ?? 'Question'}
          onChange={(e) => change({ ...c, intro: e.target.value as Settings['intro'] })}
        >
          {[
            'Question',
            'Cinematic',
            'Problem',
            'Strong Statement',
            'Data',
            'Story',
            'Countdown',
            'Visual Impact',
            'Documentary',
            'Minimal',
            'Custom'
          ].map((k) => (
            <option key={k} value={k}>
              {word(k)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {l(...ui55.director.uiPauseTargetS)}
        <input
          type="number"
          min={0}
          max={10}
          step={0.1}
          value={c.pause ?? 0.4}
          onChange={(e) => change({ ...c, pause: Math.min(10, Math.max(0, +e.target.value)) })}
        />
      </label>
      {(['opening', 'hold'] as const).map((k) => (
        <label key={k}>
          {k === 'opening' ? l(...ui55.director.uiOpeningS) : l(...ui55.director.uiCustomHoldS)}
          <input
            type="number"
            min="1"
            max="120"
            value={c[k]}
            onChange={(e) => change({ ...c, [k]: Math.min(120, Math.max(1, +e.target.value)) })}
          />
        </label>
      ))}
      <div className="dir-row">
        {['Minimal', 'Subtle', 'Balanced', 'Strong', 'Dynamic'].map((k, i) => (
          <button
            onClick={() => change({ ...c, levels: { ...c.levels, overall: [12, 30, 50, 70, 90][i] } })}
            key={k}
          >
            {word(k)}
          </button>
        ))}
      </div>
      {knobs.map((k) => (
        <label key={k}>
          {word(k)}{' '}
          <input
            type="range"
            min={0}
            max={100}
            value={c.levels[k]}
            onChange={(e) => change({ ...c, levels: { ...c.levels, [k]: +e.target.value } })}
          />
          {c.levels[k]}
        </label>
      ))}
      <h3>{l(...ui55.director.uiAllowedChanges)}</h3>
      {gates.map((k) => (
        <label key={k}>
          <input
            type="checkbox"
            checked={c.enabled[k]}
            onChange={() => change({ ...c, enabled: { ...c.enabled, [k]: !c.enabled[k] } })}
          />
          {word(k)}
        </label>
      ))}
      <Profiles c={c} change={change} channel={channel} />
      <button onClick={() => change({ ...defaults(styles[0]), tune: c.tune })}>
        {l(...ui55.common.uiResetSettings)}
      </button>
    </div>
  )
}
