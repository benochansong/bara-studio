import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import {
  builtins,
  categories,
  categoriesKo,
  expand,
  template,
  variables,
  type Template
} from '../../../shared/ai/prompts'
import { format } from '../../../shared/ai/tasks'
import { useLabel } from '../components/engine/state'
import { useAI, call, config, draft, set } from './state'
import { Choices } from './controls'
export function Library() {
  const uiText55 = useLocaleText()

  const {
      info: { templates, settings },
      draft: d
    } = useAI(),
    l = useLabel()
  function fresh() {
    return {
      ...builtins[0],
      id: crypto.randomUUID(),
      name: '',
      system: d.system,
      prompt: d.prompt,
      format: d.format,
      category: 'Custom'
    }
  }
  const [t, edit] = useState<Template>(fresh),
    [search, find] = useState(''),
    [values, fill] = useState<Record<string, string>>({})
  const list = [...templates, ...builtins],
    stars = settings.stars,
    star = stars.includes(t.id)
  const patch = (p: Partial<Template>) => edit({ ...t, ...p })
  let full: string | undefined, role: string | undefined
  try {
    full = expand(t.prompt, values)
    role = expand(t.system, values)
  } catch {
    full = undefined
  }
  async function save(copy = false) {
    if (!template.safeParse(t).success) {
      set({ error: 'invalid' })
      return
    }
    const { info } = await call({ op: 'saveTemplate', template: t, copy })
    if (info) edit(info.templates[0])
  }
  const name = (x: Template) =>
    x.id.startsWith('builtin-') ? l(x.name, categoriesKo[categories.indexOf(x.name)] ?? x.name) : x.name
  return (
    <div className="ai-grid">
      <section>
        <div className="ai-row">
          <button onClick={() => edit(fresh())}>{l(...ui55.ai.uiNewFromEditor)}</button>
          <button onClick={() => call({ op: 'import' })}>{l(...ui55.common.uiImportJSON)}</button>
        </div>
        <input
          placeholder={l(...ui55.ai.uiSearchNameOrTags)}
          value={search}
          onChange={(e) => find(e.target.value)}
        />
        {list
          .filter(
            (x, i) =>
              list.findIndex((y) => y.id === x.id) === i &&
              (name(x) + ' ' + x.tags).toLowerCase().includes(search.toLowerCase())
          )
          .sort((a, b) => Number(stars.includes(b.id)) - Number(stars.includes(a.id)))
          .map((x) => (
            <button
              className="ai-link"
              aria-pressed={t.id === x.id}
              key={x.id}
              onClick={() => {
                edit(x)
                fill({})
              }}
            >
              {stars.includes(x.id) ? '★ ' : ''}
              {name(x)} · v{x.version}
            </button>
          ))}
      </section>
      <section>
        <label>
          {l(...ui55.common.uiName)}
          <input value={t.name} onChange={(e) => patch({ name: e.target.value })} />
        </label>
        <label>
          {l(...ui55.common.uiTags)}
          <input value={t.tags.join(',')} onChange={(e) => patch({ tags: e.target.value.split(',') })} />
        </label>
        <label>
          {l(...ui55.common.uiCategory)}
          <select value={t.category} onChange={(e) => patch({ category: e.target.value })}>
            {categories.map((k, i) => (
              <option key={k} value={k}>
                {l(k, categoriesKo[i])}
              </option>
            ))}
          </select>
        </label>
        <Choices
          name={l(...ui55.ai.uiFormat)}
          items={format.options}
          value={t.format}
          change={(format) => patch({ format })}
        />
        <label>
          {l(...ui55.common.uiVersion)}
          <select
            value={t.version}
            onChange={(e) => edit(list.find((x) => x.id === t.id && x.version === Number(e.target.value))!)}
          >
            {list
              .filter((x) => x.id === t.id)
              .map((x) => (
                <option key={x.version}>{x.version}</option>
              ))}
          </select>
        </label>
        {(['system', 'prompt'] as const).map((k) => (
          <textarea key={k} rows={4} value={t[k]} onChange={(e) => patch({ [k]: e.target.value })} />
        ))}
        <div className="ai-row">
          <button onClick={() => save()}>{l(...ui55.common.uiSaveVersion)}</button>
          <button onClick={() => save(true)}>{l(...ui55.common.uiDuplicate)}</button>
          <button
            aria-label={uiText55('aStar')}
            aria-pressed={star}
            onClick={() => config({ stars: star ? stars.filter((x) => x !== t.id) : [...stars, t.id] })}
          >
            ★
          </button>
          <button onClick={() => call({ op: 'exportTemplate', template: t })}>
            {l(...ui55.common.uiExportJSON)}
          </button>
          <button onClick={() => edit(list.find((x) => x.id === t.id) ?? fresh())}>
            {l(...ui55.common.uiReset)}
          </button>
          {templates.some((x) => x.id === t.id) && (
            <button
              onClick={async () => {
                if ((await call({ op: 'removeTemplate', id: t.id })).info) edit(fresh())
              }}
            >
              {l(...ui55.ai.uiDeleteVersions)}
            </button>
          )}
        </div>
        {variables(t.prompt + ' ' + t.system).map((k) => (
          <label key={k}>
            {k}
            <input
              value={Object.hasOwn(values, k) ? values[k] : ''}
              onChange={(e) => fill({ ...values, [k]: e.target.value })}
            />
          </label>
        ))}
        <pre>{full ?? l(...ui55.ai.uiFillRequiredVariables)}</pre>
        <button
          className="primary"
          disabled={!full}
          onClick={() => {
            draft({ system: role, prompt: full, template: t.id + '@' + t.version, format: t.format })
            set({ tab: 'play' })
          }}
        >
          {l(...ui55.ai.uiUsePrompt)}
        </button>
      </section>
    </div>
  )
}
