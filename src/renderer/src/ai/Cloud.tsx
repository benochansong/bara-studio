import { format as format55 } from '../i18n/runtime'
import { ui55 } from '../i18n/labels'
import { useState, useRef } from 'react'
import {
  type CloudId,
  type CloudAction,
  type Endpoint,
  type Profile,
  initial,
  names,
  cloudId,
  official
} from '../../../shared/ai/cloud'
import { useLabel, ko } from '../components/engine/state'
import { useWord } from './labels'
import { useAI, config, call, set } from './state'
export function CloudPanel() {
  const [id, pick] = useState<CloudId>('openai')
  return (
    <>
      <div className="ai-row">
        {cloudId.options.map((k) => (
          <button key={k} aria-pressed={id === k} onClick={() => pick(k)}>
            {names[k]}
          </button>
        ))}
      </div>
      <Connection key={id} id={id} />
    </>
  )
}
const fresh: Profile = {
  model: '',
  context: 8192,
  max: 2048,
  json: false,
  stream: false,
  sampling: false,
  vision: false
}
function Connection({ id }: { id: CloudId }) {
  const l = useLabel(),
    w = useWord(),
    { settings: s, cloud: c, providers } = useAI((x) => x.info)
  const saved = s.cloud.find((x) => x.id === id)
  const [e, edit] = useState<Endpoint>(saved ?? initial(id)),
    [p, select] = useState<Profile>(saved?.profiles[0] ?? fresh),
    key = useRef<HTMLInputElement>(null),
    [persist, remember] = useState(false),
    [busy, wait] = useState(false)
  const status = providers.find((x) => x.id === id),
    privateMode = s.privacy === 'localOnly' || s.mode === 'localOnly'
  const save = async (v: Endpoint = e) => {
    if (await config({ cloud: [...s.cloud.filter((x) => x.id !== id), v] })) {
      edit(v)
      return true
    }
    return false
  }
  async function act(action: CloudAction['action']) {
    wait(true)
    try {
      const secret = key.current?.value
      if (key.current) key.current.value = ''
      set({ error: '' })
      const reply = await call({
        op: 'cloud',
        provider: id,
        ko: ko(),
        action,
        ...(action === 'save' ? { key: secret, persist } : {})
      })
      if (reply.error) await call({ op: 'inspect' })
    } finally {
      wait(false)
    }
  }
  const patch = (x: Partial<Profile>) => select({ ...p, ...x })
  return (
    <>
      <article>
        <h3>
          {e.name} · {w(status?.status ?? 'unknown')}
        </h3>
        <p>
          {w(s.privacy)} · {l(...ui55.ai.uiApiKey)} {c?.keys[id] ?? '—'} ·{' '}
          {status?.checked ? format55().dateTime(status.checked) : '—'} {status?.error}
        </p>
        {privateMode && <em>{l(...ui55.ai.uiLocalOnlyBlocksConnectionTests)}</em>}
        <label>
          {l(...ui55.common.uiEnabled)}
          <input
            type="checkbox"
            checked={e.enabled}
            onChange={(ev) => edit({ ...e, enabled: ev.target.checked })}
          />
        </label>
        {!official[id] && (
          <>
            <label>
              {l(...ui55.common.uiName)}
              <input value={e.name} onChange={(ev) => edit({ ...e, name: ev.target.value })} />
            </label>
            <label>
              {l(...ui55.ai.uiAuthentication)}
              <select
                value={e.auth}
                onChange={(ev) => edit({ ...e, auth: ev.target.value === 'none' ? 'none' : 'bearer' })}
              >
                <option>bearer</option>
                <option value="none">{l(...ui55.ai.uiNoKey)}</option>
              </select>
            </label>
          </>
        )}
        <label>
          API URL
          <input
            readOnly={!!official[id]}
            value={e.base}
            onChange={(ev) => edit({ ...e, base: ev.target.value })}
          />
        </label>
        <button onClick={() => save()}>{l(...ui55.ai.uiSaveConnection)}</button>
        <label>
          {l(...ui55.ai.uiApiKey)}
          <input
            key={id}
            ref={key}
            type="password"
            autoComplete="off"
            disabled={!saved || saved.base !== e.base}
          />
        </label>
        <label>
          {l(...ui55.ai.uiEncryptedStorageOffSessionOnly)}
          <input
            disabled={!c?.secure}
            type="checkbox"
            checked={persist}
            onChange={() => remember(!persist)}
          />
        </label>
        <div className="ai-row">
          {(['save', 'remove', 'connect', 'disconnect', 'clear'] as const).map((k, i) => (
            <button
              key={k}
              disabled={
                busy ||
                (k === 'connect' && (privateMode || !saved?.enabled)) ||
                (k === 'save' && (!saved || e.base !== saved.base))
              }
              onClick={() => {
                if (k !== 'clear' || window.confirm(l(...ui55.ai.uiRemoveAllKeys))) void act(k)
              }}
            >
              {
                l(
                  'Add / replace key|Remove key|Test & list models…|Disconnect|Clear all keys',
                  '키 등록 / 교체|키 삭제|연결 및 모델 조회…|연결 끊기|모든 키 삭제'
                ).split('|')[i]
              }
            </button>
          ))}
        </div>
      </article>
      <h3>{l(...ui55.ai.uiVerifiedIDManualCapabilities)}</h3>
      <p>{l(...ui55.ai.uiListingDoesNotProveGenerationAccess)}</p>
      <label>
        {l(...ui55.common.uiModel)}
        <select
          value={p.model}
          onChange={(ev) =>
            select(
              e.profiles.find((x) => x.model === ev.target.value) ?? { ...fresh, model: ev.target.value }
            )
          }
        >
          <option value="">—</option>
          {[...new Set([...(c?.models[id] ?? []), ...e.profiles.map((x) => x.model)])].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <div className="ai-grid">
        <section>
          {(['context', 'max'] as const).map((k, i) => (
            <label key={k}>
              {i ? l(...ui55.ai.uiMaxOutput) : l(...ui55.ai.uiContext)}
              <input type="number" value={p[k]} onChange={(ev) => patch({ [k]: +ev.target.value })} />
            </label>
          ))}
          {id === 'openai' && (
            <label>
              {l(...ui55.ai.uiEmbeddingOnly)}
              <input
                type="checkbox"
                checked={!!p.embedding}
                onChange={(e) =>
                  patch({
                    embedding: e.target.checked,
                    stream: false,
                    vision: false,
                    json: false,
                    sampling: false
                  })
                }
              />
            </label>
          )}
          {(['stream', 'json', 'sampling', 'vision'] as const).map((k) => (
            <label key={k}>
              {w(k)}
              <input type="checkbox" checked={p[k]} onChange={(ev) => patch({ [k]: ev.target.checked })} />
            </label>
          ))}
        </section>
        <section>
          <label>
            {l(...ui55.ai.uiManualUSDPerMillionTokens)}
            <input
              type="checkbox"
              checked={!!p.pricing}
              onChange={(ev) =>
                patch({
                  pricing: ev.target.checked
                    ? {
                        input: 0,
                        output: 0,
                        extra: 0,
                        date: new Date().toISOString().slice(0, 10),
                        source: ''
                      }
                    : undefined
                })
              }
            />
          </label>
          {p.pricing &&
            (['input', 'output', 'cached', 'extra', 'date', 'source'] as const).map((k, i) => (
              <label key={k}>
                {
                  l(
                    'Input|Output|Cached|Other USD / request|Checked|Source',
                    '입력|출력|캐시|추가 비용 USD / 건|확인일|근거'
                  ).split('|')[i]
                }
                <input
                  type={i < 4 ? 'number' : i === 4 ? 'date' : 'text'}
                  value={p.pricing?.[k] ?? ''}
                  onChange={(ev) =>
                    patch({
                      pricing: {
                        ...p.pricing!,
                        [k]:
                          i < 4
                            ? k === 'cached' && !ev.target.value
                              ? undefined
                              : +ev.target.value
                            : ev.target.value
                      }
                    })
                  }
                />
              </label>
            ))}
        </section>
      </div>
      <button
        className="primary"
        disabled={!p.model}
        onClick={() => save({ ...e, profiles: [p, ...e.profiles.filter((x) => x.model !== p.model)] })}
      >
        {l(...ui55.ai.uiSaveModelSettings)}
      </button>
      <button
        disabled={!p.model}
        onClick={() => save({ ...e, profiles: e.profiles.filter((x) => x.model !== p.model) })}
      >
        {l(...ui55.ai.uiRemoveProfile)}
      </button>
    </>
  )
}
