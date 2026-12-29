import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { active } from '../../../shared/project'
import { parts } from '../../../shared/ai/context'
import { system, roles, roleNames } from '../../../shared/ai/prompts'
import { task, format, contract } from '../../../shared/ai/tasks'
import { useProjectStore, useWorkspaceStore } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { openSpeech } from '../speech/jobs'
import { useAI, set, draft, prepare, run, call } from './state'
import { Choices } from './controls'
import { Privacy } from './Consent'
import { Review } from './Review'
export function Play() {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    { info, draft: d, current, entries } = useAI(),
    p = useProjectStore((s) => s.project),
    seq = active(p)
  const [custom, type] = useState('')
  const entry = entries.find((e) => e.r.id === current),
    busy = entry && !entry.result && entry.stage !== 'failed'
  const c = contract(d.task),
    text = c.input === 'text' && c.output === 'text'
  const add = (label: string, value: string) => {
    if (value.trim()) draft({ context: [...d.context, { label, text: value, important: false }] })
  }
  const preview = parts(prepare(d))
  return (
    <>
      <div className="ai-row">
        <Choices
          name={l(...ui55.ai.uiTask)}
          value={d.task}
          items={task.options}
          change={(task) => {
            const r = p.ai?.routes.find((x) => x.task === task)
            draft({
              task,
              model: r?.model,
              template: r?.template,
              options:
                task === 'EMBEDDING'
                  ? { ...d.options, stream: false, maxOutputTokens: 1 }
                  : (r?.options ?? d.options)
            })
          }}
        />
        <Choices
          name={l(...ui55.common.uiOutput)}
          value={d.format}
          items={format.options}
          change={(format) => draft({ format })}
        />
      </div>
      {!text ? (
        <article>
          {c.capability === 'asr' ? (
            <button onClick={() => openSpeech()}>Whisper</button>
          ) : c.capability === 'tts' ? (
            <button onClick={() => useWorkspaceStore.setState({ space: 'script' })}>
              {l(...ui55.ai.uiOpenNarration)}
            </button>
          ) : (
            l(...ui55.ai.uiRequiresADedicatedProvider)
          )}
        </article>
      ) : (
        <>
          <details>
            <summary>{l(...ui55.ai.uiSystemPrompt)}</summary>
            <select
              value={roles.findIndex((_, i) => d.system === system(i))}
              onChange={(e) => draft({ system: system(Number(e.target.value)) })}
            >
              <option value={-1} disabled>
                {l(...ui55.ai.uiCustom)}
              </option>
              {roles.map((k, i) => (
                <option value={i} key={k}>
                  {l(k, roleNames[i])}
                </option>
              ))}
            </select>
            <textarea rows={4} value={d.system} onChange={(e) => draft({ system: e.target.value })} />
          </details>
          <Privacy />
          <textarea
            rows={5}
            data-testid="ai-prompt"
            placeholder={l(...ui55.ai.uiWriteYourInstructions)}
            value={d.prompt}
            onChange={(e) => draft({ prompt: e.target.value })}
          />
          <details>
            <summary>
              {l(...ui55.ai.uiContextInputPreview)} · {d.context.length}
            </summary>
            <div className="ai-row">
              {(['Project', 'Script', 'Transcript', 'Subtitles', 'Media'] as const).map((k, i) => (
                <button
                  key={k}
                  onClick={() =>
                    add(
                      k,
                      [
                        p.name,
                        p.scriptScenes.map((v) => v.script),
                        seq.transcript?.segments.map((s) => s.text),
                        seq.captions?.tracks.flatMap((t) => t.cues.map((c) => c.text)),
                        p.mediaAssets.map((m) => m.type + ' · ' + m.name)
                      ].map((x) => (Array.isArray(x) ? x.join('\n') : x))[i] ?? ''
                    )
                  }
                >
                  + {l(k, '프로젝트|대본|인식문|자막|미디어'.split('|')[i])}
                </button>
              ))}
            </div>
            <textarea rows={2} value={custom} onChange={(e) => type(e.target.value)} />
            <button
              onClick={() => {
                add('Reference', custom)
                type('')
              }}
            >
              {l(...ui55.ai.uiAddReference)}
            </button>
            {d.context.map((x, i) => (
              <div key={i}>
                {x.label} · {x.text.length}{' '}
                <button
                  aria-label={uiText55('aStar')}
                  aria-pressed={x.important}
                  onClick={() =>
                    draft({
                      context: d.context.map((y) => (y === x ? { ...x, important: !x.important } : y))
                    })
                  }
                >
                  ★
                </button>
                <button
                  aria-label={uiText55('aRemove')}
                  onClick={() => draft({ context: d.context.filter((y) => y !== x) })}
                >
                  ×
                </button>
              </div>
            ))}
            <pre>{preview.system + '\n' + preview.prompt}</pre>
          </details>
          <div className="ai-row">
            <button onClick={() => set({ tab: 'library' })}>{l(...ui55.common.uiSaveTemplate)}</button>
            {busy && (
              <button onClick={() => call({ op: 'cancel', id: entry.r.id })}>
                {l(...ui55.common.uiStop)}
              </button>
            )}
            <button
              className="primary"
              data-testid="ai-run"
              disabled={
                !d.prompt.trim() ||
                !info.providers.some((p) =>
                  p.models.some((m) => m.online && (m.type === 'language' || m.type === 'embedding'))
                )
              }
              onClick={() => run()}
            >
              {l(...ui55.common.uiGenerate)}
            </button>
          </div>
        </>
      )}
      {entry && <Review key={entry.r.id} />}
    </>
  )
}
