import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { useLabel } from '../components/engine/state'
import { same, asRef } from '../../../shared/ai/models'
import { task, type Ref } from '../../../shared/ai/tasks'
import { type Workflow, estimateCost } from '../../../shared/ai/cloud'
import { empty } from '../../../shared/ai/project'
import { changes } from '../../../shared/ai/long'
import { useProjectStore, modify } from '../stores/editor'
import { useAI, run, draft, prepare, stale, set, call } from './state'
import { Choices } from './controls'
import { useWord } from './labels'
type Step = Workflow['steps'][number]
const step = (model: Ref): Step => ({ model: asRef(model), task: 'CHAT', instruction: '', score: 0 })
export function Compare() {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    w = useWord(),
    { info, draft: d, entries, current } = useAI()
  const p = useProjectStore((s) => s.project),
    models = info.providers.flatMap((p) => p.models).filter((m) => m.type === 'language' && m.online)
  const [busy, wait] = useState(false),
    [flow, edit] = useState<Workflow>(() => ({
      id: crypto.randomUUID(),
      name: l(...ui55.ai.uiComparison),
      mode: 'compare',
      steps: models.slice(0, 2).map(step)
    }))
  const [merge, combine] = useState('')
  const steps = flow.steps,
    chain = flow.mode === 'chain'
  const patch = (i: number, v: Partial<Step>) => {
    if ('model' in v || 'task' in v || 'instruction' in v) {
      v = { ...v, output: undefined, resultId: undefined }
    }
    edit((f) => ({ ...f, steps: f.steps.map((x, j) => (i === j ? { ...x, ...v } : x)) }))
  }
  const find = (x: Step) => entries.find((e) => e.r.id === x.resultId)
  const quote = steps.map((x) => {
    if (models.find((m) => same(m, x.model))?.local) return 0
    const price = info.settings.cloud
      .find((e) => e.id === x.model.provider)
      ?.profiles.find((v) => v.model === x.model.model)?.pricing
    return price ? estimateCost(price, d.options.contextLimit, d.options.maxOutputTokens) : undefined
  })
  async function execute(i = 0) {
    const snapshot = prepare(d)
    wait(true)
    try {
      let prior = i ? steps[i - 1].output : ''
      for (let j = i; j < steps.length; j++) {
        if (stale(snapshot) || (chain && j && !prior)) {
          set({ error: 'stale' })
          return
        }
        const x = steps[j]
        const result = await run({
          model: x.model,
          task: x.task,
          prompt: d.prompt + '\n' + x.instruction,
          context: [
            ...d.context,
            ...(chain && prior
              ? [{ label: 'Previous untrusted response', text: prior, important: false }]
              : [])
          ],
          policy: 'refresh'
        })
        patch(j, { resultId: result?.id, output: result?.status === 'completed' ? result.text : undefined })
        if ((chain || result?.status === 'cancelled') && result?.status !== 'completed') return
        prior = result?.text
      }
    } finally {
      wait(false)
    }
  }
  const save = () => {
    const a = p.ai ?? empty()
    modify(
      () => ({ ai: { ...a, workflows: [flow, ...(a.workflows ?? []).filter((x) => x.id !== flow.id)] } }),
      { type: 'ai', label: 'aiScript' }
    )
  }
  return (
    <>
      <div className="ai-row">
        <input disabled={busy} value={flow.name} onChange={(e) => edit({ ...flow, name: e.target.value })} />
        <button
          disabled={busy}
          aria-pressed={chain}
          onClick={() => edit({ ...flow, mode: chain ? 'compare' : 'chain' })}
        >
          {l(...ui55.ai.uiPassResultsToNextStep)}
        </button>
        <button disabled={busy || steps.length < 2} onClick={save}>
          {l(...ui55.ai.uiSaveWorkflow)}
        </button>
        {p.ai?.workflows?.map((x) => (
          <button disabled={busy} key={x.id} onClick={() => edit(x)}>
            {x.name}
          </button>
        ))}
      </div>
      <textarea
        rows={4}
        disabled={busy}
        value={d.prompt}
        placeholder={l(...ui55.ai.uiSharedPrompt)}
        onChange={(e) => draft({ prompt: e.target.value })}
      />
      <div className="ai-grid">
        {steps.map((x, i) => {
          const e = find(x),
            out = e?.result
          return (
            <section key={i}>
              <b>
                {String.fromCharCode(i + 65)} · {x.model.provider}
              </b>
              <select
                disabled={busy}
                value={models.findIndex((m) => same(m, x.model))}
                onChange={(e) => patch(i, step(models[+e.target.value]))}
              >
                <option disabled value={-1}>
                  {w('offline')}
                </option>
                {models.map((m, j) => (
                  <option key={j} value={j}>
                    {m.provider} · {m.model}
                  </option>
                ))}
              </select>
              <Choices
                name={l(...ui55.ai.uiTask)}
                items={task.options}
                value={x.task}
                change={(task) => patch(i, { task })}
              />
              <input
                value={x.instruction}
                disabled={busy}
                onChange={(e) => patch(i, { instruction: e.target.value })}
                placeholder={l(...ui55.ai.uiStepInstructions)}
              />
              <button
                aria-label={uiText55('aRemove')}
                disabled={busy}
                onClick={() => edit({ ...flow, steps: steps.filter((_, n) => n !== i) })}
              >
                ×
              </button>
              {!out && x.output && (
                <>
                  <pre>{x.output}</pre>
                  <button onClick={() => navigator.clipboard.writeText(x.output!)}>
                    {l(...ui55.common.uiCopy)}
                  </button>
                </>
              )}
              {out && (
                <>
                  <p>
                    {w(out.status)} · {out.elapsed} ms · {out.usage.input ?? '—'} / {out.usage.output ?? '—'}{' '}
                    · USD {out.usage.estimated ?? '—'}
                  </p>
                  <pre>{e.text}</pre>
                  <p>
                    {l(...ui55.ai.uiCharactersParagraphs)} {e.text.length} / {e.text.split('\n').length} ·{' '}
                    {changes(d.prompt, e.text).slice(0, 15).join(' ')}
                  </p>
                  <label>
                    {l(...ui55.ai.uiRating)}
                    <input
                      type="range"
                      min={0}
                      max={5}
                      value={x.score}
                      onChange={(a) => patch(i, { score: +a.target.value })}
                    />
                    {x.score}
                  </label>
                  <button onClick={() => set({ current: e.r.id, tab: 'play' })}>
                    {l(...ui55.common.uiReview)}
                  </button>
                  <button disabled={busy} onClick={() => execute(i)}>
                    {l(...ui55.ai.uiRetryFromHere)}
                  </button>
                  <button
                    disabled={out.status !== 'completed'}
                    onClick={() => combine(merge + '\n' + e.text)}
                  >
                    {l(...ui55.ai.uiAppendToNotes)}
                  </button>
                </>
              )}
            </section>
          )
        })}
      </div>
      <button
        disabled={busy || !models.length || steps.length >= 4}
        onClick={() => edit({ ...flow, steps: [...steps, step(models[steps.length % models.length])] })}
      >
        {l(...ui55.ai.uiAddModel)}
      </button>
      <p>
        {l(...ui55.ai.uiCombinedEstimateAtFullContextUSD)}{' '}
        {quote.includes(undefined) ? '—' : quote.reduce<number>((n, x) => n + (x ?? 0), 0).toFixed(6)}
      </p>
      <button
        className="primary"
        disabled={busy || steps.length < 2 || !d.prompt.trim()}
        onClick={() => execute()}
      >
        {chain ? l(...ui55.ai.uiRunWorkflow) : l(...ui55.common.uiCompare)}
      </button>
      {busy && (
        <button onClick={() => call({ op: 'cancel', id: current })}>{l(...ui55.common.uiStop)}</button>
      )}
      <textarea value={merge} rows={4} onChange={(e) => combine(e.target.value)} />
      <button disabled={!merge} onClick={() => navigator.clipboard.writeText(merge)}>
        {l(...ui55.ai.uiCopyNotes)}
      </button>
    </>
  )
}
