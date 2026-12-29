import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { useLabel } from '../components/engine/state'
import { openAI } from '../ai/state'

import { book } from '../script/session'
import { useDesk, set, useStudy, job, save, loadSource, local } from './state'
import { ask, vector, models } from './assist'
import { type Hit, valid, index } from '../../../shared/research/retrieve'
import { compare, numbers } from '../../../shared/research/numbers'
import { relations } from '../../../shared/research/model'
import {
  claimList,
  compose,
  link,
  updateDoc,
  locator,
  currentEvidence
} from '../../../shared/research/evidence'
import { toggle } from './state'

type Props = { hits: Hit[] }
function Findings({ flags }: { flags: string[] }) {
  const l = useLabel()
  const words: Record<string, string> = {
    period: '연도',
    amount: '수치',
    unit: '단위',
    statistic: '통계 유형',
    basis: '통계 기준',
    missing: '근거 부족',
    forecast: '전망',
    quote: '인용',
    excess: '과장',
    unsupported: '원문에 없는 수치',
    scope: '범위'
  }
  return (
    <small className={flags.length ? 'warn' : ''}>
      {flags.length
        ? '⚠ ' + l(...ui55.research.uiCheck) + flags.map((x) => l(x, words[x] ?? x)).join(' · ')
        : l(...ui55.research.uiCompareContextManually)}
    </small>
  )
}
function Passages({ hits, base }: { hits: Hit[]; base?: string }) {
  const s = useStudy(),
    v = useDesk(),
    l = useLabel()
  return (
    <>
      {hits.slice(0, v.limit).map((h, i) => {
        const a = s.sources.find((x) => x.id === h.source)
        if (!a) return null
        const first = s.sources.find((x) => x.id === hits[0].source)
        const flags = compare(base ?? hits[0].quote, h.quote, a.reference)
        if (
          !base &&
          first &&
          ['population', 'country', 'sample', 'method', 'unit', 'reference'].some(
            (k) => first[k as keyof typeof first] && a[k as keyof typeof a] !== first[k as keyof typeof first]
          )
        )
          flags.push('scope')
        return (
          <article key={i}>
            <small>
              {a.title} · {a.publisher} · {locator(h)}
            </small>
            <button className="ai-link" onClick={() => loadSource(a, h)}>
              {h.quote}
            </button>
            <small>
              {[
                a.published,
                a.reference,
                a.population,
                a.country,
                a.method,
                a.sample,
                ...numbers(h.quote).map((x) => x.value + ' ' + x.unit)
              ]
                .filter(Boolean)
                .join(' · ')}
            </small>
            <Findings flags={flags} />
            <button aria-pressed={v.marks.includes(h)} onClick={() => toggle(h)}>
              {l(...ui55.research.uiSelectRemove)}
            </button>
          </article>
        )
      })}
      {hits.length > v.limit && <button onClick={() => set({ limit: v.limit + 30 })}>+30</button>}
    </>
  )
}
export function Snippets({ hits }: Props) {
  const v = useDesk(),
    l = useLabel(),
    [exact, mode] = useState(false),
    [one, scope] = useState(false)
  const pool = one ? hits.filter((h) => h.source === v.source) : hits,
    found = index(pool)(v.query, exact, 1000)
  if (v.tab === 'Compare')
    return (
      <>
        <h3>{l(...ui55.research.uiCompareToFirstExcerptDifferentPeriods)}</h3>
        <Passages hits={v.marks.length ? v.marks : found} />
      </>
    )
  return (
    <>
      <input
        value={v.query}
        onChange={(e) => set({ query: e.target.value })}
        placeholder={l(...ui55.research.uiSearchLoadedDocuments)}
      />
      <button aria-pressed={exact} onClick={() => mode(!exact)}>
        {l(...ui55.research.uiExactPhrase)}
      </button>
      <button aria-pressed={one} onClick={() => scope(!one)}>
        {l(...ui55.research.uiThisDocument)}
      </button>
      {models().some((x) => x.local && x.capabilities.includes('embedding')) && (
        <>
          <button onClick={() => vector(pool, false)}>{l(...ui55.research.uiSemanticSample)}</button>
          <button onClick={() => vector(found, true)}>{l(...ui55.research.uiHybridSample)}</button>
        </>
      )}
      {!found.length ? (
        <p>{l(...ui55.research.uiInsufficientEvidenceOpenLocalDocumentsOr)}</p>
      ) : (
        <Passages hits={found} />
      )}
    </>
  )
}
export function Review({ hits }: Props) {
  const l = useLabel(),
    s = useStudy(),
    v = useDesk(),
    b = book(),
    d = b.draft,
    items = claimList(d),
    r = items.find((x) => x.v.id === v.sentence && x.index === v.claim) ?? items[0]
  const [edit, draft] = useState(''),
    [relation, pick] = useState(4)
  if (!r) return <button onClick={() => openAI('writer')}>{l(...ui55.research.uiOpenAScriptFirst)}</button>
  const linked = currentEvidence(s, d, r.v)
  const change = (evidence: typeof s.evidence) =>
    job(() => {
      const a = { ...s, evidence }
      save(a, { ...b, draft: updateDoc(a, d, r.v.id) })
    })
  const query = v.query || r.claim
  return (
    <>
      <h3>{l(...ui55.research.uiScriptClaimsManualReview)}</h3>
      <select
        value={items.indexOf(r)}
        onChange={(e) => {
          const x = items[+e.target.value]
          set({ sentence: x.v.id, claim: x.index, query: '' })
          draft('')
        }}
      >
        {items.map((x, i) => (
          <option value={i} key={i}>
            {x.kinds.length ? '⚑ ' : ''}
            {x.claim.slice(0, 100)}
          </option>
        ))}
      </select>
      <p>{r.v.text}</p>
      <b>{r.claim}</b>
      {linked.map((e) => {
        const a = s.sources.find((x) => x.id === e.source)!
        return (
          <article key={e.id}>
            <button className="ai-link" onClick={() => loadSource(a, e)}>
              {a.title} · {locator(e)} · {e.quote}
            </button>
            <Findings flags={compare(e.claim, e.quote, a.reference)} />
            <small>
              {e.claim} ·{' '}
              {l(e.relation, '지지|일부 지지|반박|배경|부족|무관'.split('|')[relations.indexOf(e.relation)])}{' '}
              · {e.notes}
            </small>
            <button
              aria-pressed={e.reviewed}
              onClick={() =>
                change(s.evidence.map((x) => (x.id === e.id ? { ...x, reviewed: !x.reviewed } : x)))
              }
            >
              {l(...ui55.research.uiReviewed)}
            </button>
            <button
              disabled={
                e.relation !== 'Supports' ||
                !valid(e, s, v.lib) ||
                compare(e.claim, e.quote, a.reference).length > 0 ||
                v.lib.get(e.key)?.pages[e.page]?.scan
              }
              aria-pressed={e.checked}
              onClick={() =>
                change(s.evidence.map((x) => (x.id === e.id ? { ...x, checked: !x.checked } : x)))
              }
            >
              {l(...ui55.research.uiCheckedOriginal)}
            </button>
            <button onClick={() => change(s.evidence.filter((x) => x.id !== e.id))}>
              {l(...ui55.common.uiUnlink)}
            </button>
            <button
              onClick={() => {
                const from = numbers(r.claim).filter((x) => x.unit !== '년'),
                  to = numbers(e.quote).filter((x) => x.unit !== '년')
                draft(
                  from.length === 1 &&
                    to.length === 1 &&
                    from[0].unit === to[0].unit &&
                    compare(r.claim, e.quote, a.reference).every((x) => x === 'amount')
                    ? r.v.text.replace(from[0].raw, to[0].raw)
                    : r.v.text
                )
              }}
            >
              {l(...ui55.research.uiSuggestEdit)}
            </button>
          </article>
        )
      })}
      {edit && (
        <>
          <textarea value={edit} onChange={(e) => draft(e.target.value)} />
          <button
            disabled={!edit.trim() || edit === r.v.text}
            onClick={() =>
              job(() => {
                save(s, { ...b, draft: updateDoc(s, d, r.v.id, edit) })
                draft('')
              })
            }
          >
            {l(...ui55.research.uiApplyCorrection)}
          </button>
        </>
      )}
      <select value={relation} onChange={(e) => pick(+e.target.value)}>
        {relations.map((x, i) => (
          <option key={x} value={i}>
            {l(x, '지지|일부 지지|반박|배경|부족|무관'.split('|')[i])}
          </option>
        ))}
      </select>
      <button
        data-testid="rs-link"
        disabled={!v.marks.length}
        onClick={() =>
          job(() => {
            const a = {
              ...s,
              evidence: [
                ...s.evidence,
                ...v.marks.map((h) => link(s, d, r.v, h, v.lib, relations[relation], r.claim))
              ]
            }
            save(a, { ...b, draft: updateDoc(a, d, r.v.id) })
            set({ marks: [] })
          })
        }
      >
        {l(...ui55.research.uiAttachSelection)}
      </button>
      <input value={v.query} placeholder={r.claim} onChange={(e) => set({ query: e.target.value })} />
      <button onClick={() => set({ query: query.slice(0, 500), tab: 'Search' })}>
        {l(...ui55.research.uiFindSources)}
      </button>
      <Passages hits={index(hits)(query)} base={r.claim} />
    </>
  )
}
export function Analysis({ hits }: Props) {
  const l = useLabel(),
    s = useStudy(),
    v = useDesk(),
    isScript = v.tab === 'Script'
  const [mode, choose] = useState(0),
    [ids, select] = useState<string[]>([]),
    [strict, restrict] = useState(true)
  const [target, time] = useState(book().draft.settings.target)
  const modes = l(
    'One sentence|Three sentences|Five points|Detailed|By chapter|Statistics|Compare|Narration|Beginner|Expert|Question',
    '한 문장|세 문장|핵심 다섯 가지|상세|챕터별|통계|비교 분석|나레이션|초보자|전문가|질문'
  ).split('|')
  const pool = models().filter(
    (x) =>
      x.capabilities.includes('json') &&
      x.capabilities.includes('summary') &&
      (x.local || (!local() && s.depth !== 'Local'))
  )
  const selected = v.marks.length ? v.marks : v.query ? index(hits)(v.query, false, 6) : []
  const pending = s.answers.filter((x) => ids.includes(x.id))
  return (
    <>
      <h3>
        {isScript ? l(...ui55.research.uiResearchFirstDraft) : l(...ui55.research.uiAnalyzeSelectedExcerpts)}
      </h3>
      <select value={v.model} onChange={(e) => set({ model: e.target.value })}>
        <option value="">{l(...ui55.research.uiAutoLocal)}</option>
        {pool.map((x) => (
          <option key={x.provider + x.model} value={x.provider + '/' + x.model}>
            {x.provider} · {x.model}
          </option>
        ))}
      </select>
      <input
        placeholder={l(...ui55.research.uiAskAboutYourSources)}
        value={v.query}
        onChange={(e) => set({ query: e.target.value })}
      />
      <select value={mode} onChange={(e) => choose(+e.target.value)}>
        {modes.map((x, i) => (
          <option key={i} value={i}>
            {x}
          </option>
        ))}
      </select>
      <button
        className="primary"
        disabled={!selected.length}
        onClick={() => ask(isScript ? 'Narration · ' + s.topic : modes[mode], selected)}
      >
        {l(...ui55.research.uiGenerateFromExcerpts)} ({selected.length})
      </button>
      <small>{l(...ui55.research.uiAiSuggestionsOnlyVerifyWordingAnd)}</small>
      {isScript && (
        <>
          <button aria-pressed={strict} onClick={() => restrict(true)}>
            {l(...ui55.research.uiEvidenceConstrained)}
          </button>
          <button aria-pressed={!strict} onClick={() => restrict(false)}>
            {l(...ui55.research.uiSourceAssisted)}
          </button>
          <button onClick={() => openAI('writer')}>{l(...ui55.research.uiGeneralDraft)}</button>
          <label>
            {l(...ui55.common.uiTargetSeconds)}
            <input type="number" value={target} onChange={(e) => time(+e.target.value)} />
          </label>
          <button
            disabled={!pending.length}
            onClick={() =>
              job(() => {
                if (!confirm(l(...ui55.research.uiReplaceTheCurrentScriptWithSelected))) return
                const out = compose(s, book(), pending, v.lib, strict, target)
                save(out.study, out.book)
                openAI('writer')
              })
            }
          >
            {l(...ui55.research.uiApplyCheckedLines)}
          </button>
        </>
      )}
      {s.answers.slice(0, v.limit).map((x) => (
        <article key={x.id}>
          <small>
            {x.model} · {x.kind}
          </small>
          {isScript && (
            <input
              type="checkbox"
              checked={ids.includes(x.id)}
              onChange={() => select(ids.includes(x.id) ? ids.filter((id) => id !== x.id) : [...ids, x.id])}
            />
          )}
          {x.value}
          <Findings flags={x.warnings} />
          <button
            className="ai-link"
            onClick={() => {
              const a = s.sources.find((a) => a.id === x.source)
              if (a) void loadSource(a, x)
            }}
          >
            {s.sources.find((a) => a.id === x.source)?.title} · {locator(x)} · {x.quote}
          </button>
        </article>
      ))}
      <Passages hits={selected} />
    </>
  )
}
