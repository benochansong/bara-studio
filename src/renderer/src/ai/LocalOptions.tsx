import { ui55 } from '../i18n/labels'
import { useLabel } from '../components/engine/state'
import { localOptions } from '../../../shared/ai/ollama'
import { useAI, draft } from './state'
export function LocalOptions() {
  const l = useLabel(),
    o = useAI((s) => s.draft.options),
    v = o.local ?? localOptions
  const change = (x: Partial<typeof v>) => draft({ options: { ...o, local: { ...v, ...x } } })
  return (
    <details>
      <summary>{l(...ui55.ai.uiOllamaOptions)}</summary>
      <p>{l(...ui55.ai.uiTemperatureAdjustsVarietyTopPLimits)}</p>
      {(['topK', 'repeatPenalty', 'repeatLast', 'keep'] as const).map((k, i) => (
        <label key={k}>
          {
            l(
              'Top K|Repeat penalty|Repeat window|Keep alive (s)',
              '후보 수|반복 억제|반복 검사 범위|유지 시간 (초)'
            ).split('|')[i]
          }
          <input
            type="number"
            step={k === 'repeatPenalty' ? 0.1 : 1}
            value={v[k]}
            onChange={(e) => change({ [k]: Number(e.target.value) })}
          />
        </label>
      ))}
      <label>
        {l(...ui55.ai.uiStopPhrases)}
        <input
          value={v.stop.join('|')}
          onChange={(e) => change({ stop: e.target.value ? e.target.value.split('|') : [] })}
        />
      </label>
      <p>
        {l(
          '0 unloads the model after use. Separate stop phrases with |.',
          '0초는 사용 후 즉시 해제합니다. 중단 문구는 | 기호로 나누세요.'
        )}
      </p>
    </details>
  )
}
export function Metrics({ id }: { id: string }) {
  const l = useLabel(),
    result = useAI((s) => s.entries.find((e) => e.r.id === id)?.result),
    m = result?.metrics
  return m ? (
    <p>
      {l(...ui55.ai.uiLoadFirstTextPromptGenerationTotal)} (ms) ·{' '}
      {[m.load, m.first, m.prompt, m.generation, m.total].map((v) => v?.toFixed(0) ?? '—').join(' / ')} ·{' '}
      {m.tps?.toFixed(1) ?? '—'} tok/s · {m.device ?? '—'}{' '}
      {m.memory ? (m.memory / 1048576).toFixed(0) + ' MB' : ''}
    </p>
  ) : null
}
