import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useRef, useState, useEffect } from 'react'
import { type Session } from './session'
import { type Loaded, area } from '../../../shared/visualization/import'
import { type VisualizationDataset as D, statuses } from '../../../shared/visualization/model'
import { researchData } from '../../../shared/visualization/director'
import { makeData } from '../../../shared/visualization/values'
import { makeItem, metric, modes, type Criterion } from '../../../shared/ranking/model'
import { normalizeWeights, years, timed, manual } from '../../../shared/ranking/calculate'
import { importData } from '../../../shared/ranking/input'
import { fields, suggested } from '../../../shared/ranking/catalog'
import { useDesk } from '../research/state'
import { impacted } from '../../../shared/ranking/planning'
export function Data({ s }: { s: Session }) {
  const { ko, l, r, p, update, tell, pick } = s,
    lib = useDesk((q) => q.lib)
  const [input, write] = useState(''),
    [data, set] = useState<Loaded>(),
    [ix, choose] = useState(0)
  const worker = useRef<Worker | null>(null)
  useEffect(() => () => worker.current?.terminate(), [])
  function parse(bytes: Uint8Array, name: string) {
    worker.current?.terminate()
    const w = (worker.current = new Worker(new URL('../visualization/parse.worker.ts', import.meta.url), {
      type: 'module'
    }))
    w.onmessage = ({ data }: MessageEvent<Loaded & { error?: string }>) => {
      w.terminate()
      if (data.error || (!data.data && !data.sheets?.length)) tell(l(...ui55.ranking.uiCheckTheTable))
      else {
        set(data)
        choose(0)
      }
    }
    w.onerror = () => tell(l(...ui55.ranking.uiCouldNotParseFile))
    w.postMessage({ bytes, name, path: '', property: 'name', encoding: '', delimiter: '' })
  }
  function use(d: D) {
    try {
      if (r.items.length && !confirm(l(...ui55.ranking.uiReplaceTheCurrentDraftTableAnd))) return
      s.paste(importData(r, d))
      set(undefined)
    } catch (e) {
      s.fail(e)
    }
  }
  return (
    <>
      <div className="rk-line">
        <button
          data-testid="rk-import"
          onClick={async () => {
            const res = await window.studio!.dataFile({ op: 'open' })
            if (typeof res === 'object') parse(res.bytes, res.name)
            else if (res !== 'cancelled') tell(l(...ui55.ranking.uiFileNotAvailable))
          }}
        >
          CSV · XLSX · JSON
        </button>
        <button
          data-testid="rk-add"
          onClick={() => {
            const i = makeItem()
            update({ items: [...r.items, i] })
            pick(i.id)
          }}
        >
          ＋ {l(...ui55.ranking.uiItem)}
        </button>
      </div>
      <textarea
        placeholder={l(...ui55.ranking.uiPasteATableWithHeaders)}
        value={input}
        onChange={(e) => write(e.target.value)}
      />
      <button
        disabled={!input.trim()}
        onClick={() =>
          parse(new TextEncoder().encode(input), /^[\s]*[\[{]/.test(input) ? 'paste.json' : 'paste.csv')
        }
      >
        {l(...ui55.ranking.uiReadClipboardText)}
      </button>
      {data && (
        <div className="rk-box">
          {data.sheets.length > 0 && (
            <select value={ix} onChange={(e) => choose(+e.target.value)}>
              {data.sheets.map((x, j) => (
                <option key={j} value={j}>
                  {x.name} · {x.rows.length}
                </option>
              ))}
            </select>
          )}
          <button
            data-testid="rk-accept"
            onClick={() => {
              try {
                if (data.data) use(data.data)
                else {
                  const sheet = data.sheets[ix]
                  if (sheet.uncached) throw Error('missing')
                  const a = area(sheet, '', true, true)
                  use(makeData(p.id, a.header, a.rows, sheet.name, 'Import'))
                }
              } catch (e) {
                s.fail(e)
              }
            }}
          >
            {l(...ui55.ranking.uiImportTable)}
          </button>
        </div>
      )}
      <details>
        <summary>{l(...ui55.ranking.uiProjectTablesAndApprovedResearch)}</summary>
        {p.sequences.flatMap((seq) =>
          seq.tracks.flatMap((t) =>
            t.clips.flatMap((c) => {
              const d = c.type === 'text' && c.text.motionGraphic?.visualization?.data
              return d
                ? [
                    <button key={c.id} onClick={() => use(d)}>
                      {d.name}
                    </button>
                  ]
                : []
            })
          )
        )}
        {p.ai?.research?.studies.flatMap((st) =>
          st.datasets
            .filter((d) => d.approved)
            .map((d) => {
              const grid = lib.get(d.key)?.tables[d.table]
              return (
                <button
                  key={st.id + d.key + d.table}
                  disabled={!grid}
                  onClick={() => {
                    if (grid) use(researchData(st, d.key, d.table, grid))
                  }}
                >
                  {d.meta.title || d.key}
                  {!grid && l(...ui55.ranking.uiOpenInResearch)}
                </button>
              )
            })
        )}
      </details>
      <p>{l(...ui55.ranking.uiFirstColumnForNamesNumericColumns)}</p>
      {r.items.length > 0 && (
        <div className="rk-scroll">
          <table>
            <thead>
              <tr>
                <th>{l(...ui55.ranking.uiItem)}</th>
                {r.criteria.map((c) => (
                  <th key={c.id}>{c.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.items.slice(0, 100).map((i, j) => (
                <tr key={i.id} onClick={() => pick(i.id)}>
                  <td>
                    <input
                      data-testid={'rk-name-' + j}
                      disabled={i.locked}
                      value={i.title}
                      onChange={(e) =>
                        update({ items: r.items.map((x) => (x === i ? { ...i, title: e.target.value } : x)) })
                      }
                    />
                  </td>
                  {r.criteria.map((c) => (
                    <td key={c.id}>
                      <input
                        disabled={i.locked}
                        type="number"
                        value={i.values[c.id] ?? ''}
                        onChange={(e) =>
                          update({
                            items: r.items.map((x) =>
                              x === i
                                ? {
                                    ...i,
                                    values: {
                                      ...i.values,
                                      [c.id]: e.target.value === '' ? null : +e.target.value
                                    }
                                  }
                                : x
                            )
                          })
                        }
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <small>{ko ? '표에는 처음 100개까지 표시합니다.' : 'The grid displays the first 100 rows.'}</small>
    </>
  )
}
export function Row({ s }: { s: Session }) {
  const { l, ko, r, item: i, row, t, update, result } = s
  const [field, name] = useState('')
  if (!i) return null
  const sc = result.ranked.find((x) => x.id === i.id)
  return (
    <section>
      <h3>
        {l(...ui55.ranking.uiEntry)} {sc ? ' · ' + sc.rank : ''}
      </h3>
      <label>
        <input
          type="checkbox"
          checked={i.locked}
          onChange={(e) => {
            const locked = e.target.checked
            update({
              items: r.items.map((x) => (x === i ? { ...x, locked } : x)),
              chapters: r.chapters.map((c) => (c.item === i.id ? { ...c, locked } : c))
            })
          }}
        />
        {l(...ui55.ranking.uiLockEntry)}
      </label>
      <fieldset disabled={i.locked}>
        <label>
          {l(...ui55.common.uiName)}
          <input data-testid="rk-title" value={i.title} onChange={(e) => row({ title: e.target.value })} />
        </label>
        <label>
          {l(...ui55.common.uiDescription)}
          <textarea value={i.subtitle} onChange={(e) => row({ subtitle: e.target.value })} />
        </label>
        {manual(r) && (
          <label>
            {l(...ui55.ranking.uiRank)}
            <input
              type="number"
              min={1}
              value={i.rank ?? ''}
              onChange={(e) => row({ rank: +e.target.value })}
            />
          </label>
        )}
        {r.criteria.map((c) => (
          <label key={c.id}>
            {c.name} {c.unit}
            <input
              type="number"
              value={i.values[c.id] ?? ''}
              onChange={(e) =>
                row({ values: { ...i.values, [c.id]: e.target.value === '' ? null : +e.target.value } })
              }
            />
          </label>
        ))}
        {sc?.breakdown.map((b) => (
          <small key={b.key}>
            {r.criteria.find((c) => c.id === b.key)?.name} · {b.raw} → {b.score} × {+b.weight.toFixed(2)}% ={' '}
            {+b.points.toFixed(3)}
          </small>
        ))}
        {r.original?.origin === 'Research' && (
          <label>
            {l(...ui55.ranking.uiReviewedEvidence)}
            <select
              value={i.evidence ?? ''}
              onChange={(e) => {
                const v = s.p.ai?.research?.studies
                  .flatMap((st) => st.evidence)
                  .find((x) => x.id === e.target.value)
                row({ claim: v?.claim, evidence: v?.id })
              }}
            >
              <option value="">{t('None')}</option>
              {s.p.ai?.research?.studies
                .filter((st) => r.original?.id.startsWith(st.id + '/'))
                .flatMap((st) =>
                  st.evidence
                    .filter((e) => e.reviewed && e.checked)
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.claim}
                      </option>
                    ))
                )}
            </select>
          </label>
        )}
        <label>
          {l(...ui55.ranking.uiSource)}
          <input
            value={i.source.publisher}
            onChange={(e) => row({ source: { ...i.source, publisher: e.target.value } })}
          />
        </label>
        <label>
          {l(...ui55.ranking.uiPeriod)}
          <input
            value={i.source.period}
            onChange={(e) => row({ source: { ...i.source, period: e.target.value } })}
          />
        </label>
        <select
          value={i.source.status}
          onChange={(e) => row({ source: { ...i.source, status: e.target.value as typeof i.source.status } })}
        >
          {statuses.map((x) => (
            <option key={x} value={x}>
              {t(x)}
            </option>
          ))}
        </select>
        <label>
          <input type="checkbox" checked={i.forecast} onChange={(e) => row({ forecast: e.target.checked })} />
          {l(...ui55.ranking.uiForecast)}
        </label>
        <details>
          <summary>{l(...ui55.ranking.uiFactsAliasesAndTieSettings)}</summary>
          {(['url', 'publication', 'method', 'notes'] as const).map((k, j) => (
            <label key={k}>
              {l(k, ['주소', '발행일', '방법', '참고'][j])}
              <input
                value={i.source[k]}
                onChange={(e) => row({ source: { ...i.source, [k]: e.target.value } })}
              />
            </label>
          ))}
          <label>
            {l(...ui55.ranking.uiAliasesCommaSeparated)}
            <input value={i.aliases} onChange={(e) => row({ aliases: e.target.value })} />
          </label>
          <label>
            {l(...ui55.common.uiGroup)}
            <input value={i.group} onChange={(e) => row({ group: e.target.value })} />
          </label>
          <label>
            {l(...ui55.ranking.uiTiePriority)}
            <input type="number" value={i.priority} onChange={(e) => row({ priority: +e.target.value })} />
          </label>
          <label>
            <input type="checkbox" checked={i.chosen} onChange={(e) => row({ chosen: e.target.checked })} />
            {l(...ui55.ranking.uiIncludeAtCutoff)}
          </label>
          <label>
            <input type="checkbox" checked={i.hidden} onChange={(e) => row({ hidden: e.target.checked })} />
            {l(...ui55.ranking.uiHideUntilRevealed)}
          </label>
          <label>
            {l(...ui55.ranking.uiDurationInSeconds)}
            <input
              type="number"
              min="0"
              value={i.duration}
              onChange={(e) => row({ duration: +e.target.value })}
            />
          </label>
          {Object.entries(i.facts).map(([k, v]) => (
            <label key={k}>
              {k}
              <textarea value={v} onChange={(e) => row({ facts: { ...i.facts, [k]: e.target.value } })} />
            </label>
          ))}
          <datalist id="rk-fields">
            {fields.map(([a, b]) => (
              <option key={a}>{ko ? b : a}</option>
            ))}
          </datalist>
          <input
            list="rk-fields"
            placeholder={suggested[r.category][+ko]}
            value={field}
            onChange={(e) => name(e.target.value)}
          />
          <button
            disabled={!field.trim() || Object.hasOwn(i.facts, field)}
            onClick={() => {
              row({ facts: { ...i.facts, [field]: '' } })
              name('')
            }}
          >
            ＋ {l(...ui55.ranking.uiFact)}
          </button>
        </details>
        <button onClick={() => update({ items: r.items.filter((x) => x !== i) })}>
          {l(...ui55.ranking.uiRemoveEntry)}
        </button>
      </fieldset>
    </section>
  )
}
export function Criteria({ s }: { s: Session }) {
  const uiText55 = useLocaleText()

  const { l, r, t, update } = s
  const total = r.criteria.reduce((a, c) => a + (c.enabled ? c.weight : 0), 0)
  return (
    <>
      <select
        data-testid="rk-mode"
        value={r.mode}
        onChange={(e) => update({ mode: e.target.value as typeof r.mode })}
      >
        {modes.map((m) => (
          <option key={m} value={m}>
            {t(m)}
          </option>
        ))}
      </select>
      {timed(r) && (
        <select value={r.year} onChange={(e) => update({ year: e.target.value })}>
          <option value="">{l(...ui55.ranking.uiLatest)}</option>
          {years(r).map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
      )}
      {r.criteria.map((c, j) => {
        const patch = (q: Partial<Criterion>) =>
          update({ criteria: r.criteria.map((i) => (i === c ? { ...i, ...q } : i)) })
        return (
          <div className="rk-box" key={c.id}>
            <div className="rk-line">
              <input type="checkbox" checked={c.enabled} onChange={() => patch({ enabled: !c.enabled })} />
              <input value={c.name} onChange={(e) => patch({ name: e.target.value })} />
              <input
                placeholder={l(...ui55.common.uiUnit)}
                value={c.unit}
                onChange={(e) => patch({ unit: e.target.value })}
              />
              <input
                data-testid={'rk-weight-' + j}
                type="number"
                min={0}
                max={100}
                value={c.weight}
                onChange={(e) => patch({ weight: +e.target.value })}
              />
              %
              <button
                aria-label={uiText55('aRemove')}
                onClick={() => update({ criteria: r.criteria.filter((i) => i !== c) })}
              >
                −
              </button>
            </div>
            <div className="rk-line">
              <select
                value={c.method}
                onChange={(e) => patch({ method: e.target.value as Criterion['method'] })}
              >
                {['MinMax', 'Range', 'Percentile', 'Score'].map((x) => (
                  <option key={x} value={x}>
                    {t(x)}
                  </option>
                ))}
              </select>
              <select value={+c.ascending} onChange={(e) => patch({ ascending: !!+e.target.value })}>
                <option value={0}>{l(...ui55.ranking.uiHigherFirst)}</option>
                <option value={1}>{l(...ui55.ranking.uiLowerFirst)}</option>
              </select>
              <select
                value={c.missing}
                onChange={(e) => patch({ missing: e.target.value as Criterion['missing'] })}
              >
                <option value="Error">{l(...ui55.ranking.uiRequireAll)}</option>
                <option value="Exclude">{l(...ui55.ranking.uiExcludeMissing)}</option>
              </select>
            </div>
            {c.method === 'Range' && (
              <div className="rk-line">
                {['min', 'max'].map((k) => (
                  <input
                    key={k}
                    type="number"
                    value={k === 'min' ? c.min : c.max}
                    onChange={(e) => patch({ [k]: +e.target.value })}
                  />
                ))}
              </div>
            )}
            <div className="rk-line">
              <input
                value={c.source}
                placeholder={l(...ui55.ranking.uiSource2)}
                onChange={(e) => patch({ source: e.target.value })}
              />
              <label>
                {l(...ui55.ranking.uiDigits)}
                <input
                  type="number"
                  min="0"
                  max="6"
                  value={c.digits}
                  onChange={(e) => patch({ digits: +e.target.value })}
                />
              </label>
            </div>
          </div>
        )
      })}
      <div className="rk-line">
        <button onClick={() => update({ criteria: [...r.criteria, metric('')] })}>
          ＋ {l(...ui55.ranking.uiMetric)}
        </button>
        <button disabled={!total} onClick={() => update({ criteria: normalizeWeights(r.criteria) })}>
          {+total.toFixed(2)}% → 100%
        </button>
      </div>
      <p>
        {l(...ui55.ranking.uiImpacted)} · {impacted(r).slice(0, 20).join(', ')}
      </p>
    </>
  )
}
