import { format as format55 } from '../i18n/runtime'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { useLabel } from '../components/engine/state'
import { useAI, run, draft, config } from './state'
import { instructions } from './writing'
import { asRef } from '../../../shared/ai/models'
export function Bench() {
  const l = useLabel(),
    { info } = useAI(),
    [input, type] = useState(''),
    [test, pick] = useState(0)
  const tests = l(
    'Korean sentences|Summarize|Analyze a script|JSON outline|Keywords',
    '한국어 문장|요약|긴 대본 분석|JSON 기획|키워드'
  ).split('|')
  const [model, select] = useState(''),
    [busy, wait] = useState(false)
  const models =
    info.providers.find((x) => x.id === 'ollama')?.models.filter((m) => m.online && m.type === 'language') ??
    []
  const subject = models.find((m) => m.model === model) ?? models[0]
  const rows = info.history.filter((x) => x.model.provider === 'ollama' && x.metrics)
  async function start() {
    wait(true)
    try {
      await run({
        model: asRef(subject),
        prompt:
          [
            '영상 제작을 다섯 문장으로 설명하세요.',
            '한국어로 요약하세요.',
            '장면별로 분석하세요.',
            '세 장의 영상 개요를 구성하세요.',
            '핵심 키워드 5개를 추출하세요.'
          ][test] +
          '\n' +
          input,
        format: test === 4 ? 'keywords' : test === 3 ? 'outline' : 'text',
        system: instructions,
        task: 'CHAT',
        context: [],
        policy: 'none'
      })
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <h2>{l(...ui55.ai.uiLocalBenchmark)}</h2>
      <div className="ai-row">
        <select value={model} onChange={(e) => select(e.target.value)}>
          {models.map((m) => (
            <option key={m.model}>{m.model}</option>
          ))}
        </select>
        <select value={test} onChange={(e) => pick(+e.target.value)}>
          {tests.map((t, i) => (
            <option key={t} value={i}>
              {t}
            </option>
          ))}
        </select>
      </div>
      <textarea rows={4} value={input} onChange={(e) => type(e.target.value)} />
      <button disabled={!subject || busy || (test !== 0 && !input.trim())} onClick={start}>
        {l(...ui55.ai.uiRunBenchmark)}
      </button>
      <p>{l(...ui55.ai.uiHistoryRetainsMetricsWhenEnabledSave)}</p>
      {rows.slice(0, 50).map((x) => (
        <details key={x.id}>
          <summary>
            {x.model.model} · {format55().dateTime(x.created)} · {x.metrics?.tps?.toFixed(1) ?? '—'} tok/s ·{' '}
            {x.elapsed} ms
          </summary>
          <pre>
            {JSON.stringify(
              {
                version: x.version,
                prompt: x.input?.prompt,
                options: x.options,
                usage: x.usage,
                metrics: x.metrics
              },
              null,
              2
            )}
          </pre>
        </details>
      ))}
    </>
  )
}
export function Presets() {
  const l = useLabel(),
    { info, draft: d } = useAI(),
    [index, choose] = useState(1)
  const names = l(
    'Fast assistant|Korean script|Documentary|Economic analysis|Technology|Education|Scene analysis|JSON|Translation|Custom',
    '빠른 도우미|한국어 대본|다큐멘터리|경제 분석|기술|교육|장면 분석|JSON|번역|직접 작성'
  ).split('|')
  function select(i: number) {
    choose(i)
    const saved = info.settings.presets.find((p) => p.index === i)
    const data = saved ?? {
      system: instructions + ' ' + names[i],
      model: d.model,
      options: { ...d.options, temperature: i === 7 ? 0.1 : i === 0 ? 0.2 : 0.5, topP: i === 0 ? 0.8 : 0.9 },
      format: i === 7 ? ('json' as const) : i === 6 ? ('analysis' as const) : ('text' as const)
    }
    draft({ system: data.system, model: data.model, options: data.options, format: data.format })
  }
  return (
    <details>
      <summary>{l(...ui55.ai.uiPresets)}</summary>
      <select value={index} onChange={(e) => select(+e.target.value)}>
        {names.map((n, i) => (
          <option key={i} value={i}>
            {n}
          </option>
        ))}
      </select>
      <button
        onClick={() =>
          config({
            presets: [
              { index, model: d.model, options: d.options, format: d.format, system: d.system },
              ...info.settings.presets.filter((p) => p.index !== index)
            ]
          })
        }
      >
        {l(...ui55.ai.uiSaveCurrentPreset)}
      </button>
      <div className="ai-row">
        {l('Accurate|Balanced|Creative|Structured', '정밀|균형|창의|구조화')
          .split('|')
          .map((x, i) => (
            <button
              key={i}
              onClick={() =>
                draft({
                  options: {
                    ...d.options,
                    temperature: [0.2, 0.5, 0.8, 0.1][i],
                    topP: [0.8, 0.9, 0.95, 0.9][i]
                  },
                  format: i === 3 ? 'json' : 'text'
                })
              }
            >
              {x}
            </button>
          ))}
      </div>
    </details>
  )
}
