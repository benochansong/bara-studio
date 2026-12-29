import { ui55 } from '../i18n/labels'
import { planWithAI } from './assist'
import { useState } from 'react'
import { useLabel } from '../components/engine/state'
import { providers } from '../../../shared/research/ipc'
import { directory, plan } from '../../../shared/research/directory'
import { depths } from '../../../shared/research/model'
import { useDesk, set, patch, useStudy, request, job, local, importDocs } from './state'
export function Search() {
  const l = useLabel(),
    s = useStudy(),
    v = useDesk()
  const [provider, choose] = useState<(typeof providers)[number]>('Wikipedia'),
    [endpoint, url] = useState(''),
    [token, key] = useState('')
  const locked = local() || s.depth === 'Local'
  function search() {
    return job(async (check) => {
      const query = {
        term: v.query,
        provider,
        endpoint,
        token: provider === 'Brave' ? token : undefined,
        limit: s.limit,
        country: s.country,
        from: s.from,
        to: s.to,
        depth: s.depth,
        language: s.language,
        exclude: s.exclude,
        domains: s.domains,
        omit: s.omit
      }
      key('')
      set({ results: [] })
      const results = (await request({ kind: 'search', query })).results ?? []
      check()
      patch({
        searches: [{ q: v.query, provider, count: results.length, at: Date.now() }, ...s.searches].slice(
          0,
          200
        )
      })
      set({ results, message: results.length ? '' : 'empty' })
    })
  }
  return (
    <>
      <h3>{l(...ui55.research.uiResearchQuestion)}</h3>
      <input
        data-testid="rs-topic"
        maxLength={500}
        placeholder={l(...ui55.common.uiVideoTopic)}
        value={s.topic}
        onChange={(e) => patch({ topic: e.target.value }, 'topic')}
      />
      <div className="ai-row">
        <select value={s.depth} onChange={(e) => patch({ depth: depths[e.target.selectedIndex] })}>
          {depths.map((k, i) => (
            <option key={k} value={k}>
              {l(k, '빠르게|표준|심층|로컬|공식 기관|사용자 지정'.split('|')[i])}
            </option>
          ))}
        </select>
        <select
          value={s.language}
          onChange={(e) => patch({ language: e.target.value === 'ko' ? 'ko' : 'en' })}
        >
          <option value="ko">한국어</option>
          <option value="en">English</option>
        </select>
        <button
          onClick={() =>
            job(() => {
              const queries = plan(s)
              patch({ queries })
              set({ query: queries.split('\n')[0] })
            })
          }
        >
          {l(...ui55.research.uiPlanQueries)}
        </button>
      </div>
      <button onClick={planWithAI}>{l(...ui55.research.uiSuggestQueriesLocalAI)}</button>
      <details open={v.step || undefined}>
        <summary>{l(...ui55.research.uiScopeDatesLimits)}</summary>
        <div className="rs-fields">
          {(
            [
              'title',
              'description',
              'country',
              'types',
              'keywords',
              'exclude',
              'domains',
              'omit',
              'from',
              'to',
              'seconds',
              'limit'
            ] as const
          ).map((k, i) => (
            <label key={k}>
              {l(
                'Title|Purpose|Country|Source types|Keywords|Exclude|Only domains|Omit domains|Published from|Through|Timeout (s)|Results'.split(
                  '|'
                )[i],
                '제목|목적|국가|자료 유형|키워드|제외어|허용 도메인|제외 도메인|발행 시작|종료|시간 제한(초)|결과 수'.split(
                  '|'
                )[i]
              )}
              <input
                type={i >= 10 ? 'number' : i >= 8 ? 'date' : 'text'}
                value={s[k]}
                onChange={(e) => patch({ [k]: i >= 10 ? +e.target.value : e.target.value }, k)}
              />
            </label>
          ))}
        </div>
      </details>
      <textarea
        rows={4}
        placeholder={l(...ui55.research.uiEditablePromptsNotSearchResults)}
        value={s.queries}
        onChange={(e) => patch({ queries: e.target.value }, 'queries')}
      />
      {s.queries && (
        <select value="" onChange={(e) => set({ query: e.target.value })}>
          <option value="">{l(...ui55.research.uiChooseAQuery)}</option>
          {s.queries.split('\n').map((x, i) => (
            <option key={i}>{x}</option>
          ))}
        </select>
      )}
      <h3>{l(...ui55.research.uiSearchOneRequest)}</h3>
      <input
        data-testid="rs-query"
        value={v.query}
        maxLength={500}
        onChange={(e) => set({ query: e.target.value })}
      />
      <div className="ai-row">
        <button onClick={() => set({ tab: 'Evidence' })}>{l(...ui55.research.uiSearchLocalFiles)}</button>
        <select value={provider} onChange={(e) => choose(providers[e.target.selectedIndex])}>
          {providers.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <button
          data-testid="rs-web"
          className="primary"
          disabled={locked || !v.query.trim()}
          onClick={search}
        >
          {l(...ui55.research.uiSearchOnline)}
        </button>
      </div>
      {['RSS', 'Custom'].includes(provider) && (
        <input value={endpoint} placeholder="https://" onChange={(e) => url(e.target.value)} />
      )}
      {provider === 'World Bank' && <small>{l(...ui55.research.uiEnterAnIndicatorCodeEG)}</small>}
      {provider === 'Brave' && (
        <input
          type="password"
          autoComplete="off"
          placeholder={l(...ui55.research.uiSingleUseAPIKeyPaid)}
          value={token}
          onChange={(e) => key(e.target.value)}
        />
      )}
      {locked && <small>{l(...ui55.research.uiLocalOnlySeeAISettingsAnd)}</small>}
      <h3>{l(...ui55.research.uiCollectAPublicURL)}</h3>
      <input value={v.url} placeholder="https://" onChange={(e) => set({ url: e.target.value })} />
      <button disabled={locked || !v.url} onClick={() => importDocs(true)}>
        {l(...ui55.research.uiFetchDocument)}
      </button>
      <details>
        <summary>{l(...ui55.research.uiInstitutionDirectoryLinksOnly)}</summary>
        {directory.map((d) => (
          <article key={d.host}>
            <b>{d.name}</b> · {d.category} · {d.checked}
            <small>
              {d.url} {d.terms}
            </small>
            <button onClick={() => set({ url: d.url })}>{l(...ui55.research.uiUseURL)}</button>
            <button
              onClick={() => {
                choose('Brave')
                set({ query: ('site:' + d.host + ' ' + s.topic).slice(0, 500) })
              }}
            >
              {l(...ui55.research.uiPrepareSiteSearch)}
            </button>
          </article>
        ))}
      </details>
      {v.results.map((x) => (
        <article key={x.url}>
          <b>{x.title}</b>
          <small>
            {x.provider} · {x.publisher} · {x.published} · {x.url}
          </small>
          {x.snippet}
          <button
            onClick={() => {
              set({ url: x.url })
              void importDocs(true)
            }}
            disabled={locked}
          >
            {l(...ui55.research.uiReadFullPage)}
          </button>
        </article>
      ))}
    </>
  )
}
