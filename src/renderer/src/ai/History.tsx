import { format as format55 } from '../i18n/runtime'
import { ui55 } from '../i18n/labels'
import { Dashboard } from './Budget'
import { useState } from 'react'
import { useAI, draft, set, call, restore } from './state'
import { useLabel } from '../components/engine/state'
import { useProjectStore } from '../stores/editor'
import { useWord } from './labels'
export function History() {
  const { info, tab } = useAI(),
    l = useLabel(),
    w = useWord(),
    p = useProjectStore((s) => s.project)
  const [search, find] = useState(''),
    [date, day] = useState(''),
    [limit, more] = useState(25),
    [scope, pick] = useState(false)
  const list = info.history.filter(
    (x) =>
      (!scope || x.projectId === p.id) &&
      (!date || date === new Date(x.created).toISOString().slice(0, date.length)) &&
      [x.task, w(x.task), x.model.model, x.model.provider, x.projectId]
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase())
  )
  return (
    <>
      {tab === 'usage' && <Dashboard />}
      {tab === 'history' && (
        <>
          <h3>{l(...ui55.ai.uiProjectVersions)}</h3>
          {p.ai?.versions.map((v) => (
            <details key={v.id}>
              <summary>
                {w(v.status)} · {w(v.task)} · {format55().dateTime(v.created)}
              </summary>
              <pre>{v.text}</pre>
              <button onClick={() => restore(v)}>{l(...ui55.ai.uiRestoreAsANewDraft)}</button>
            </details>
          ))}
        </>
      )}
      <h3>{w(tab)}</h3>
      <div className="ai-row">
        <input
          placeholder={l(...ui55.ai.uiModelProviderTask)}
          value={search}
          onChange={(e) => find(e.target.value)}
        />
        <input placeholder="UTC YYYY-MM-DD" value={date} onChange={(e) => day(e.target.value)} />
        <button aria-pressed={scope} onClick={() => pick(!scope)}>
          {w('project')}
        </button>
        <button onClick={() => call({ op: 'exportHistory' })}>{l(...ui55.ai.uiExportAll)}</button>
      </div>
      <p>
        {l(...ui55.ai.uiRetainedRequests)} {list.length} · {l(...ui55.ai.uiReportedInputOutput)}{' '}
        {(['input', 'output'] as const)
          .map((k) =>
            list.some((x) => x.usage[k] != null) ? list.reduce((n, x) => n + (x.usage[k] ?? 0), 0) : '—'
          )
          .join(' / ')}
      </p>
      {list.slice(0, limit).map((x) => (
        <details key={x.id}>
          <summary>
            {format55().dateTime(x.created)} · {x.model.provider} / {x.model.model} · {w(x.task)} ·{' '}
            {w(x.status)}
          </summary>
          <p>
            {x.elapsed} ms · {x.usage.input ?? '—'} / {x.usage.output ?? '—'} · {w(x.usage.source)} ·{' '}
            {x.usage.currency ?? ''} {x.usage.actual ?? x.usage.estimated ?? '—'}
          </p>
          {x.input && (
            <>
              <pre>{x.input.prompt}</pre>
              <button
                onClick={() => {
                  const { task, model, template, system, prompt, context, options, format, priority } =
                    x.input!
                  draft({
                    task,
                    model,
                    template,
                    system,
                    prompt,
                    context,
                    options,
                    format,
                    priority,
                    policy: 'refresh'
                  })
                  set({ tab: 'play' })
                }}
              >
                {l(...ui55.ai.uiLoadPrompt)}
              </button>
            </>
          )}
          {x.text && (
            <>
              <pre>{x.text}</pre>
              <button onClick={() => set({ compare: x.text, tab: 'play' })}>
                {l(...ui55.common.uiCompare)}
              </button>
            </>
          )}
          <button onClick={() => call({ op: 'removeHistory', id: x.id })}>
            {l(...ui55.ai.uiDeleteRecord)}
          </button>
        </details>
      ))}
      {limit < list.length && <button onClick={() => more(limit + 25)}>{l(...ui55.ai.uiShowMore)}</button>}
    </>
  )
}
