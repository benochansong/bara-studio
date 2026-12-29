import { useT as useLocaleText } from '../i18n'
import { format as format55 } from '../i18n/runtime'
import { ui55 } from '../i18n/labels'
import { useEffect, useState, useRef } from 'react'
import { uid } from '../../../shared/script/model'
import { type Source, type Grid, material, dataset, kinds, roles } from '../../../shared/research/model'
import { graphic } from '../../../shared/research/documents'
import { age, chunks } from '../../../shared/research/retrieve'
import { useLabel } from '../components/engine/state'
import {
  useStudy,
  useDesk,
  update,
  loadSource,
  set,
  request,
  job,
  toggle,
  patch,
  output,
  importDocs
} from './state'
import { locator } from '../../../shared/research/evidence'
import { numbers } from '../../../shared/research/numbers'

type Props = { a: Source }
export function Reader({ a }: Props) {
  const uiText55 = useLocaleText()

  const v = useDesk(),
    s = useStudy(),
    l = useLabel(),
    data = v.lib.get(a.asset.key),
    n = v.page
  const canvas = useRef<HTMLCanvasElement>(null),
    [zoom, resize] = useState(100),
    [ready, show] = useState(false),
    [q, find] = useState(''),
    [memo, type] = useState(''),
    [kind, choose] = useState(0)
  const key = a.asset.key,
    visual = ['pdf', 'png', 'jpg'].includes(a.asset.format)
  useEffect(() => {
    if (!data || !visual || !canvas.current) return
    const c = new AbortController(),
      el = canvas.current
    show(false)
    const timer = window.setTimeout(
      () =>
        void (async () => {
          const response = await window.studio!.ai({
            op: 'research',
            job: uid(),
            lang: l('en', 'ko') === 'ko' ? 'ko' : 'en',
            seconds: s.seconds,
            action: { kind: 'load', asset: a.asset }
          })
          const bytes = response.research?.data
          if (!bytes) throw Error('missing')
          if (c.signal.aborted) return
          await (await import('./parse')).draw(a.asset, bytes, el, n, c.signal)
          if (!c.signal.aborted) show(true)
        })().catch(() => {
          if (!c.signal.aborted) set({ message: 'invalid' })
        }),
      0
    )
    return () => {
      clearTimeout(timer)
      c.abort()
    }
  }, [n, data, key])
  if (!data) return <button onClick={() => loadSource(a)}>{l(...ui55.research.uiOpenCachedOriginal)}</button>
  const doc = material(s, key, data),
    p = doc.pages[n] ?? doc.pages[0],
    scan = s.ocr.find((x) => x.key === key && x.page === n)
  const hits = chunks({ ...s, sources: [a] }, v.lib).filter(
    (h) => h.table === undefined && (!q || h.quote.toLowerCase().includes(q.toLowerCase()))
  )
  const selected = v.hit?.key === key && v.hit.page === n ? v.hit : undefined
  const select = (i: number) => set({ page: i, hit: undefined })
  return (
    <>
      <h3>{a.title}</h3>
      <div className="ai-row">
        <button aria-label={uiText55('aPrevious')} disabled={n === 0} onClick={() => select(n - 1)}>
          ←
        </button>
        <select value={n} onChange={(e) => select(+e.target.value)}>
          {doc.pages.map((x, i) => (
            <option key={i} value={i}>
              {i + 1}/{doc.pages.length} {x.label && ' · ' + l(...ui55.research.uiLabel) + ' ' + x.label}
            </option>
          ))}
        </select>
        <button
          aria-label={uiText55('aNext')}
          disabled={n >= doc.pages.length - 1}
          onClick={() => select(n + 1)}
        >
          →
        </button>
        <input
          placeholder={l(...ui55.research.uiFindText)}
          value={q}
          onChange={(e) => find(e.target.value)}
        />
      </div>
      {doc.toc.length > 0 && (
        <details>
          <summary>{l(...ui55.research.uiContents)}</summary>
          {doc.toc.map((x, i) => (
            <button
              key={i}
              onClick={() => {
                select(x.page)
                find(visual ? '' : x.title)
              }}
            >
              {x.title}
            </button>
          ))}
        </details>
      )}
      {visual && (
        <>
          <input type="range" min="25" max="300" value={zoom} onChange={(e) => resize(+e.target.value)} />
          <div className="rs-raster">
            <canvas ref={canvas} style={{ width: zoom + '%' }} />
          </div>
          {p.columns && <small>⚠ {l(...ui55.research.uiCheckReadingOrderAndTableAlignment)}</small>}
          {p.scan && <b>{l(...ui55.research.uiScanOCRRequired)}</b>}
          {['ko', 'en'].map((lang) => (
            <button
              key={lang}
              disabled={!ready}
              onClick={() =>
                job(async (check) => {
                  const r = await request({
                    kind: 'ocr',
                    lang: lang === 'ko' ? 'ko' : 'en',
                    image: canvas.current!.toDataURL().split(',')[1]
                  })
                  check()
                  if (r.ocr)
                    patch({
                      ocr: [
                        ...s.ocr.filter((x) => x !== scan),
                        { key, page: n, lang, raw: r.ocr, edited: '' }
                      ]
                    })
                })
              }
            >
              OCR · {lang}
            </button>
          ))}
          {scan && (
            <>
              <small>
                ⚠ {l(...ui55.research.uiOcrCheckAgainstOriginalEspeciallyNumbers)}{' '}
                {numbers(scan.raw)
                  .map((x) => x.raw)
                  .join(' ')}
              </small>
              <details>
                <summary>OCR</summary>
                {scan.raw}
              </details>
              <textarea
                value={scan.edited || scan.raw}
                onChange={(e) =>
                  patch(
                    { ocr: s.ocr.map((x) => (x === scan ? { ...x, edited: e.target.value } : x)) },
                    key + 'ocr'
                  )
                }
              />
            </>
          )}
        </>
      )}
      {a.extraction === 'partial' && <small>⚠ {l(...ui55.research.uiExtractedTextMayOmitSections)}</small>}
      {selected && (
        <article>
          <mark>{selected.quote}</mark> · {locator(selected)}{' '}
          <button onClick={() => toggle(selected)}>{l(...ui55.research.uiToggleEvidence)}</button>
          <select onChange={(e) => choose(+e.target.value)} value={kind}>
            {l(
              'Important|Script|Statistics|Review|Visual|Counter|Personal',
              '중요|대본|통계|검토|화면|반대 근거|개인'
            )
              .split('|')
              .map((x, i) => (
                <option key={i} value={i}>
                  {x}
                </option>
              ))}
          </select>
          <input
            value={memo}
            onChange={(e) => type(e.target.value)}
            placeholder={l(...ui55.research.uiPrivateNote)}
          />
          <button
            onClick={() => {
              const { page, start, end, quote, source, key } = selected
              patch({
                notes: [
                  ...s.notes,
                  {
                    page,
                    start,
                    end,
                    quote,
                    source,
                    key,
                    body: memo,
                    kind: String(kind),
                    color: ['#F5B942', '#4285ff', '#42B883'][kind % 3],
                    tags: a.tags,
                    id: uid(),
                    sentence: v.sentence || undefined
                  }
                ]
              })
              type('')
            }}
          >
            ★ {l(...ui55.research.uiBookmark)}
          </button>
        </article>
      )}
      {doc.tables.map((g, i) => (g.page === n ? <GridPanel a={a} g={g} i={i} key={i} /> : null))}
      {hits
        .filter((h) => q || h.page === n)
        .slice(0, v.limit)
        .map((h) => (
          <article key={h.page + '-' + h.start}>
            <button
              className="ai-link"
              aria-pressed={selected?.start === h.start}
              onClick={() => set({ page: h.page, hit: h })}
            >
              {q ? <mark>{h.quote}</mark> : h.quote}
            </button>
            <small>
              {locator(h)}　
              {numbers(h.quote)
                .slice(0, 8)
                .map((x) => x.value + ' ' + x.unit)
                .join(' · ')}
            </small>
            <button
              aria-pressed={v.marks.some((x) => x.key === key && x.start === h.start && x.page === h.page)}
              onClick={() => toggle(h)}
            >
              + {l(...ui55.research.uiEvidence)}
            </button>
          </article>
        ))}
      {hits.length > v.limit && <button onClick={() => set({ limit: v.limit + 60 })}>+60</button>}
      {doc.links.length > 0 && (
        <details>
          <summary>{l(...ui55.research.uiLinks)}</summary>
          {doc.links.map((x) => (
            <button className="ai-link" key={x} onClick={() => set({ url: x, tab: 'Search' })}>
              {x}
            </button>
          ))}
        </details>
      )}
    </>
  )
}
function GridPanel({ a, g, i }: Props & { g: Grid; i: number }) {
  const uiText55 = useLocaleText()

  const s = useStudy(),
    l = useLabel(),
    [start, page] = useState(0),
    [kind, choose] = useState('Bar')
  const key = a.asset.key,
    d = dataset(s, key, i, g),
    previous = s.datasets.find((x) => x.key === key && x.table === i)
  function edit(meta = d.meta, edits = previous?.edits ?? {}, approved = false) {
    patch(
      { datasets: [...s.datasets.filter((x) => x !== previous), { key, table: i, meta, edits, approved }] },
      key + 'table'
    )
  }
  return (
    <details>
      <summary>
        {d.approved ? '✓' : '⚠'} {d.meta.title} · {d.rows.length}
      </summary>
      <div className="rs-fields">
        {(Object.keys(d.meta) as (keyof Grid['meta'])[]).map((k, j) => (
          <label key={k}>
            {l(k, '제목|단위|통화|기간|지역|대상|방법|주석'.split('|')[j])}
            <input value={d.meta[k]} onChange={(e) => edit({ ...d.meta, [k]: e.target.value })} />
          </label>
        ))}
      </div>
      <div className="rs-raster">
        <table>
          <tbody>
            {d.rows.slice(start, start + 30).map((r, y) => (
              <tr key={y}>
                <th>{start + y + 1}</th>
                {r.map((c, x) => {
                  const code = y + start + ':' + x,
                    raw = g.rows[start + y][x]
                  return (
                    <td key={code}>
                      <input
                        title={raw}
                        value={c}
                        onChange={(e) => edit(d.meta, { ...previous?.edits, [code]: e.target.value })}
                      />
                      <button
                        disabled={!raw || raw.length > 500}
                        onClick={() =>
                          toggle({
                            source: a.id,
                            key,
                            page: g.page,
                            quote: raw,
                            start: 0,
                            end: raw.length,
                            table: i,
                            row: y + start,
                            column: x
                          })
                        }
                      >
                        + {raw}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button aria-label={uiText55('aPrevious')} disabled={!start} onClick={() => page(start - 30)}>
        ←
      </button>
      <button
        aria-label={uiText55('aNext')}
        disabled={start + 30 >= d.rows.length}
        onClick={() => page(start + 30)}
      >
        →
      </button>
      <button aria-pressed={d.approved} onClick={() => edit(d.meta, previous?.edits, !d.approved)}>
        {l(...ui55.research.uiApproveTable)}
      </button>
      <select value={kind} onChange={(e) => choose(e.target.value)}>
        {[
          'Bar',
          'Line',
          'Pie',
          'Comparison',
          'Ranking',
          'Timeline',
          'Counter',
          'Percentage',
          'Card',
          'Infographic'
        ].map((x, i) => (
          <option key={x} value={x}>
            {l(x, '막대|선|원|비교|순위|연대표|카운터|비율|카드|정보 그래픽'.split('|')[i])}
          </option>
        ))}
      </select>
      <button
        disabled={!d.approved}
        onClick={() => job(() => output('json', JSON.stringify(graphic(d, kind, a))))}
      >
        {l(...ui55.research.uiChartJSONUnitPeriodPopulationRequired)}
      </button>
    </details>
  )
}
export function Inspector({ a }: Props) {
  const l = useLabel(),
    s = useStudy(),
    v = useDesk()
  const fields = (keys: (keyof Source)[], ko: string) =>
    keys.map((k, i) => (
      <label key={k}>
        {l(k, ko.split('|')[i])}
        <input maxLength={500} value={String(a[k])} onChange={(e) => update(a, { [k]: e.target.value })} />
      </label>
    ))
  return (
    <>
      <h3>{l(...ui55.research.uiSourceInspector)}</h3>
      <button onClick={() => update(a, { favorite: !a.favorite })}>{a.favorite ? '★' : '☆'}</button>
      <select value={a.kind} onChange={(e) => update(a, { kind: kinds[e.target.selectedIndex] })}>
        {kinds.map((x, i) => (
          <option value={x} key={x}>
            {l(
              x,
              '정부|통계|기업|보도자료|논문|뉴스|기술|법령|공시|웹|도서|제공 문서|메모|기타'.split('|')[i]
            )}
          </option>
        ))}
      </select>
      <select value={a.role} onChange={(e) => update(a, { role: roles[e.target.selectedIndex] })}>
        {roles.map((x, i) => (
          <option value={x} key={x}>
            {l(x, '1차 자료|2차 자료|제공 자료|미확인'.split('|')[i])}
          </option>
        ))}
      </select>
      <small>
        {l(...ui55.research.uiRetrieved)} {format55().dateTime(a.asset.at, 'date')} ·{' '}
        {l(
          age(a),
          {
            current: '기간 내',
            review: '검토 권장',
            unknown: '기준일 없음',
            outdated: '오래됨',
            historical: '역사 자료',
            superseded: '대체됨'
          }[age(a)]
        )}
      </small>
      {fields(
        ['title', 'publisher', 'published', 'reference', 'tags'],
        '제목|발행 기관|발행일|자료 기준일|태그'
      )}
      <button onClick={() => loadSource(a)}>{l(...ui55.research.uiOpenOriginal)}</button>
      <button onClick={() => importDocs(false, a)}>{l(...ui55.research.uiRelinkVersion)}</button>
      <details>
        <summary>
          {l(...ui55.research.uiScopeAndQuality)} · v{a.previous.length + 1}
        </summary>
        <small>
          {a.final} {a.canonical}
        </small>
        {fields(
          [
            'author',
            'url',
            'modified',
            'country',
            'language',
            'folder',
            'keywords',
            'description',
            'origin',
            'effective',
            'expires',
            'reviewed',
            'population',
            'sample',
            'method',
            'unit',
            'references',
            'interest'
          ],
          '작성자|원문 URL|수정일|국가|언어|폴더|키워드|설명|원 보도자료 주소|시행일|만료일|검토일|대상|표본|방법|단위|참고 문헌|이해관계'
        )}
        <label>
          {l(...ui55.research.uiReviewIntervalDays)}
          <input type="number" value={a.days} onChange={(e) => update(a, { days: +e.target.value })} />
        </label>
        <button aria-pressed={a.historical} onClick={() => update(a, { historical: !a.historical })}>
          {l(...ui55.research.uiHistorical)}
        </button>
      </details>
      <details>
        <summary>{l(...ui55.research.uiReuseRights)}</summary>
        <select value={a.rights} onChange={(e) => update(a, { rights: e.target.value as Source['rights'] })}>
          {['Unknown', 'Public domain', 'Licensed', 'Attribution', 'Permission', 'Restricted'].map((x, i) => (
            <option key={x} value={x}>
              {l(x, '미확인|공공 영역|사용 허가|출처 필요|허락 필요|제한'.split('|')[i])}
            </option>
          ))}
        </select>
        {fields(
          ['owner', 'copyright', 'license', 'terms', 'commercial', 'credit', 'adapt', 'licenseDate'],
          '소유자|저작권 표시|라이선스|이용 조건 URL|상업 이용|표시 의무|수정 허용|확인일'
        )}
      </details>
      <label>
        <input type="checkbox" checked={a.public} onChange={(e) => update(a, { public: e.target.checked })} />
        {l(...ui55.research.uiAllowPublicReference)}
      </label>
      <textarea
        value={a.memo}
        placeholder={l(...ui55.research.uiPrivateNote)}
        onChange={(e) => update(a, { memo: e.target.value })}
      />
      {s.notes
        .filter((x) => x.source === a.id)
        .map((x) => (
          <button key={x.id} style={{ borderLeftColor: x.color }} onClick={() => loadSource(a, x)}>
            ★ {x.body || x.quote}
          </button>
        ))}
      <h3>{l(...ui55.research.uiEvidenceSelection)}</h3>
      {v.marks.map((h, i) => (
        <button className="ai-link" key={i} onClick={() => toggle(h)}>
          − {h.quote.slice(0, 80)}
        </button>
      ))}
      <button onClick={() => set({ marks: [] })}>{l(...ui55.research.uiClearSelection)}</button>
    </>
  )
}
