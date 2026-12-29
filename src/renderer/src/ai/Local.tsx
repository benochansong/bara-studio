import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useEffect, useState } from 'react'
import type { LocalQuery, LocalStatus } from '../../../shared/ai/ollama'
import { keywordScores } from '../../../shared/ai/ollama'
import { asRef } from '../../../shared/ai/models'
import { useLabel, ko } from '../components/engine/state'
import { useProjectStore } from '../stores/editor'
import { useAI, call, draft, set, refresh, config, run } from './state'
import { mb } from './Models'
import { useWord } from './labels'
export function Local() {
  const uiText55 = useLocaleText()

  const { info, draft: d } = useAI(),
    p = useProjectStore((s) => s.project),
    l = useLabel(),
    w = useWord()
  const provider = info.providers.find((x) => x.id === 'ollama')
  const [port, change] = useState(info.settings.port),
    [name, type] = useState(''),
    [status, show] = useState<LocalStatus>(),
    [busy, wait] = useState(false),
    [order, sort] = useState(0),
    [loaded, filter] = useState(false),
    [text, enter] = useState('')
  const models = (provider?.models ?? [])
    .filter((m) => !loaded || m.localInfo?.loaded)
    .sort((a, b) =>
      order === 1
        ? (b.size ?? 0) - (a.size ?? 0)
        : order === 2
          ? (b.lastUsed ?? 0) - (a.lastUsed ?? 0)
          : order === 3
            ? (a.localInfo?.family ?? '').localeCompare(b.localInfo?.family ?? '')
            : a.name.localeCompare(b.name)
    )
  async function action(action: LocalQuery['action'], model?: string, inputs?: string[]) {
    const refs = [...(p.ai?.routes ?? []), ...(p.ai?.versions ?? [])]
      .filter((r) => r.model?.provider === 'ollama' && r.model.model === model)
      .map((x) => x.task)
    if (action !== 'check') wait(true)
    const { local } = await call({ op: 'ollama', action, model, ko: ko(), references: refs, inputs })
    if (local) show(local)
    if (action !== 'check') {
      wait(false)
      if (local && !['image', 'related', 'stop'].includes(action)) await refresh()
    }
  }
  useEffect(() => {
    if (!busy) return
    void action('check')
    if (busy) {
      const timer = setInterval(() => void action('check'), 1000)
      return () => clearInterval(timer)
    }
  }, [busy])
  useEffect(() => {
    void action('check')
  }, [])
  const input = text.split('\n').filter(Boolean)
  return (
    <>
      <h2>
        Ollama {provider?.version} · {w(provider?.status ?? 'unknown')}
      </h2>
      <div className="ai-row">
        <label>
          127.0.0.1
          <input type="number" value={port} onChange={(e) => change(Number(e.target.value))} />
        </label>
        <button
          onClick={async () => {
            if (await config({ port })) await refresh()
          }}
        >
          {l(...ui55.common.uiConnect)}
        </button>
        <button disabled={busy} onClick={() => action('browse')}>
          ollama.exe…
        </button>
        <button
          disabled={busy || !status?.installed || provider?.status === 'connected'}
          onClick={() => action('start')}
        >
          {l(...ui55.ai.uiStartServer)}
        </button>
      </div>
      <p>
        {status?.installed ? l(...ui55.ai.uiExecutableFound) : l(...ui55.ai.uiInstallationUnknown)} ·{' '}
        {l(...ui55.ai.uiInstallFromOllamaComDownloadWindows)}
      </p>
      <div className="ai-row">
        <input placeholder={l(...ui55.ai.uiModelTag)} value={name} onChange={(e) => type(e.target.value)} />
        <button disabled={busy || !name} onClick={() => action('pull', name)}>
          {l(...ui55.ai.uiDownload)}
        </button>
        {busy && <button onClick={() => action('stop')}>{l(...ui55.common.uiCancel)}</button>}
      </div>
      {busy && (
        <p>
          {status?.model} {status?.status} {mb(status?.completed)} / {mb(status?.total)}
        </p>
      )}
      <div className="ai-row">
        <select value={order} onChange={(e) => sort(Number(e.target.value))}>
          {l('Name|Size|Last used|Family', '이름|크기|최근 사용|계열')
            .split('|')
            .map((x, i) => (
              <option key={i} value={i}>
                {x}
              </option>
            ))}
        </select>
        <button aria-pressed={loaded} onClick={() => filter(!loaded)}>
          {l(...ui55.ai.uiLoadedOnly)}
        </button>
      </div>
      {models.map((m) => (
        <article key={m.model}>
          <b>{m.name}</b> · {m.localInfo?.family} · {m.localInfo?.parameters} · {m.localInfo?.format} ·{' '}
          {m.quantization} · {mb(m.size)}
          <p>
            {m.device ?? '—'} · RAM + VRAM {mb(m.memory)} · VRAM {mb(m.localInfo?.gpu)} ·{' '}
            {l(...ui55.ai.uiActiveContext)} {m.localInfo?.activeContext ?? '—'}
          </p>
          <details>
            <summary>
              {m.local ? m.capabilities.map(w).join(' · ') : l(...ui55.ai.uiLocalExecutionUnverified)}
            </summary>
            <p>
              {m.version} · {m.localInfo?.modified} · {m.license ?? '—'}
            </p>
          </details>
          {m.online && (
            <div className="ai-row">
              {m.type === 'language' && (
                <>
                  <button
                    onClick={() => {
                      draft({ model: asRef(m), task: 'CHAT' })
                      set({ tab: 'play' })
                    }}
                  >
                    {l(...ui55.common.uiSelect)}
                  </button>
                  <button onClick={() => action('load', m.model)}>{l(...ui55.ai.uiLoad)}</button>
                  <button disabled={!m.localInfo?.loaded} onClick={() => action('unload', m.model)}>
                    {l(...ui55.ai.uiUnload)}
                  </button>
                  <button
                    disabled={!m.capabilities.includes('vision')}
                    onClick={() => action('image', m.model)}
                  >
                    {l(...ui55.ai.uiAnalyzePNG)}
                  </button>
                  <button
                    disabled={busy}
                    onClick={() =>
                      run({
                        model: asRef(m),
                        options: { ...d.options, language: 'ko' },
                        task: 'CHAT',
                        prompt:
                          '인공지능이 영상 제작에 어떻게 활용되는지 초보자를 위해 한국어 다섯 문장으로 설명해 주세요.',
                        context: [],
                        format: 'text',
                        policy: 'none'
                      }).then(() => set({ tab: 'play' }))
                    }
                  >
                    {l(...ui55.ai.uiTestKorean)}
                  </button>
                </>
              )}
              <button onClick={() => action('delete', m.model)}>{l(...ui55.ai.uiDelete)}</button>
            </div>
          )}
        </article>
      ))}
      {status?.thumbnail && (
        <>
          <img alt={uiText55('aPreview')} style={{ maxWidth: '100%' }} src={status.thumbnail} />
          <p>{status.description}</p>
        </>
      )}
      <details>
        <summary>{l(...ui55.ai.uiRelatedText)}</summary>
        <textarea
          value={text}
          onChange={(e) => enter(e.target.value)}
          placeholder={l(...ui55.ai.uiQueryFirstOneCandidatePerLine)}
        />
        <button
          disabled={input.length < 2}
          onClick={() => show({ installed: true, related: keywordScores(input) })}
        >
          {l(...ui55.ai.uiWordOverlap)}
        </button>
        {models
          .filter((m) => m.capabilities.includes('embedding'))
          .map((m) => (
            <button key={m.model} onClick={() => action('related', m.model, input)}>
              {m.name}
            </button>
          ))}
        {status?.related
          ?.map((value, i) => ({ value, i }))
          .sort((a, b) => b.value - a.value)
          .map(({ value, i }) => (
            <p key={i}>
              {value.toFixed(3)} · {input[i + 1]}
            </p>
          ))}
      </details>
    </>
  )
}
