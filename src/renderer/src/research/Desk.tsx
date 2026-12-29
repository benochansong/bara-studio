import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useMemo } from 'react'
import { useLabel } from '../components/engine/state'
import { useError } from '../ai/labels'
import { openAI } from '../ai/state'
import { save as saveProject } from '../features/projects'
import { book } from '../script/session'
import {
  start,
  patch,
  useStudy,
  get,
  set,
  useDesk,
  tabs,
  switchTo,
  list,
  job,
  request,
  cancel,
  importDocs,
  local,
  loadSource
} from './state'
import { age, chunks, duplicate } from '../../../shared/research/retrieve'
import { Search } from './Search'
import { Reader, Inspector } from './Reader'
import { Analysis, Review, Snippets } from './Review'
import { Publish } from './Publish'
import './desk.css'
const steps = [0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 4, 7, 6, 5]
export function ResearchDesk() {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    v = useDesk(),
    s = useStudy(),
    msg = useError()
  const hits = useMemo(() => (s ? chunks(s, v.lib) : []), [s?.sources, s?.ocr, v.lib])
  if (!s)
    return (
      <div className="rs rs-start">
        <section>
          <h2>{l(...ui55.research.uiResearchForYourScript)}</h2>
          <p>{l(...ui55.research.uiCompareOriginalDocumentsCheckFiguresAnd)}</p>
          <button data-testid="research-new" onClick={() => start(book().draft.settings.topic)}>
            + {l(...ui55.research.uiNewResearch)}
          </button>
        </section>
      </div>
    )
  const a = s.sources.find((x) => x.id === v.source) ?? s.sources[0],
    f = v.filter.toLowerCase()
  const step = (i: number) => {
    patch({ step: i })
    set({ tab: tabs[steps[i]] })
  }
  const labels = l(
    'Search|Viewer|Evidence|AI summary|Compare|Fact review|To script|Report & export',
    '검색|원문|근거|AI 요약|비교|사실 검토|대본 작성|보고서와 내보내기'
  ).split('|')
  const statuses: Record<string, string> = {
    exported: l(...ui55.research.uiFileSaved),
    missing: l(...ui55.research.uiNoUsableEvidenceOrFileLoad),
    invalid: l(...ui55.research.uiCheckFormatReferencesOrUnconfirmedFigures),
    topic: l(...ui55.research.uiEnterATopic),
    unsupported: l(...ui55.research.uiUnsupportedFormatOrMissingOCRLanguage),
    locked: l(...ui55.research.uiCheckScriptLocks),
    empty: l(...ui55.research.uiNoResults),
    done: l(...ui55.research.uiFinished)
  }
  const selected = s.sources.filter(
    (x) =>
      !x.merged &&
      (f === '★'
        ? x.favorite
        : [x.title, x.publisher, x.kind, x.tags, x.folder, x.memo, x.reference]
            .join(' ')
            .toLowerCase()
            .includes(f))
  )
  return (
    <div
      className="rs"
      data-testid="research"
      onDragOver={(e) => {
        e.preventDefault()
        e.stopPropagation()
      }}
      onDrop={(e) => {
        e.preventDefault()
        e.stopPropagation()
        void importDocs(false, undefined, Array.from(e.dataTransfer.files))
      }}
    >
      <div className="ai-row bar">
        <b>{l(...ui55.common.uiResearch)}</b>
        <button disabled={!!v.busy} onClick={() => start()}>
          + {l(...ui55.research.uiNew)}
        </button>
        {tabs.map((t, i) => (
          <button
            key={t}
            data-testid={'rs-' + t}
            aria-pressed={t === v.tab}
            disabled={!!v.busy}
            onClick={() => set({ tab: t })}
          >
            {labels[i]}
          </button>
        ))}
        <button onClick={() => importDocs()} disabled={!!v.busy} data-testid="rs-import">
          {l(...ui55.research.uiImportFiles)}
        </button>
        <button aria-pressed={v.step} onClick={() => set({ step: !v.step })}>
          {l(...ui55.common.uiWizard)}
        </button>
        <button onClick={() => openAI('writer')}>{l(...ui55.common.uiYoutubeScript)}</button>
        {v.step && (
          <div className="rs-step">
            <button aria-label={uiText55('aPrevious')} disabled={!s.step} onClick={() => step(s.step - 1)}>
              ←
            </button>{' '}
            {s.step + 1}/14　
            {
              l(
                'Topic|Purpose|Country & language|Reference dates|Types|Plan|Edit queries|Run search|Load sources|Analyze|Compare|Report|Propose script|Review & save',
                '주제|목적|국가와 언어|자료 기준일|유형|질문 생성|검색어 수정|검색 실행|자료 선택|통계 분석|비교|보고서|대본 제안|검토와 저장'
              ).split('|')[s.step]
            }{' '}
            <button onClick={() => (s.step === 13 ? saveProject() : step(s.step + 1))}>
              {s.step === 13 ? l(...ui55.common.uiSave) : '→'}
            </button>
          </div>
        )}
      </div>
      <fieldset disabled={!!v.busy}>
        <select value={s.id} onChange={(e) => switchTo(e.target.value)}>
          {list().map((x) => (
            <option key={x.id} value={x.id}>
              {x.title || x.topic || l(...ui55.research.uiUntitled)}
            </option>
          ))}
        </select>
        <h3>
          {l(...ui55.research.uiSources)} · {s.sources.length}
        </h3>
        <input
          placeholder={l(...ui55.research.uiPublisherTypeTagDate)}
          value={v.filter}
          onChange={(e) => set({ filter: e.target.value })}
        />
        <div className="ai-row">
          {['', '★', 'Government', 'Statistics', 'Company', 'Paper', 'News', 'Document'].map((x, i) => (
            <button key={i} onClick={() => set({ filter: x })}>
              {
                l(
                  'All|★|Official|Stats|Company|Papers|News|Files',
                  '전체|★|기관|통계|기업|논문|뉴스|파일'
                ).split('|')[i]
              }
            </button>
          ))}
        </div>
        {selected.slice(0, v.limit).map((x) => (
          <button key={x.id} className="ai-link" aria-pressed={x.id === a?.id} onClick={() => loadSource(x)}>
            {x.favorite ? '★ ' : ''}
            {x.title}
            <small>
              {v.lib.has(x.asset.key) ? '● ' : '○ '}
              {x.publisher || x.asset.format} · {x.reference || '—'}{' '}
              {age(x) === 'outdated' ? '⚠ ' + l(...ui55.research.uiOld) : ''}
            </small>
          </button>
        ))}
        {selected.length > v.limit && <button onClick={() => set({ limit: v.limit + 30 })}>+30</button>}
        <details>
          <summary>{l(...ui55.research.uiDuplicatesVersions)}</summary>
          {a &&
            s.sources
              .filter((x) => x.id !== a.id)
              .map((x) => {
                const state = duplicate(a, x, v.lib)
                return state || x.merged ? (
                  <div key={x.id}>
                    {x.title} ·{' '}
                    {l(
                      state,
                      {
                        '': '',
                        possible: '유사',
                        version: '다른 버전',
                        exact: '동일',
                        syndicated: '같은 원본'
                      }[state] ?? ''
                    )}{' '}
                    <button
                      onClick={() =>
                        patch({
                          sources: s.sources.map((y) =>
                            y === x ? { ...y, merged: x.merged ? undefined : a.id } : y
                          )
                        })
                      }
                    >
                      {x.merged ? l(...ui55.research.uiSeparate) : l(...ui55.research.uiGroup)}
                    </button>
                  </div>
                ) : null
              })}
        </details>
        <details>
          <summary>{l(...ui55.research.uiHistory)}</summary>
          {s.searches.map((x, i) => (
            <button key={i} onClick={() => set({ query: x.q, tab: 'Search' })}>
              {x.provider} · {x.q} ({x.count})
            </button>
          ))}
        </details>
        {(['backup', 'restore'] as const).map((kind, i) => (
          <button
            key={kind}
            onClick={() =>
              job(async () => {
                const r = await request(
                  kind === 'restore'
                    ? { kind }
                    : { kind, assets: s.sources.flatMap((x) => [x.asset, ...x.previous]) }
                )
                if (r.count) set({ message: 'done', done: r.count })
              })
            }
          >
            {l(i ? 'Restore files' : 'Back up files', i ? '자료 복구' : '원문 백업')}
          </button>
        ))}
      </fieldset>
      <fieldset className="rs-main" disabled={!!v.busy}>
        {v.tab === 'Search' ? (
          <Search />
        ) : v.tab === 'Library' ? (
          a ? (
            <Reader key={a.asset.key} a={a} />
          ) : (
            l(...ui55.research.uiImportADocumentFirst)
          )
        ) : v.tab === 'Publish' ? (
          <Publish a={a} />
        ) : v.tab === 'Script' || v.tab === 'Analysis' ? (
          <Analysis hits={hits} />
        ) : v.tab === 'Review' ? (
          <Review hits={hits} />
        ) : (
          <Snippets hits={hits} />
        )}
      </fieldset>
      <fieldset disabled={!!v.busy}>
        {a ? <Inspector key={a.id} a={a} /> : <p>{l(...ui55.research.uiImportFilesOrCollectASearch)}</p>}
      </fieldset>
      <div className="bar">
        {local() || s.depth === 'Local'
          ? l(...ui55.common.uiLocalOnly)
          : l(...ui55.research.uiConfirmBeforeSending)}{' '}
        · {hits.length >= 150000 && l(...ui55.research.uiPartialIndex)}
        {hits.length} {l(...ui55.research.uiPassages)} · {v.marks.length}/12 {l(...ui55.research.uiSelected)}{' '}
        · {v.usage}
        {v.busy && (
          <button onClick={cancel}>
            ◌ {v.done} · {l(...ui55.common.uiStop)}
          </button>
        )}
        {v.message && (
          <strong role="alert" onClick={() => set({ message: '' })}>
            {' '}
            {statuses[v.message] ?? msg(get().message)} ×
          </strong>
        )}
      </div>
    </div>
  )
}
