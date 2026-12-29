import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { mode, privacy } from '../../../shared/ai/tasks'
import { costs } from '../../../shared/ai/config'
import { useLabel } from '../components/engine/state'
import { useAI, call, config } from './state'
import { Choices, Params } from './controls'
import { useWord } from './labels'
import { mb } from './Models'
export function SettingsPanel() {
  const uiText55 = useLocaleText()

  const { settings, cache } = useAI((s) => s.info),
    l = useLabel(),
    w = useWord()
  const [s, edit] = useState(settings),
    [saved, mark] = useState(false)
  const patch = (p: Partial<typeof s>) => {
    edit({ ...s, ...p })
    mark(false)
  }
  return (
    <>
      <div className="ai-row">
        <h2>{w('settings')}</h2>
        <button className="primary" onClick={async () => mark(await config(s))}>
          {l(...ui55.common.uiSaveSettings)}
        </button>
        {saved && l(...ui55.common.uiSaved)}
      </div>
      <div className="ai-grid">
        <section>
          <h3>{l(...ui55.ai.uiRoutingPrivacy)}</h3>
          <Choices
            name={l(...ui55.ai.uiPrivacy)}
            items={privacy.options}
            value={s.privacy}
            change={(privacy) => patch({ privacy })}
          />
          <Choices
            name={l(...ui55.ai.uiRouting)}
            items={mode.options}
            value={s.mode}
            change={(mode) => patch({ mode })}
          />
          {(['history', 'prompts', 'responses', 'cache'] as const).map((k, i) => (
            <label key={k}>
              {
                l(
                  'Save history|Save prompts and context|Save responses|Cache results locally',
                  '기록 저장|프롬프트와 문맥 저장|응답 저장|결과 로컬 캐시'
                ).split('|')[i]
              }
              <input type="checkbox" checked={s[k]} onChange={(e) => patch({ [k]: e.target.checked })} />
            </label>
          ))}
          <p>{l(...ui55.ai.uiOneHeavyJobAtATime)}</p>
          {(['retries', 'memoryMB', 'cacheMB', ...costs] as const).map((k) => (
            <label key={k}>
              {w(k)}
              {(costs as readonly string[]).includes(k) ? ' USD' : ''}
              <input
                type="number"
                min="0"
                value={s[k]}
                onChange={(e) => patch({ [k]: Number(e.target.value) })}
              />
            </label>
          ))}
        </section>
        <section>
          <h3>{l(...ui55.ai.uiGenerationDefaults)}</h3>
          {(['chat', 'models', 'terms'] as const).map((k, i) => (
            <label key={k}>
              {w(k)} · Ctrl + Alt
              <select value={s.keys[k]} onChange={(e) => patch({ keys: { ...s.keys, [k]: e.target.value } })}>
                {['CJD', 'MPB', 'KEQ'][i].split('').map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          ))}
          <Params o={s.options} change={(options) => patch({ options })} />
          <h3>
            {w('cache')} · {mb(cache.reduce((n, x) => n + x.size, 0))}
          </h3>
          <button onClick={() => call({ op: 'clearCache', id: 'old' })}>
            {l(...ui55.common.uiRemoveOver30Days)}
          </button>
          <button onClick={() => call({ op: 'clearCache', id: 'all' })}>
            {l(...ui55.common.uiClearCache)}
          </button>
          {cache.map((x) => (
            <label key={x.id}>
              <span>
                {x.project} · {mb(x.size)}
              </span>
              <button aria-label={uiText55('aRemove')} onClick={() => call({ op: 'clearCache', id: x.id })}>
                ×
              </button>
            </label>
          ))}
        </section>
      </div>
    </>
  )
}
