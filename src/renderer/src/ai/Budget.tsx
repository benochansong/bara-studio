import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { useProjectStore } from '../stores/editor'
import { useLabel, ko } from '../components/engine/state'
import { useAI, call, config } from './state'
import { useWord } from './labels'
import { costs } from '../../../shared/ai/config'
export function Budget() {
  const l = useLabel(),
    w = useWord(),
    { info } = useAI()
  const [c, edit] = useState(info.settings)
  return (
    <>
      <h2>{l(...ui55.ai.uiExternalAIControls)}</h2>
      {info.cloud?.blocked && <strong>{l(...ui55.ai.uiUsageLedgerUnavailableSendingBlocked)}</strong>}
      <p>{l(...ui55.ai.uiUsdEstimatesBasedOnYourRates)}</p>
      <div className="ai-grid">
        <section>
          {(['paid', 'externalContext', 'uploads'] as const).map((k, i) => (
            <label key={k}>
              {
                l(
                  'Allow paid requests|Allow selected context|Allow attachments',
                  '유료 요청 허용|선택 문맥 전송 허용|첨부 허용'
                ).split('|')[i]
              }
              <input type="checkbox" checked={c[k]} onChange={(e) => edit({ ...c, [k]: e.target.checked })} />
            </label>
          ))}
          {costs.map((k) => (
            <label key={k}>
              {w(k)} USD
              <input
                type="number"
                min="0"
                value={c[k]}
                onChange={(e) => edit({ ...c, [k]: +e.target.value })}
              />
            </label>
          ))}
        </section>
        <section>
          {([...(['weekly', 'byProvider', 'modelTokens', 'rpm', 'tpm', 'warn'] as const)] as const).map(
            (k) => (
              <label key={k}>
                {w(k)}
                <input
                  type="number"
                  min="0"
                  value={c[k]}
                  onChange={(e) => edit({ ...c, [k]: +e.target.value })}
                />
              </label>
            )
          )}
          <label>
            {l(...ui55.ai.uiManualExchangeRate)}
            <input
              type="checkbox"
              checked={!!c.krw}
              onChange={(e) =>
                edit({
                  ...c,
                  krw: e.target.checked
                    ? { rate: 0, date: new Date().toISOString().slice(0, 10), source: '' }
                    : undefined
                })
              }
            />
          </label>
          {c.krw &&
            (['rate', 'date', 'source'] as const).map((k, i) => (
              <label key={k}>
                {l('KRW / USD|Date|Source', 'KRW / USD|날짜|출처').split('|')[i]}
                <input
                  type={i === 0 ? 'number' : i === 1 ? 'date' : 'text'}
                  value={c.krw?.[k]}
                  onChange={(e) =>
                    edit({ ...c, krw: { ...c.krw!, [k]: i ? e.target.value : +e.target.value } })
                  }
                />
              </label>
            ))}
        </section>
      </div>
      <button className="primary" onClick={() => config(c)}>
        {l(...ui55.ai.uiSaveBudget)}
      </button>
      <Dashboard />
    </>
  )
}
export function Dashboard() {
  const p = useProjectStore((x) => x.project),
    l = useLabel(),
    w = useWord(),
    { cloud, settings: c } = useAI((x) => x.info)
  const [from, start] = useState(''),
    [to, end] = useState(''),
    [q, search] = useState(''),
    [mine, only] = useState(false),
    [group, pick] = useState(0)
  const rows = cloud?.charges ?? [],
    day = (t: number) => new Date(t).toISOString().slice(0, 10)
  const list = rows.filter(
    (x) =>
      (!mine || x.project === p.id) &&
      (!from || day(x.at) >= from) &&
      (!to || day(x.at) <= to) &&
      (x.model.provider + ' ' + x.model.model).includes(q)
  )
  const month = rows.reduce(
    (n, x) =>
      n +
      (new Date(x.at).toDateString().slice(4, 7) === new Date().toDateString().slice(4, 7) &&
      new Date(x.at).getFullYear() === new Date().getFullYear()
        ? x.amount
        : 0),
    0
  )
  const totals = new Map<string, number>()
  for (const x of list) {
    const key = [day(x.at), x.model.provider, x.model.model, x.project, w(x.task)][group]
    totals.set(key, (totals.get(key) ?? 0) + x.amount)
  }
  return (
    <>
      <h3>
        {l(...ui55.ai.uiMonthlyEstimatesInclUnsettled)} · USD {month.toFixed(6)} / {c.monthly}{' '}
        {c.krw && '≈ ' + Math.round(c.krw.rate * month) + ' KRW'}
      </h3>
      <progress value={month} max={c.monthly || 1} />

      <div className="ai-row">
        <input type="date" value={from} onChange={(e) => start(e.target.value)} />
        <input type="date" value={to} onChange={(e) => end(e.target.value)} />
        <input
          value={q}
          onChange={(e) => search(e.target.value)}
          placeholder={l(...ui55.ai.uiProviderOrModel)}
        />
        <button aria-pressed={mine} onClick={() => only(!mine)}>
          {w('project')}
        </button>
        <select value={group} onChange={(e) => pick(+e.target.value)}>
          {l('Day UTC|Provider|Model|Project|Task', '날짜 UTC|서비스|모델|프로젝트|작업')
            .split('|')
            .map((v, i) => (
              <option value={i} key={v}>
                {v}
              </option>
            ))}
        </select>
        <button onClick={() => call({ op: 'cloud', provider: 'custom', action: 'csv', ko: ko() })}>
          {l(...ui55.ai.uiAllCharges)} CSV
        </button>
      </div>
      {!list.length && <p>{l(...ui55.ai.uiNoExternalUsageForThisPeriod)}</p>}
      {[...totals].map(([k, v]) => (
        <label key={k}>
          {k} · USD {v.toFixed(6)}
          <progress value={v} max={Math.max(0.000001, ...totals.values())} />
        </label>
      ))}
      {list.slice(0, 100).map((x) => (
        <p key={x.id}>
          {day(x.at)} · {x.model.provider} · {x.model.model} · {x.input ?? '—'} / {x.output ?? '—'} ·{' '}
          {w(x.state)} USD {x.amount.toFixed(6)}
        </p>
      ))}
    </>
  )
}
