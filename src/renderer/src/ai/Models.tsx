import { useT as useLocaleText } from '../i18n'
import { format as format55 } from '../i18n/runtime'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { asRef, same, type Model } from '../../../shared/ai/models'
import { useLabel } from '../components/engine/state'
import { config, set, useAI, draft } from './state'
import { useWord } from './labels'
import { openSpeech } from '../speech/jobs'
import { useWorkspaceStore } from '../stores/editor'
export const mb = (n?: number) => (n == null ? '—' : (n / 1048576).toFixed(1) + ' MB')
export function Models() {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    w = useWord(),
    {
      info: { providers, settings: c },
      tab
    } = useAI()
  const [search, find] = useState(''),
    [provider, pick] = useState(''),
    [cap, filter] = useState(''),
    [installed, only] = useState(false),
    [stars, fav] = useState(false)
  const all = providers.flatMap((p) => p.models),
    models = all.filter(
      (m) =>
        (!provider || m.provider === provider) &&
        (!installed || m.installed) &&
        (!stars || c.favorites.some((x) => same(m, x))) &&
        (!cap || m.capabilities.some((k) => k === cap)) &&
        (m.name + ' ' + m.model).toLowerCase().includes(search.toLowerCase())
    )
  const toggle = (m: Model, k: 'favorites' | 'disabled' | 'preferred') =>
    config({ [k]: c[k].some((x) => same(m, x)) ? c[k].filter((x) => !same(m, x)) : [asRef(m), ...c[k]] })
  if (tab === 'providers')
    return (
      <>
        {providers.map((p) => (
          <article key={p.id}>
            <div className="ai-row">
              <b>{p.name}</b>
              <span>
                {w(p.kind)} · {p.connection} · {p.version}
              </span>
              <em data-ok={p.status === 'connected'}>{w(p.status)}</em>
              {p.status !== 'unimplemented' && (
                <button
                  onClick={() =>
                    config({
                      off: c.off.includes(p.id) ? c.off.filter((id) => id !== p.id) : [...c.off, p.id]
                    })
                  }
                >
                  {c.off.includes(p.id) ? l(...ui55.common.uiEnable) : l(...ui55.common.uiDisable)}
                </button>
              )}
            </div>
            <small>
              {p.capabilities.map(w).join(' · ')} {p.checked ? format55().dateTime(p.checked) : ''} {p.error}
            </small>
          </article>
        ))}
      </>
    )
  return (
    <>
      <div className="ai-row">
        <input
          placeholder={l(...ui55.common.uiSearchModels)}
          value={search}
          onChange={(e) => find(e.target.value)}
        />
        <select value={provider} onChange={(e) => pick(e.target.value)}>
          <option value="">{w('providers')}</option>
          {providers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select value={cap} onChange={(e) => filter(e.target.value)}>
          <option value="">{l(...ui55.ai.uiCapabilities)}</option>
          {[...new Set(all.flatMap((m) => m.capabilities))].map((k) => (
            <option key={k} value={k}>
              {w(k)}
            </option>
          ))}
        </select>
        <button aria-pressed={installed} onClick={() => only(!installed)}>
          {w('installed')}
        </button>
        <button aria-pressed={stars} onClick={() => fav(!stars)}>
          ★ {w('favorites')}
        </button>
      </div>
      {!models.length && <p>{l(...ui55.ai.uiCheckProviderSettingsAndRefresh)}</p>}
      {models.map((m) => (
        <article key={m.provider + '/' + m.model}>
          <div className="ai-row">
            <button
              aria-label={uiText55('aStar')}
              aria-pressed={c.favorites.some((x) => same(m, x))}
              onClick={() => toggle(m, 'favorites')}
            >
              ★
            </button>
            <b>{m.name}</b> {m.provider} · {w(m.type)} · {w(m.local ? 'local' : 'cloud')}{' '}
            <em data-ok={m.online}>{w(m.online ? 'connected' : 'offline')}</em>
            <button
              disabled={!m.online}
              onClick={() => {
                if (m.type === 'asr') openSpeech()
                else if (m.type === 'tts') useWorkspaceStore.setState({ space: 'script' })
                else {
                  draft({ model: asRef(m) })
                  set({ tab: 'play' })
                }
              }}
            >
              {l(...ui55.common.uiOpen)}
            </button>
            <button aria-pressed={c.disabled.some((x) => same(m, x))} onClick={() => toggle(m, 'disabled')}>
              {w('disabled')}
            </button>
            {m.type === 'language' && (
              <>
                <button
                  aria-pressed={same(m, c.defaults)}
                  onClick={() => config({ defaults: same(m, c.defaults) ? undefined : asRef(m) })}
                >
                  {l(...ui55.common.uiDefault)}
                </button>
                <button
                  aria-pressed={c.preferred.some((x) => same(m, x))}
                  onClick={() => toggle(m, 'preferred')}
                >
                  {l(...ui55.ai.uiPrefer)}
                </button>
              </>
            )}
          </div>
          <details>
            <summary>
              {m.capabilities.map(w).join(' · ')} ({w(m.evidence)})
            </summary>
            <p>
              {m.model} · {m.version ?? '—'} · {m.languages?.join(', ') ?? '—'}
            </p>
            <p>
              {l(...ui55.ai.uiSizeMemoryDevice)} · {mb(m.size)} / {mb(m.memory)} / {m.device ?? '—'} ·{' '}
              {m.quantization ?? '—'}
            </p>
            <p>
              {l(...ui55.ai.uiContextOutputLicenseLastUsed)} · {m.context ?? '—'} / {m.max ?? '—'} /{' '}
              {m.license ?? '—'} / {m.lastUsed ? format55().dateTime(m.lastUsed) : '—'}
            </p>
          </details>
        </article>
      ))}
    </>
  )
}
