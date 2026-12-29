import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { features, emotions, modes, profile, type Profile } from '../../../shared/rhythm/model'
import { titles, korean, style } from '../../../shared/rhythm/profiles'
import { names, ko as rampKo } from '../../../shared/time/presets'
import { registry } from '../../../shared/transitions/registry'
import type { Studio } from './session'
export function Controls({ v }: { v: Studio }) {
  const uiText55 = useLocaleText()

  const { l, t, ko, p, s, ids, profiles, save, patch, adjust, opt, tell } = v,
    z = opt.profile
  const [json, set] = useState(''),
    [a, left] = useState(0),
    [b, right] = useState(30)
  const list = titles.map((_, i) => style(i)).concat(profiles)
  const replace = (input: unknown, copy = false) => {
    const result = profile.safeParse(input)
    if (!result.success || profiles.length >= 100) {
      tell('Invalid')
      return
    }
    const item = result.data
    if (copy || item.id.startsWith('style')) item.id = crypto.randomUUID()
    save([...profiles.filter((p) => p.id !== item.id), item])
    patch({ profile: item })
  }
  const values: [keyof Profile, string, number, number, number][] = [
    ['shot', l(...ui55.rhythm.uiPreferredShotS), 0.2, 300, 0.1],
    ['minimum', l(...ui55.rhythm.uiShortestS), 0.03, 30, 0.01],
    ['maximum', l(...ui55.rhythm.uiLongestS), 1, 600, 0.1],
    ['sensitivity', l(...ui55.rhythm.uiSceneSensitivity), 0, 1, 0.01],
    ['reading', l(...ui55.rhythm.uiReadingS), 0.1, 60, 0.1],
    ['frequency', l(...ui55.rhythm.uiTransitions), 0, 1, 0.05],
    ['duration', l(...ui55.rhythm.uiTransitionF), 0, 600, 1],
    ['offset', l(...ui55.rhythm.uiJLF), 1, 300, 1],
    ['threshold', l(...ui55.rhythm.uiSilenceDBFS), -90, -12, 1],
    ['pause', l(...ui55.rhythm.uiPauseS), 0.1, 60, 0.05],
    ['before', l(...ui55.rhythm.uiBeforeS), 0, 1, 0.01],
    ['after', l(...ui55.rhythm.uiAfterS), 0, 1, 0.01],
    ['fade', l(...ui55.rhythm.uiAudioFadeMs), 1, 500, 1],
    ['shift', l(...ui55.rhythm.uiMaxShiftF), 0, 300, 1],
    ['strength', l(...ui55.rhythm.uiBeatSync), 0, 1, 0.05],
    ['camera', l(...ui55.common.uiCamera), 0, 1, 0.05],
    ['bRoll', l(...ui55.rhythm.uiBRoll), 0, 1, 0.05]
  ]
  return (
    <>
      <h3>{l(...ui55.rhythm.uiEditingProfile)}</h3>
      <select
        value={z.id}
        data-testid="rd-profile"
        onChange={(e) => patch({ profile: list.find((x) => x.id === e.target.value)! })}
      >
        {list.map((x, i) => (
          <option value={x.id} key={x.id}>
            {ko && i < 20 ? korean[i] : x.name}
          </option>
        ))}
      </select>
      <select
        value={opt.mode}
        onChange={(e) =>
          patch({ mode: e.target.value as typeof opt.mode, scope: e.target.value === 'Assisted' ? ids : [] })
        }
      >
        {modes.map((m) => (
          <option key={m} value={m}>
            {t(m)}
          </option>
        ))}
      </select>
      <select value={z.emotion} onChange={(e) => adjust({ emotion: e.target.value as Profile['emotion'] })}>
        {emotions.map((m) => (
          <option key={m} value={m}>
            {t(m)}
          </option>
        ))}
      </select>
      <div className="rd-row">
        <button
          disabled={!ids.length || opt.mode === 'Assisted'}
          aria-pressed={!!opt.scope.length}
          onClick={() => patch({ scope: opt.scope.length ? [] : ids })}
        >
          {l(...ui55.common.uiSelection)} · {ids.length}
        </button>
        <button onClick={() => patch({ profile: style(Math.max(0, titles.indexOf(z.name))) })}>
          {l(...ui55.common.uiReset)}
        </button>
      </div>
      <details>
        <summary>{l(...ui55.rhythm.uiManageProfiles)}</summary>
        <input value={z.name} onChange={(e) => adjust({ name: e.target.value })} />
        <div className="rd-row">
          <button onClick={() => replace(z)}>{l(...ui55.common.uiSave)}</button>
          <button onClick={() => replace({ ...z, name: z.name + ' +' }, true)}>
            {l(...ui55.common.uiCopy2)}
          </button>
        </div>
        <textarea value={json} onChange={(e) => set(e.target.value)} placeholder="JSON" />
        <div className="rd-row">
          <button onClick={() => set(JSON.stringify(z))}>{l(...ui55.common.uiExport)}</button>
          <button
            onClick={() => {
              try {
                replace(JSON.parse(json), true)
              } catch {
                tell('Invalid')
              }
            }}
          >
            {l(...ui55.common.uiImport)}
          </button>
        </div>
      </details>
      <h3>{l(...ui55.rhythm.uiEditingTools)}</h3>
      <div className="rd-features">
        {features.map((f) => (
          <label key={f}>
            <input
              type="checkbox"
              data-testid={'rd-' + f}
              checked={opt.features.includes(f)}
              onChange={(e) =>
                patch({
                  features: e.target.checked ? [...opt.features, f] : opt.features.filter((k) => k !== f)
                })
              }
            />
            {t(f)}
          </label>
        ))}
      </div>
      <details>
        <summary>{l(...ui55.rhythm.uiTimingMotion)}</summary>
        {values.map(([k, name, min, max, step]) => (
          <label key={k}>
            {name}
            <input
              type="number"
              min={min}
              max={max}
              step={step}
              value={Number(z[k])}
              onChange={(e) => adjust({ [k]: +e.target.value })}
            />
          </label>
        ))}
        <label>
          {l(...ui55.rhythm.uiEveryBeat)}
          <select
            value={z.interval}
            onChange={(e) => adjust({ interval: +e.target.value as Profile['interval'] })}
          >
            {[0, 1, 2, 4, 8].map((n) => (
              <option key={n} value={n}>
                {n || l(...ui55.common.uiStrong)}
              </option>
            ))}
          </select>
        </label>
        <select value={z.ramp} onChange={(e) => adjust({ ramp: +e.target.value })}>
          {[11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 24, 30, 35, 36, 39, 40].map((i) => (
            <option value={i} key={i}>
              {(ko ? rampKo : names)[i - 1]}
            </option>
          ))}
        </select>
        <select
          value={z.transitions.length === 1 ? z.transitions[0] : 0}
          onChange={(e) => adjust({ transitions: +e.target.value ? [+e.target.value] : [1, 5, 7] })}
        >
          <option value={0}>{l(...ui55.rhythm.uiAlternate)}</option>
          {registry
            .filter((r) => ![9, 10].includes(r.id))
            .map((r) => (
              <option key={r.id} value={r.id}>
                {ko ? r.ko : r.name}
              </option>
            ))}
        </select>
      </details>
      <details>
        <summary>{l(...ui55.rhythm.uiVoiceBeatSources)}</summary>
        <small>{l(...ui55.rhythm.uiUseIsolatedVoiceForSilenceRemoval)}</small>
        {(['speech', 'music'] as const).map((k) => (
          <label key={k}>
            {k === 'speech' ? t('Speech') : t('Beat')}
            <select value={opt[k] ?? ''} onChange={(e) => patch({ [k]: e.target.value || undefined })}>
              <option value="">{l(...ui55.rhythm.uiByRole)}</option>
              {s.tracks
                .filter((x) => x.kind === 'audio')
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.id}
                  </option>
                ))}
            </select>
          </label>
        ))}
      </details>
      <details>
        <summary>{l(...ui55.rhythm.uiBRollPermissions)}</summary>
        <small>{l(...ui55.rhythm.uiSelectClearedMediaMatchAFilename)}</small>
        <label>
          <input type="checkbox" checked={opt.pip} onChange={(e) => patch({ pip: e.target.checked })} />
          PiP
        </label>
        {p.mediaAssets
          .filter((m) => ['video', 'image'].includes(m.type))
          .map((m) => (
            <label key={m.id}>
              <input
                type="checkbox"
                checked={opt.allowed.includes(m.id)}
                onChange={(e) =>
                  patch({
                    allowed: e.target.checked ? [...opt.allowed, m.id] : opt.allowed.filter((k) => k !== m.id)
                  })
                }
              />
              {m.name}
            </label>
          ))}
      </details>
      <details>
        <summary>
          {l(...ui55.rhythm.uiProtectedFrames)} · {opt.regions.length}
        </summary>
        <div className="rd-row">
          <input type="number" value={a} onChange={(e) => left(+e.target.value)} />
          <input type="number" value={b} onChange={(e) => right(+e.target.value)} />
          <button
            aria-label={uiText55('aAdd')}
            disabled={a < 0 || b <= a}
            onClick={() =>
              patch({ regions: [...opt.regions, { start: a, end: b, reason: 'Manual', locked: true }] })
            }
          >
            ＋
          </button>
        </div>
        {opt.regions.map((r, i) => (
          <button key={i} onClick={() => patch({ regions: opt.regions.filter((x) => x !== r) })}>
            {r.start} – {r.end} ×
          </button>
        ))}
      </details>
    </>
  )
}
