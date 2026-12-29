import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { Star, AudioLines } from 'lucide-react'
import { useLabel } from '../components/engine/state'
import { type Reply, type Query } from '../../../shared/tts/ipc'
import { type Voice, type Draft, type Speaker, profiles } from '../../../shared/tts/model'
import { presets, preset } from '../../../shared/tts/script'
export type Props = {
  lib: Reply
  d: Draft
  sp: Speaker
  change: (s: Speaker) => void
  edit: (d: Draft) => void
  ask: (q: Query) => void
  compare: (vs: Voice[]) => void
}
export function Library({ lib, d, sp, change, edit, ask, compare }: Props) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    ko = l('en', 'ko') === 'ko',
    all = lib.voices ?? [],
    [lang, setLang] = useState(''),
    [selected, select] = useState<string[]>([]),
    [list, setList] = useState(false),
    [region, regionSet] = useState(''),
    [key, keySet] = useState(''),
    [price, setPrice] = useState(''),
    [limit, setLimit] = useState('')
  const fav = d.favorites,
    cfg = sp.settings
  return (
    <aside>
      <h3>
        <AudioLines size={17} />
        {l(...ui55.tts.uiVoices)} · {all.length}
        <button onClick={() => setList(!list)}>
          {list ? l(...ui55.common.uiCards) : l(...ui55.common.uiList)}
        </button>
      </h3>
      <select value={lang} onChange={(e) => setLang(e.target.value)}>
        <option value="">{l(...ui55.tts.uiAllLanguages)}</option>
        <option value="star">★</option>
        {[...new Set(all.map((v) => v.locale))].map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      {all
        .filter((v) => !lang || v.locale === lang || (lang === 'star' && fav.includes(v.voice)))
        .map((v) => {
          const star = fav.includes(v.voice),
            on = selected.includes(v.voice)
          return (
            <div className="v-card" key={v.model + v.voice} data-on={v.voice === cfg.voice}>
              <button
                onClick={() =>
                  change({
                    ...sp,
                    settings: { ...cfg, ...v, native: v.provider === 'windows' && cfg.native }
                  })
                }
              >
                {v.voice}
              </button>
              {!list && (
                <small>
                  {v.locale} · {v.provider} · {v.gender} {v.age} ·{' '}
                  {v.provider === 'azure' ? 'USD' : l(...ui55.tts.uiLocalAPI0)}
                </small>
              )}
              <div>
                <button
                  aria-label={uiText55('aStar')}
                  onClick={() =>
                    edit({ ...d, favorites: star ? fav.filter((x) => x !== v.voice) : [...fav, v.voice] })
                  }
                >
                  <Star size={13} fill={star ? 'currentColor' : 'none'} />
                </button>
                <button onClick={() => compare([v])}>▶ {l(...ui55.common.uiListen)}</button>
                <input
                  aria-label={v.voice}
                  type="checkbox"
                  checked={on}
                  disabled={!on && selected.length >= 4}
                  onChange={() => select(on ? selected.filter((x) => x !== v.voice) : [...selected, v.voice])}
                />
              </div>
            </div>
          )
        })}
      <button
        disabled={!selected.length}
        onClick={() => compare(all.filter((v) => selected.includes(v.voice)))}
      >
        {l(...ui55.tts.uiCompareVoices)} · {selected.length}/4
      </button>
      <details>
        <summary>{l(...ui55.tts.uiManageModels)}</summary>
        <small>
          Windows SAPI · CPU
          <br />
          {lib.modelBytes
            ? 'Piper ONNX · ' + (lib.modelBytes / 1e6).toFixed(1) + ' MB'
            : l(...ui55.tts.uiPiperUnconfigured)}
        </small>
        <button onClick={() => ask({ op: 'voices' })}>{l(...ui55.tts.uiRefresh)}</button>
        <button onClick={() => ask({ op: 'piper', ko })}>+ Piper ONNX</button>
        {!!lib.modelBytes && (
          <>
            <button onClick={() => ask({ op: 'folder' })}>{l(...ui55.tts.uiFolder)}</button>
            <button onClick={() => ask({ op: 'unload' })}>{l(...ui55.tts.uiUnregister)}</button>
          </>
        )}
      </details>
      <details>
        <summary>Azure · {lib.price ? l(...ui55.tts.uiConnected) : l(...ui55.tts.uiOff)}</summary>
        <small>{l(...ui55.tts.uiSessionOnlyCloudRequestsMayIncur)}</small>
        {[region, key, price, limit].map((v, i) => (
          <input
            key={i}
            type={i === 1 ? 'password' : 'text'}
            autoComplete="off"
            value={v}
            placeholder={['Region', 'API Key', 'USD / 1M', l(...ui55.tts.uiLimitUSD)][i]}
            onChange={(e) => [regionSet, keySet, setPrice, setLimit][i](e.target.value)}
          />
        ))}
        <button
          disabled={!key || !region || !(+price > 0 && +limit > 0)}
          onClick={() => {
            ask({ op: 'azure', key, region, price: +price, budget: +limit, ko })
            keySet('')
          }}
        >
          {l(...ui55.tts.uiGetVoices)}
        </button>
        <button
          onClick={() => {
            keySet('')
            ask({ op: 'disconnect' })
          }}
        >
          {l(...ui55.tts.uiClearCredentials)}
        </button>
      </details>
      <details>
        <summary>
          {l(...ui55.common.uiCache)} · {((lib.bytes ?? 0) / 1e6).toFixed(1)} MB
        </summary>
        <button onClick={() => ask({ op: 'open' })}>{l(...ui55.common.uiOpen)}</button>
        <button onClick={() => ask({ op: 'clear' })}>{l(...ui55.common.uiClearCache)}</button>
      </details>
    </aside>
  )
}
export function Settings({
  sp,
  change,
  d,
  edit
}: {
  sp: Speaker
  change: Props['change']
  d: Draft
  edit: Props['edit']
}) {
  const l = useLabel(),
    v = sp.settings,
    patch = (p: Partial<typeof v>) => change({ ...sp, settings: { ...v, ...p } })
  return (
    <>
      <h3>{l(...ui55.tts.uiSpeakerProfile)}</h3>
      <div className="v-line">
        <input
          aria-label={l(...ui55.common.uiName)}
          maxLength={100}
          value={sp.name}
          onChange={(e) => change({ ...sp, name: e.target.value || ' ' })}
        />
        <button
          onClick={() =>
            edit({
              ...d,
              speakers: [
                ...d.speakers,
                { ...sp, id: crypto.randomUUID(), name: String(d.speakers.length + 1).padStart(2, '0') }
              ]
            })
          }
        >
          + {l(...ui55.common.uiDuplicate)}
        </button>
      </div>
      <small>
        {v.voice} · {v.locale}
      </small>
      <select value={v.style} onChange={(e) => patch(preset(e.target.selectedIndex - 1))}>
        <option disabled>Neutral</option>
        {presets.map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      {(
        [
          ['rate', l(...ui55.common.uiSpeed), 0.7, 2, 0.01],
          ['pitch', l(...ui55.tts.uiPitchST), -4, 4, 1],
          ['gain', l(...ui55.tts.uiGainDB), -24, 12, 0.5]
        ] as const
      ).map(([k, label, min, max, step]) => (
        <label key={k}>
          {label} <b>{v[k]}</b>
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={v[k]}
            onChange={(e) => patch({ [k]: +e.target.value })}
          />
        </label>
      ))}
      <details>
        <summary>{l(...ui55.common.uiAdvanced2)}</summary>
        <label>
          <input
            type="checkbox"
            disabled={v.provider !== 'windows'}
            checked={v.native}
            onChange={(e) => patch({ native: e.target.checked })}
          />
          {l(...ui55.tts.uiNativeRateSteps)}
        </label>
        <small>{l(...ui55.tts.uiOtherwiseTimeStretchPitchAndGain)}</small>
        <select value={v.profile} onChange={(e) => patch({ profile: profiles[e.target.selectedIndex] })}>
          {profiles.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        {(['comma', 'pause', 'paragraph', 'chapter'] as const).map((k, i) => (
          <label key={k}>
            {
              [
                l(...ui55.tts.uiComma),
                l(...ui55.common.uiSentence),
                l(...ui55.common.uiParagraph),
                l(...ui55.common.uiChapter)
              ][i]
            }{' '}
            ms{' '}
            <input
              type="number"
              min={0}
              max={10000}
              disabled={!i && v.provider === 'piper'}
              value={v[k]}
              onChange={(e) => patch({ [k]: Math.min(10000, Math.max(0, Math.round(+e.target.value))) })}
            />
          </label>
        ))}
      </details>
    </>
  )
}
