import { ui55 } from '../i18n/labels'
import { Metrics } from './LocalOptions'
import { useRef, useState } from 'react'
import { useLabel } from '../components/engine/state'
import { useAI, set, update, run, storeResult, stale } from './state'
import { useProjectStore } from '../stores/editor'
import { useWord, useError } from './labels'
export function Review() {
  const l = useLabel(),
    w = useWord(),
    msg = useError(),
    { current, entries, compare } = useAI(),
    entry = entries.find((e) => e.r.id === current)!
  const { text, result: o, stage, r } = entry,
    box = useRef<HTMLTextAreaElement>(null),
    [selection, pick] = useState('')
  const saved = useProjectStore((s) => s.project.ai?.versions.find((v) => v.requestId === r.id))
  useProjectStore((s) => s.revision)
  const done = o?.status === 'completed',
    allow = done && !stale(r) && !saved
  const previous = (compare || o?.text || '').split('\n')
  return (
    <article>
      <div className="ai-row">
        <b>
          {l(...ui55.ai.uiResponse)} · {w(stage)}
        </b>
        <button onClick={() => navigator.clipboard.writeText(selection || text)}>
          {l(...ui55.common.uiCopy)}
        </button>
        <button onClick={() => set({ current: '' })}>{l(...ui55.common.uiDismiss)}</button>
      </div>
      {o && (
        <p>
          {o.model.provider} / {o.model.model} · {o.elapsed} ms · {l(...ui55.ai.uiInOut)}{' '}
          {o.usage.input ?? '—'} / {o.usage.output ?? '—'} · {w(o.usage.source)}{' '}
          {o.usage.estimated != null && l(...ui55.ai.uiEstimatedUSD) + o.usage.estimated.toFixed(6)} ·{' '}
          {o.reason && w(o.reason)} {o.warnings.map(w).join(' · ')} {done && l(...ui55.ai.uiValidated)}
        </p>
      )}
      <Metrics id={current} />
      {o?.error && <strong>{msg(o.error)}</strong>}
      <textarea
        ref={box}
        data-testid="ai-response"
        rows={8}
        value={text}
        readOnly={!done || !!saved}
        onSelect={() =>
          pick(box.current?.value.slice(box.current.selectionStart, box.current.selectionEnd) ?? '')
        }
        onChange={(e) => {
          update(current, () => ({ text: e.target.value }))
          pick('')
        }}
      />
      {saved ? <em data-ok>{w(saved.status)}</em> : done && stale(r) && <strong>{msg('stale')}</strong>}
      {o && (
        <div className="ai-row">
          <button
            onClick={() =>
              run({
                prompt: r.prompt,
                system: r.system,
                model: r.model,
                task: r.task,
                options: r.options,
                format: r.format,
                context: r.context,
                messages: r.messages,
                policy: 'refresh'
              })
            }
          >
            {l(...ui55.common.uiRegenerate)}
          </button>
          {selection && r.format === 'text' && (
            <>
              <button
                onClick={() =>
                  run({
                    prompt: r.prompt + '\nRewrite only the following selection:\n' + selection,
                    policy: 'refresh'
                  })
                }
              >
                {l(...ui55.ai.uiRewriteSelection)}
              </button>
              <button
                disabled={!allow}
                onClick={() => storeResult({ ...entry, text: selection }, 'approved')}
              >
                {l(...ui55.common.uiApproveSelection)}
              </button>
            </>
          )}
          <button disabled={!allow} onClick={() => storeResult(entry, 'draft')}>
            {l(...ui55.common.uiSaveDraft)}
          </button>
          <button
            disabled={!allow}
            data-testid="ai-approve"
            className="primary"
            onClick={() => storeResult(entry, 'approved')}
          >
            {l(...ui55.ai.uiApproveSaveToProject)}
          </button>
        </div>
      )}
      {done && (
        <details>
          <summary>{l(...ui55.ai.uiCompareVersions)}</summary>
          <div className="ai-grid">
            <pre>{compare || o?.text}</pre>
            <pre>
              {text.split('\n').map((x, i) => (
                <span key={i} style={{ color: previous[i] === x ? 'inherit' : '#f5b942' }}>
                  {x + '\n'}
                </span>
              ))}
            </pre>
          </div>
        </details>
      )}
    </article>
  )
}
