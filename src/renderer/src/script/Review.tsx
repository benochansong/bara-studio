import { format as format55 } from '../i18n/runtime'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { useLabel } from '../components/engine/state'
import { useBook, useWriter, ui, update, safe, edit, configure, applyPending } from './session'
import { go } from './Editor'
import { review, claims, exaggerated, facts, scenePlan, keywords } from '../../../shared/script/review'
import { diff, restore, checkpoint } from '../../../shared/script/revise'
import { paragraph, protectedText, body } from '../../../shared/script/chapters'
import { reviewStatus } from '../../../shared/script/model'
import { clock } from '../../../shared/script/timing'
import { produce } from './produce'
export function Candidates() {
  const l = useLabel(),
    b = useBook(),
    d = b.draft,
    [n, count] = useState(5)
  const text = d.chapters.map(body).join(' ')
  return (
    <>
      <div className="ai-row">
        <label>
          {l(...ui55.script.uiCount)}
          <input
            type="number"
            min={1}
            max={30}
            value={n}
            onChange={(e) => count(Math.max(1, Math.min(30, Math.round(+e.target.value))))}
          />
        </label>
        {(['ideas', 'titles', 'hooks'] as const).map((k, i) => (
          <button key={k} onClick={() => safe(() => produce(k, l, n))}>
            {l(k, ['관련 주제', '제목', '도입부'][i])}
          </button>
        ))}
      </div>
      <p>{l(...ui55.script.uiAiSuggestionsReviewClaimsAndRelevance)}</p>
      {d.titles.map((x) => {
        const matches = keywords(x)
          .map((a) => a[0])
          .filter((k) => text.toLowerCase().includes(k))
        return (
          <article key={x}>
            <button aria-pressed={x === d.title} onClick={() => edit({ title: x })}>
              {x}
            </button>
            <small>
              {x.length} · {d.settings.titleType || l(...ui55.common.uiAuto)} ·{' '}
              {l(...ui55.script.uiSharedWords)} {matches.join(' ') || '—'}{' '}
              {exaggerated(x) && l(...ui55.script.uiCheckExaggeration)}{' '}
              {claims(x).length ? l(...ui55.script.uiReviewClaims) : ''}
            </small>
          </article>
        )
      })}
      <h3>{l(...ui55.script.uiHooks)}</h3>
      {d.hooks.map((x) => (
        <button
          key={x}
          className="ai-link"
          onClick={() => {
            const c = d.chapters.find((y) => y.role === 'hook')
            if (c && protectedText(c)) return ui({ error: 'locked' })
            if (c?.paragraphs.length && !window.confirm(l(...ui55.script.uiReplaceOpening))) return
            edit({
              hooks: [x, ...d.hooks.filter((v) => v !== x)],
              chapters: d.chapters.map((y) =>
                c === y ? { ...c, parts: 1, paragraphs: [paragraph(x, d.settings)] } : y
              )
            })
          }}
          aria-pressed={d.hooks[0] === x}
        >
          {x}
        </button>
      ))}
      {b.ideas.map((x, i) => (
        <article key={i}>
          <button
            onClick={() =>
              update((v) => ({
                ...v,
                ideas: v.ideas.map((y) => (x === y ? { ...y, favorite: !y.favorite } : y))
              }))
            }
          >
            {x.favorite ? '★' : '☆'}
          </button>
          <button onClick={() => configure({ topic: x.topic })}>{x.topic}</button>
          <h3>
            {x.title} · {x.minutes} min
          </h3>
          <p>{[x.reason, x.audience, x.type, x.points, x.materials, x.keywords, x.check].join(' · ')}</p>
        </article>
      ))}
    </>
  )
}
export function Quality() {
  const l = useLabel(),
    d = useBook().draft,
    { findings, stats, longest, words } = review(d)
  const line = (id: string) =>
    d.chapters.flatMap((c) => c.paragraphs.flatMap((p) => p.sentences)).find((v) => v.id === id)?.text
  const names: Record<string, string> = {
    missing: '작성되지 않은 구간',
    omitted: '예고한 주제 확인',
    duplicate: '중복 문장',
    long: '긴 문장',
    exaggeration: '금지어나 과장 표현',
    sync: '동기화 검토',
    money: '금액 비교',
    number: '숫자 비교',
    date: '날짜 비교',
    terms: '용어 통일',
    tone: '말투 확인',
    warning: '경고',
    review: '검토',
    suggestion: '제안',
    info: '정보'
  }
  return (
    <>
      <div className="ai-grid">
        {stats.map((v, i) => (
          <div key={i}>
            {
              l(
                'Characters|Without spaces|Words|Sentences|Paragraphs|Chapters|Mean length|Acronyms',
                '글자|공백 제외|단어|문장|문단|챕터|평균 길이|영어 약어'
              ).split('|')[i]
            }{' '}
            <b>{v}</b>
          </div>
        ))}
      </div>
      <p>
        {l(...ui55.script.uiLongest)} · {longest}
      </p>
      <p>
        {words
          .filter((x) => x[1] > 1)
          .slice(0, 12)
          .map(([x, n]) => x + ' ×' + n)
          .join('　')}
      </p>
      <h3>
        {l(...ui55.script.uiReviewSuggestions)} · {findings.length}
      </h3>
      {findings.map(({ first, second, level, code }, i) => (
        <article key={i}>
          <b>
            {l(level, names[level])} · {l(code, names[code])}
          </b>
          {[first, second].map(
            (v) =>
              v && (
                <button key={v} className="ai-link" onClick={() => go(v)}>
                  {line(v)}
                </button>
              )
          )}
        </article>
      ))}
    </>
  )
}
export function Claims() {
  const l = useLabel(),
    d = useBook().draft,
    items = facts(d)
  const kinds: Record<string, string> = {
    money: '금액',
    number: '숫자',
    date: '날짜·기간',
    statistic: '통계',
    law: '법률',
    qualification: '자격',
    quote: '발언',
    business: '기업',
    performance: '성능',
    study: '연구',
    ranking: '순위',
    forecast: '전망',
    technical: '기술·안전',
    link: '주소'
  }
  return (
    <>
      <p>{l(...ui55.script.uiReviewManuallyALinkedReferenceDoes)}</p>
      {d.chapters.map(
        (c) =>
          c.check && (
            <p key={c.id}>
              {c.title} · {c.check}
            </p>
          )
      )}
      {items.map((x) => {
        const v = d.chapters
          .flatMap((c) => c.paragraphs.flatMap((p) => p.sentences))
          .find((s) => s.id === x.sentenceId)!
        function patch(a: Partial<typeof v>) {
          edit(
            {
              chapters: d.chapters.map((c) => ({
                ...c,
                paragraphs: c.paragraphs.map((p) => ({
                  ...p,
                  sentences: p.sentences.map((s) => (s === v ? { ...v, ...a } : s))
                }))
              }))
            },
            v.id + 'review'
          )
        }
        return (
          <article key={x.id}>
            <button className="ai-link" onClick={() => go(v.id)}>
              {v.text}
            </button>
            <small>{x.claimType.map((k) => l(k, kinds[k])).join(' · ')}</small>
            <select
              value={x.reviewStatus}
              onChange={(e) => patch({ review: reviewStatus.parse(e.target.value) })}
            >
              {reviewStatus.options.map((k, i) =>
                k === 'verified' ? null : (
                  <option value={k} key={k} disabled={k === 'attached' && !v.sources.length}>
                    {l(
                      [
                        'Unverified',
                        'Needs source',
                        'Source attached',
                        'Conflict',
                        '',
                        'Outdated',
                        'Rejected',
                        'User reviewed'
                      ][i],
                      [
                        '미확인',
                        '자료 조사 필요',
                        '출처 첨부',
                        '불일치',
                        '',
                        '기간 경과',
                        '반려',
                        '사용자 검토'
                      ][i]
                    )}
                  </option>
                )
              )}
            </select>
            {d.settings.sources.map((a) => (
              <label key={a.id}>
                {a.title} · {a.date}
                <input
                  type="checkbox"
                  checked={v.sources.includes(a.id)}
                  onChange={(e) =>
                    patch({
                      sources: e.target.checked ? [...v.sources, a.id] : v.sources.filter((k) => k !== a.id),
                      review: 'unverified'
                    })
                  }
                />
              </label>
            ))}
            <label>
              {l(...ui55.script.uiReviewNotes)}
              <input value={v.notes} onChange={(e) => patch({ notes: e.target.value })} />
            </label>
          </article>
        )
      })}
    </>
  )
}
export function Scenes() {
  const l = useLabel(),
    d = useBook().draft
  return (
    <>
      <p>{l(...ui55.script.uiProposalsOnlyNoMediaAcquired)}</p>
      {scenePlan(d).map((v) => (
        <article key={v.paragraphId}>
          <button onClick={() => go(v.sentenceIds[0])}>
            {clock(v.start)} · {v.title} · {clock(v.estimatedDuration)}
          </button>
          {v.reconstruction && l(...ui55.script.uiReconstruction)}{' '}
          {v.requiresSourceVerification && l(...ui55.common.uiCheckSource)}
          <p>{v.description}</p>
          <small>
            {[v.keywords, v.englishKeywords, v.suggestedCameraMotion, v.suggestedTransition, v.sound].join(
              ' · '
            )}
          </small>
        </article>
      ))}
    </>
  )
}
export function Versions() {
  const l = useLabel(),
    b = useBook(),
    { pending } = useWriter(),
    [index, pick] = useState(0),
    [name, type] = useState(''),
    [compare, select] = useState(-1)
  const v = b.versions[index],
    other = pending?.doc ?? v?.snapshot,
    base = b.versions[compare]?.snapshot ?? b.draft
  const list = (value: number, onChange: (n: number) => void) => (
    <select value={value} onChange={(e) => onChange(+e.target.value)}>
      {onChange === select && <option value={-1}>{l(...ui55.common.uiCurrent)}</option>}
      {b.versions.map((a, i) => (
        <option key={a.id} value={i}>
          {a.name} · {format55().dateTime(a.created)}
        </option>
      ))}
    </select>
  )
  const back = (id?: string) => update((x) => restore(x, index, l(...ui55.script.uiRestored), id))
  return (
    <>
      {pending ? (
        <>
          <button className="primary" onClick={() => safe(() => applyPending(l(...ui55.script.uiEdit)))}>
            {l(...ui55.script.uiApplyChanges)}
          </button>
          <button onClick={() => ui({ pending: undefined })}>{l(...ui55.script.uiDiscard)}</button>
        </>
      ) : (
        <>
          <input
            value={name}
            placeholder={l(...ui55.script.uiVersionName)}
            onChange={(e) => type(e.target.value)}
          />
          <button disabled={!name} onClick={() => update((x) => checkpoint(x, name))}>
            {l(...ui55.common.uiSaveVersion)}
          </button>
          {v && (
            <>
              <button
                disabled={!name}
                onClick={() =>
                  update((x) => ({ ...x, versions: x.versions.map((a) => (a === v ? { ...a, name } : a)) }))
                }
              >
                {l(...ui55.common.uiRename)}
              </button>
              <p>
                {list(compare, select)} → {list(index, pick)}
              </p>
              <button onClick={() => back()}>{l(...ui55.script.uiRestoreAsNewVersion)}</button>
              {v.snapshot.chapters.map((c) => (
                <button
                  key={c.id}
                  disabled={!b.draft.chapters.some((x) => x.id === c.id)}
                  onClick={() => back(c.id)}
                >
                  ↶ {c.title}
                </button>
              ))}
            </>
          )}
        </>
      )}
      {other && (
        <>
          <h3>{other.title}</h3>
          {diff(pending ? b.draft : base, other).map((x) => (
            <article key={x.id}>
              <del>{x.before}</del>
              <ins>{x.after}</ins>
            </article>
          ))}
          <pre>{other.chapters.map(body).join('\n\n')}</pre>
        </>
      )}
    </>
  )
}
