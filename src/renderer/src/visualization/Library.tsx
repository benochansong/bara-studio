import { matches as searchBy } from '../i18n/search'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { chart, kinds } from '../../../shared/visualization/model'
import { templates, kindName, themes } from '../../../shared/visualization/catalog'
import { populate } from '../../../shared/visualization/compiler'
import { labels } from './labels'
import type { Session } from './session'
import { Input } from './Input'
export function Library({ s }: { s: Session }) {
  const { l, ko, rec, tab, doc, data } = s
  const [search, find] = useState(''),
    [fav, star] = useState<number[]>([]),
    [recent, record] = useState<number[]>([]),
    [filter, by] = useState('All'),
    [category, group] = useState(-1)
  async function load() {
    const q = await window.studio!.graphicFile({ op: 'open', format: 'graphic' })
    if (typeof q === 'object' && 'doc' in q && q.doc.visualization) {
      const v = q.doc.visualization
      s.update(
        populate(
          {
            ...doc,
            brand: q.doc.brand,
            visualization: { ...v, data: { ...v.data, projectId: s.a.p.id } },
            layers: q.doc.layers
          },
          v.panels,
          false
        )
      )
      s.focus(0)
    } else if (q !== 'cancelled') s.tell(l(...ui55.visualization.uiChooseAChartTemplate))
  }
  return (
    <>
      {tab === 'Input' ? (
        <Input s={s} />
      ) : tab === 'Styles' ? (
        <>
          <h3>{l(...ui55.visualization.uiBrandStyles)}</h3>
          {themes.map((b, i) => (
            <button
              key={i}
              className="dv-theme"
              style={{ background: b.background, color: b.text }}
              aria-pressed={doc.brand.id === b.id}
              disabled={s.panels.some((p) => p.locked)}
              onClick={() =>
                s.update({ ...doc, brand: { ...b, font: doc.brand.font, numberFont: doc.brand.numberFont } })
              }
            >
              <b style={{ color: b.accent }}>Aa</b>
              {ko ? b.channelName : b.name}
            </button>
          ))}
        </>
      ) : tab === 'Templates' ? (
        <>
          <div className="dv-row">
            <button onClick={load}>{l(...ui55.common.uiOpen)}</button>
            <button
              onClick={async () => {
                if (!window.confirm(l(...ui55.visualization.uiIncludeTheFullDataSnapshotIn))) return
                const q = await window.studio!.graphicFile({ op: 'graphic', doc })
                s.tell(
                  q === 'saved'
                    ? l(...ui55.visualization.uiTemplateSaved)
                    : l(...ui55.visualization.uiTemplateNotSaved)
                )
              }}
            >
              {l(...ui55.common.uiSaveTemplate)}
            </button>
          </div>
          <input
            placeholder={l(...ui55.visualization.uiSearch80Layouts)}
            value={search}
            onChange={(e) => find(e.target.value)}
          />
          <select value={category} onChange={(e) => group(+e.target.value)}>
            {(ko
              ? [
                  '전체',
                  '즐겨찾기',
                  '최근',
                  '사업',
                  '직업',
                  '경제',
                  '기술',
                  '지역',
                  '시계열',
                  '교육',
                  '유튜브'
                ]
              : [
                  'All',
                  'Favorites',
                  'Recent',
                  'Business',
                  'Career',
                  'Economy',
                  'Industry',
                  'Geography',
                  'Time series',
                  'Education',
                  'YouTube'
                ]
            ).map((x, i) => (
              <option value={i < 3 ? -1 - i : i - 3} key={i}>
                {x}
              </option>
            ))}
          </select>
          {templates
            .map((r, i) => [r, i] as const)
            .filter(
              ([r, i]) =>
                (category === -1 ||
                  (category === -2 && fav.includes(i)) ||
                  (category === -3 && recent.includes(i)) ||
                  category === r.category) &&
                searchBy(search, r.en, r.ko)
            )
            .map(([r, i]) => (
              <div key={i} className="dv-row">
                <button
                  onClick={() => {
                    s.choose(i)
                    record([i, ...recent.filter((n) => n !== i)].slice(0, 10))
                  }}
                >
                  {ko ? r.ko : r.en}
                  <small>{r.kinds.map((k) => kindName(k, ko)).join(' + ')}</small>
                </button>
                <button onClick={() => star(fav.includes(i) ? fav.filter((n) => n !== i) : [...fav, i])}>
                  {fav.includes(i) ? '★' : '☆'}
                </button>
              </div>
            ))}
        </>
      ) : tab === 'Review' ? (
        <>
          <h3>{l(...ui55.visualization.uiRuleBasedReview)}</h3>
          <button className="dv-main" onClick={() => (s.running ? s.stop() : s.analyzeData())}>
            {s.running ? l(...ui55.common.uiStop3) : l(...ui55.visualization.uiAnalyzeResume)} · {s.progress}/
            {s.a.rows.length}
          </button>
          <small>{l(...ui55.visualization.uiApprovingUsesTheCurrentChartAnd)}</small>
          <select value={filter} onChange={(e) => by(e.target.value)}>
            {['All', 'Pending', 'Approved', 'Rejected', 'Mismatch', 'Locked'].map((f) => (
              <option key={f} value={f}>
                {labels(f, ko)}
              </option>
            ))}
          </select>
          {s.progress === s.a.rows.length && !s.proposals.length && (
            <p>{l(...ui55.visualization.uiNoNumericCuesInTheTimeline)}</p>
          )}
          {s.proposals
            .filter(
              (q) =>
                filter === 'All' ||
                (filter === 'Mismatch' && !q.matched) ||
                (filter === 'Locked' && q.r.locked) ||
                (filter === 'Pending' && !s.votes[q.id]) ||
                (filter === 'Approved' && s.votes[q.id] === 'yes') ||
                (filter === 'Rejected' && s.votes[q.id] === 'no')
            )
            .map((q) => (
              <section key={q.id}>
                <b>
                  #{q.r.index + 1} · {Math.round(q.confidence * 100)}%
                </b>
                <p>{q.script}</p>
                <small>{q.numbers.map((x) => x.raw + ' @' + x.offset).join(' · ')}</small>
                <small>
                  {labels(q.rec.reason, ko)} · {q.rec.seconds}s
                </small>
                <div className="dv-row">
                  <button onClick={() => s.kind(q.rec.kinds[0])}>{kindName(q.rec.kinds[0], ko)}</button>
                  <button disabled={s.running} onClick={() => s.analyzeData(q.id)}>
                    {l(...ui55.visualization.uiRetry)}
                  </button>
                </div>
                <small>
                  {data.name} · {labels(data.sources[0].status, ko)} ·{' '}
                  {Math.round((q.r.c.durationFrames / s.a.fps) * 10) / 10}s
                </small>
                {!q.matched && <em>{labels('Mismatch', ko)}</em>}
                <div className="dv-row">
                  <button
                    disabled={
                      !q.matched ||
                      q.r.locked ||
                      s.errors ||
                      q.rec.missing ||
                      data.sources.some((x) => !['Verified', 'User'].includes(x.status))
                    }
                    aria-pressed={s.votes[q.id] === 'yes'}
                    onClick={() => s.vote({ ...s.votes, [q.id]: 'yes' })}
                  >
                    {l(...ui55.common.uiAccept)}
                  </button>
                  <button
                    aria-pressed={s.votes[q.id] === 'no'}
                    onClick={() => s.vote({ ...s.votes, [q.id]: 'no' })}
                  >
                    {l(...ui55.common.uiReject2)}
                  </button>
                </div>
              </section>
            ))}
          <button className="dv-main" onClick={() => s.apply('review')}>
            {l(...ui55.visualization.uiApplyApproved)}
          </button>
        </>
      ) : (
        <>
          <h3>{l(...ui55.visualization.uiRecommended)}</h3>
          <small>
            {labels(rec.reason, ko)} · {rec.seconds}s
          </small>
          {rec.kinds.map((k) => (
            <button
              data-testid={'dv-rec-' + k}
              key={k}
              aria-pressed={s.c.kind === k}
              onClick={() => s.kind(k)}
            >
              {kindName(k, ko)}
            </button>
          ))}
          {rec.missing && <em>{labels('fields', ko)}</em>}
          <button
            onClick={() => {
              if (s.panels.length < 12) {
                s.update(populate(doc, [...s.panels, chart('Counter', data.name, [s.c.ys[0]])]))
                s.focus(s.panels.length)
              }
            }}
          >
            + {l(...ui55.visualization.uiAddCounter)}
          </button>
          <h3>{l(...ui55.visualization.uiChartTypes)}</h3>
          {kinds.map((k) => (
            <div className="dv-row" key={k}>
              <button aria-pressed={s.c.kind === k} onClick={() => s.kind(k)}>
                {kindName(k, ko)}
              </button>
              <button title={l(...ui55.visualization.uiAddPanel)} onClick={() => s.kind(k, true)}>
                +
              </button>
            </div>
          ))}
        </>
      )}
    </>
  )
}
