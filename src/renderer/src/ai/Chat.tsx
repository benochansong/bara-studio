import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { useLabel } from '../components/engine/state'
import { useProjectStore } from '../stores/editor'
import { useAI, draft, run, call, set, config } from './state'
import { asRef } from '../../../shared/ai/models'
import type { Conversation } from '../../../shared/ai/ollama'
import { Review } from './Review'
export function Chat() {
  const p = useProjectStore((s) => s.project),
    l = useLabel(),
    { info, draft: d, entries, current } = useAI()
  const rows = info.conversations.filter((v) => v.projectId === p.id)
  const fresh = (): Conversation => ({
    id: crypto.randomUUID(),
    title: l(...ui55.ai.uiNewChat),
    projectId: p.id,
    system: d.system,
    messages: [],
    options: d.options
  })
  const [c, edit] = useState(fresh),
    [text, type] = useState(''),
    [sending, wait] = useState(false)
  const model = info.providers
    .find((x) => x.id === 'ollama')
    ?.models.find(
      (x) =>
        x.online &&
        x.type === 'language' &&
        (!d.model || (d.model.model === x.model && d.model.provider === 'ollama'))
    )
  const entry = entries.find((e) => e.r.id === current)
  async function save(v: Conversation) {
    edit(v)
    if (info.settings.saveChat) await call({ op: 'conversation', value: v, remove: false })
  }
  async function send() {
    if (!model || !text.trim() || sending) return
    wait(true)
    const messages = c.messages.map(({ role, content }) => ({ role, content }))
    const r = await run({
      task: 'CHAT',
      format: 'text',
      model: asRef(model),
      system: c.system,
      prompt: text,
      context: [],
      messages,
      policy: 'none'
    })
    if (r?.status === 'completed' && r.text && p.id === useProjectStore.getState().project.id) {
      await save({
        ...c,
        model: r.model,
        options: d.options,
        messages: [
          ...c.messages,
          { role: 'user', content: text, created: r.created },
          { role: 'assistant', content: r.text, created: Date.now() }
        ]
      })
      type('')
    }
    wait(false)
  }
  return (
    <>
      <div className="ai-row">
        <button
          disabled={sending}
          onClick={() => {
            edit(fresh())
            type('')
            set({ current: '' })
          }}
        >
          + {l(...ui55.ai.uiNewChat)}
        </button>
        <select
          disabled={sending}
          value={c.id}
          onChange={(e) => {
            const v = rows.find((x) => x.id === e.target.value)
            if (v) {
              edit(v)
              draft({ model: v.model, options: v.options })
              set({ current: '' })
              type('')
            }
          }}
        >
          <option value="" disabled>
            {l(...ui55.ai.uiSavedChats)}
          </option>
          {rows.map((x) => (
            <option key={x.id} value={x.id}>
              {x.title}
            </option>
          ))}
        </select>
        <label>
          {l(...ui55.ai.uiSaveLocally)}
          <input
            type="checkbox"
            checked={info.settings.saveChat}
            onChange={(e) => config({ saveChat: e.target.checked })}
          />
        </label>
        <input
          value={c.title}
          onChange={(e) => edit({ ...c, title: e.target.value })}
          onBlur={() => save(c)}
        />
        <button
          disabled={sending}
          onClick={async () => {
            await call({ op: 'conversation', value: c, remove: true })
            edit(fresh())
            set({ current: '' })
          }}
        >
          {l(...ui55.common.uiDelete)}
        </button>
      </div>
      {c.messages.map((m, i) => (
        <details key={i}>
          <summary>
            {m.role === 'user' ? l(...ui55.ai.uiYou) : 'Ollama'} · {m.content.slice(0, 50)}
          </summary>
          <pre>{m.content}</pre>
          <button onClick={() => navigator.clipboard.writeText(m.content)}>{l(...ui55.common.uiCopy)}</button>
          {m.role === 'user' && (
            <button
              disabled={sending}
              onClick={() => {
                type(m.content)
                edit({ ...c, id: crypto.randomUUID(), messages: c.messages.slice(0, i) })
              }}
            >
              {l(...ui55.ai.uiEditBranch)}
            </button>
          )}
        </details>
      ))}
      <textarea
        data-testid="chat-entry"
        rows={4}
        value={text}
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && e.ctrlKey) {
            e.preventDefault()
            void send()
          }
        }}
      />
      <button className="primary" disabled={!model || sending || !text.trim()} onClick={send}>
        {model ? l(...ui55.ai.uiSend) + ' · ' + model.name : l(...ui55.ai.uiSelectAnOllamaLanguageModel)}
      </button>
      {sending && (
        <button onClick={() => call({ op: 'cancel', id: current })}>{l(...ui55.common.uiStop)}</button>
      )}
      {entry && <Review key={current} />}
    </>
  )
}
