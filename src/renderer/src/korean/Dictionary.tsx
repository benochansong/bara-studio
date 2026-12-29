import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { Results } from './Results'
import { useLabel } from '../components/engine/state'
import { dictionary, entry, type Entry, type Config } from '../../../shared/korean/model'
import { bank, merge } from '../../../shared/korean/dictionary'
import { digest } from '../../../shared/duck/model'
import { type Segment } from '../../../shared/tts/model'
import { send } from '../tts/jobs'
type Props = {
  s: Segment
  cfg: Config
  set: (c: Config) => void
  global: Entry[]
  save: (a: Entry[]) => void
  focus?: [string, string]
  close: () => void
}
export function Dictionary({ s, cfg, set, global, save, focus, close }: Props) {
  const l = useLabel(),
    [filter, find] = useState(''),
    [category, cat] = useState(''),
    [id, choose] = useState(''),
    [form, patch] = useState<Partial<Entry>>({
      original: focus?.[0] ?? '',
      spoken: focus?.[1] ?? '',
      scope: 'project',
      category: 'Custom',
      sensitive: true,
      whole: true
    }),
    [imported, preview] = useState<Entry[]>(),
    [status, msg] = useState(''),
    [format, fmt] = useState<'json' | 'txt' | 'csv'>('json')
  const list = [...cfg.entries, ...global],
    match = (x: { category: string; original: string; spoken: string }) =>
      (!category || x.category === category) &&
      (x.original + x.spoken).toLowerCase().includes(filter.toLowerCase()),
    entries = list.filter(match),
    built = bank.filter(match)
  const update = (change: Partial<Entry>) => patch({ ...form, ...change })
  const run = async (fn: () => Promise<void>) => {
    msg('')
    try {
      await fn()
    } catch {
      msg(l(...ui55.korean.uiCheckTextDuplicatesFormatOrDestination))
    }
  }
  const commit = async (rows: Entry[]) => {
    const shared = dictionary.parse(rows.filter((x) => x.scope === 'global'))
    if (digest(global) !== digest(shared)) {
      const r = await send({ op: 'saveDictionary', base: digest(global), entries: shared })
      save(r.entries!)
    }
    set({ ...cfg, entries: dictionary.parse(rows.filter((x) => x.scope !== 'global')) })
    choose('')
    patch({ ...form, id: undefined })
    msg(l(...ui55.korean.uiSavedPreviewMatchesToApply))
  }
  const check = imported ? merge(list, imported) : undefined
  return (
    <div className="k-dict">
      <div className="v-line">
        <b>
          {l(...ui55.korean.uiDictionary)} · {list.length} + {bank.length}
        </b>
        <button onClick={close}>{l(...ui55.korean.uiBack)}</button>
      </div>
      <div className="v-line">
        <input
          data-testid="ko-key"
          value={form.original ?? ''}
          maxLength={160}
          placeholder={l(...ui55.common.uiOriginal2)}
          onChange={(e) => update({ original: e.target.value })}
        />
        <input
          data-testid="ko-value"
          value={form.spoken ?? ''}
          maxLength={160}
          placeholder={l(...ui55.common.uiReading)}
          onChange={(e) => update({ spoken: e.target.value })}
        />
        <select
          value={form.scope}
          onChange={(e) => update({ scope: e.target.value as Entry['scope'] })}
          disabled={!!id}
        >
          {['sentence', 'project', 'voice', 'global'].map((k, i) => (
            <option key={k} value={k}>
              {l(k, ['이 문장', '프로젝트', '화자', '전역'][i])}
            </option>
          ))}
        </select>
      </div>
      <details>
        <summary>{l(...ui55.korean.uiMatchOptionsAlternatives)}</summary>
        <div className="v-line">
          <input
            placeholder={l(...ui55.common.uiCategory)}
            value={form.category ?? ''}
            onChange={(e) => update({ category: e.target.value })}
          />
          <input
            value={form.context ?? ''}
            placeholder={l(...ui55.korean.uiContains)}
            onChange={(e) => update({ context: e.target.value })}
          />
          <input
            type="number"
            min={-100}
            max={100}
            title={l(...ui55.common.uiPriority)}
            value={form.priority ?? 0}
            onChange={(e) => update({ priority: +e.target.value })}
          />
          <label>
            <input
              type="checkbox"
              checked={form.sensitive}
              onChange={(e) => update({ sensitive: e.target.checked })}
            />
            {l(...ui55.common.uiCase)}
          </label>
          <label>
            <input
              type="checkbox"
              checked={form.whole}
              onChange={(e) => update({ whole: e.target.checked })}
            />
            {l(...ui55.common.uiWord)}
          </label>
        </div>
        <input
          placeholder={l(...ui55.korean.uiAlternativesCommaSeparated)}
          value={form.alternatives?.join(',') ?? ''}
          onChange={(e) => update({ alternatives: e.target.value.split(',') })}
        />
      </details>
      <div className="v-line">
        <button
          className="v-blue"
          data-testid="ko-add"
          onClick={() =>
            run(async () => {
              const row = entry.parse({
                ...form,
                alternatives: form.alternatives?.map((a) => a.trim()).filter(Boolean),
                id: id || undefined,
                target: id
                  ? form.target
                  : form.scope === 'voice'
                    ? s.speaker
                    : form.scope === 'sentence'
                      ? s.id
                      : undefined,
                updated: new Date().toISOString()
              })
              const others = list.filter((a) => a.id !== id)
              const result = merge(others, [row])
              if (result.duplicates || result.conflict) {
                msg(l(...ui55.korean.uiDuplicateOrConflictingEntry))
                return
              }
              await commit([...others, row])
            })
          }
        >
          {id ? l(...ui55.common.uiUpdate2) : l(...ui55.korean.uiAdd)}
        </button>
        {id && (
          <button
            onClick={() => {
              choose('')
              update({ id: undefined })
            }}
          >
            {l(...ui55.common.uiDuplicate)}
          </button>
        )}
        <button
          onClick={() =>
            run(async () => {
              const r = await send({ op: 'importDictionary' })
              if (r.entries) {
                const rows = r.entries.map((a) => ({ ...a, scope: 'project' as const, target: undefined }))
                merge(list, rows)
                preview(rows)
              }
            })
          }
        >
          {l(...ui55.common.uiImport)}
        </button>
        <select value={format} onChange={(e) => fmt(e.target.value as typeof format)}>
          <option>json</option>
          <option>csv</option>
          <option>txt</option>
        </select>
        <button
          onClick={() =>
            run(async () => {
              const r = await send({ op: 'exportDictionary', entries: list, format })
              if (r.path) msg(r.path)
            })
          }
        >
          {l(...ui55.korean.uiExportUserEntries)}
        </button>
      </div>
      {check && imported && (
        <div className="v-card">
          <small>
            {imported.length} · {l(...ui55.common.uiDuplicates)} {check.duplicates} ·{' '}
            {l(...ui55.common.uiConflicts)} {check.conflict}
          </small>
          <Results
            rows={imported}
            render={(a) => (
              <span>
                {a.original} → {a.spoken}
              </span>
            )}
          />
          <button
            onClick={() =>
              run(async () => {
                await commit(check.rows)
                preview(undefined)
              })
            }
          >
            {l(...ui55.korean.uiMergeSkipDuplicates)}
          </button>
          <button
            disabled={!check.conflict}
            onClick={() =>
              run(async () => {
                await commit(merge(list, imported, true).rows)
                preview(undefined)
              })
            }
          >
            {l(...ui55.korean.uiReplaceConflicts)}
          </button>
          <button onClick={() => preview(undefined)}>{l(...ui55.common.uiCancel)}</button>
        </div>
      )}
      <small>{status}</small>
      <div className="v-line">
        <input
          placeholder={l(...ui55.korean.uiSearch)}
          value={filter}
          onChange={(e) => find(e.target.value)}
        />
        <select value={category} onChange={(e) => cat(e.target.value)}>
          <option value="">{l(...ui55.common.uiAll)}</option>
          {[...new Set([...list, ...bank].map((a) => a.category))].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      <Results<Entry | (typeof bank)[number]>
        key={category + '|' + filter}
        rows={[...entries, ...built]}
        render={(x) => {
          if ('id' in x) {
            const e = x
            return (
              <div key={e.id} className="v-line">
                <button
                  onClick={() => {
                    choose(e.id)
                    patch(e)
                  }}
                >
                  {e.original} → {e.spoken}
                </button>
                <small>
                  {l(
                    e.scope,
                    { sentence: '문장', project: '프로젝트', voice: '화자', global: '전역' }[e.scope]
                  )}
                </small>
                <button
                  onClick={() =>
                    run(() => commit(list.map((a) => (a.id === e.id ? { ...a, enabled: !e.enabled } : a))))
                  }
                >
                  {e.enabled ? l(...ui55.common.uiDisable2) : l(...ui55.korean.uiEnable)}
                </button>
                <button onClick={() => run(() => commit(list.filter((a) => a.id !== e.id)))}>
                  {l(...ui55.common.uiDelete)}
                </button>
              </div>
            )
          }
          return (
            <button
              key={x.original}
              onClick={() => {
                choose('')
                patch({
                  original: x.original,
                  spoken: x.spoken,
                  category: x.category,
                  scope: 'project',
                  whole: true,
                  sensitive: true
                })
              }}
            >
              {x.original} → {x.spoken}
            </button>
          )
        }}
      />
      <small>
        {l(...ui55.korean.uiMatches)} {entries.length + built.length} ·{' '}
        {l(...ui55.korean.uiReviewBuiltInReadingsBeforeUse)}
      </small>
    </div>
  )
}
