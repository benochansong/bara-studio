import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import type { Session } from './session'
import { kinds, statuses, type ChartDocument as C } from '../../../shared/visualization/model'
import { kindName } from '../../../shared/visualization/catalog'
import { syncModes } from '../../../shared/graphics/director'
import { sync } from '../../../shared/visualization/director'
import { labels } from './labels'
export function Inspector({ s }: { s: Session }) {
  const uiText55 = useLocaleText()

  const { c, l, ko, doc, data, layer, mode, setPanel: patch, update, edit } = s
  const [word, write] = useState(''),
    [timing, select] = useState('Number'),
    [index, pick] = useState(0)
  const selected = Math.min(index, data.sources.length - 1),
    source = data.sources[selected]
  function field(k: keyof C, name: string, type = 'text', step = 1) {
    const value = c[k]
    return (
      <label key={k}>
        {name}
        <input
          data-testid={'dv-' + k}
          type={type}
          step={step}
          value={String(value ?? '')}
          onChange={(e) =>
            patch({
              [k]:
                type === 'number'
                  ? e.target.value === '' && (k === 'reference' || k === 'forecast')
                    ? undefined
                    : +e.target.value
                  : e.target.value
            })
          }
        />
      </label>
    )
  }
  const num = (k: keyof C, en: string, kr: string, step = 1) => field(k, l(en, kr), 'number', step)
  const box = (k: keyof C, en: string, kr: string) => (
    <label>
      <input type="checkbox" checked={!!c[k]} onChange={() => patch({ [k]: !c[k] })} />
      {l(en, kr)}
    </label>
  )
  const selectField = (k: keyof C, name: string, items: string[]) => (
    <label>
      {name}
      <select value={String(c[k])} onChange={(e) => patch({ [k]: e.target.value })}>
        {items.map((t) => (
          <option key={t} value={t}>
            {labels(t, ko)}
          </option>
        ))}
      </select>
    </label>
  )
  const columns = data.columns.map((col, j) => (
    <option key={j} value={j}>
      {j + 1} · {col.name}
    </option>
  ))
  return (
    <>
      <div className="dv-tabs">
        {['Chart', 'Layout', 'Motion', 'Source'].map((v) => (
          <button key={v} aria-pressed={mode === v} onClick={() => s.show(v)}>
            {labels(v, ko)}
          </button>
        ))}
      </div>
      <div className="dv-inside">
        <label>
          <input type="checkbox" checked={c.locked} onChange={() => patch({ locked: !c.locked })} />
          {l(...ui55.visualization.uiLockPanel)}
        </label>
        <fieldset disabled={c.locked || s.locked}>
          {mode === 'Chart' ? (
            <>
              <h3>{l(...ui55.visualization.uiChartSeries)}</h3>
              <select
                data-testid="dv-kind"
                value={c.kind}
                onChange={(e) => s.kind(e.target.value as C['kind'])}
              >
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {kindName(k, ko)}
                  </option>
                ))}
              </select>
              {field('title', l(...ui55.common.uiTitle))}
              {field('subtitle', l(...ui55.visualization.uiSubtitle))}
              {field('note', l(...ui55.visualization.uiAnnotation))}
              <label>
                {l(...ui55.visualization.uiCategoryX)}
                <select value={c.x} onChange={(e) => patch({ x: +e.target.value })}>
                  {columns}
                </select>
              </label>
              {c.kind === 'Race' && <small>{l(...ui55.visualization.uiTimeEntityValue)}</small>}
              {['Candle', 'OHLC'].includes(c.kind) && (
                <small>{l(...ui55.visualization.uiDateOpenHighLowCloseVolume)}</small>
              )}
              {c.ys.map((v, i) => (
                <div key={i} className="dv-row">
                  <label>
                    Y{i + 1}
                    <select
                      value={v}
                      onChange={(e) => patch({ ys: c.ys.map((x, j) => (j === i ? +e.target.value : x)) })}
                    >
                      {columns}
                    </select>
                  </label>
                  <button
                    aria-label={uiText55('aRemove')}
                    disabled={c.ys.length === 1}
                    onClick={() => patch({ ys: c.ys.filter((_, j) => j !== i) })}
                  >
                    −
                  </button>
                </div>
              ))}
              <button
                disabled={c.ys.length >= 12}
                onClick={() => patch({ ys: [...c.ys, Math.min(data.columns.length - 1, c.ys.length + 1)] })}
              >
                + {l(...ui55.visualization.uiSeries)}
              </button>
              {num('offset', 'Skip rows', '건너뛸 행')}
              {num('limit', 'Row limit · 0 = all', '표시 행 · 0은 전체')}
              {c.kind === 'Horizontal' && (
                <>
                  {box('sort', 'Rank by value', '값 기준 순위')}
                  {selectField('direction', l(...ui55.visualization.uiOrder), ['Descending', 'Ascending'])}
                </>
              )}
              {c.kind === 'Race' && (
                <>
                  {num('top', 'Top N', '표시 순위')}
                  {selectField('direction', l(...ui55.visualization.uiOrder), ['Descending', 'Ascending'])}
                  {selectField('ties', l(...ui55.visualization.uiTies), ['Competition', 'Dense', 'Ordinal'])}
                  {box('dynamic', 'Dynamic scale', '가변 축')}
                  {num('pause', 'Hold ratio', '정지 비율', 0.05)}
                </>
              )}
              {['Candle', 'OHLC'].includes(c.kind) && (
                <>
                  {num('period', 'Moving average', '이동평균 기간')}
                  {box('western', 'Green up / red down', '상승 녹색·하락 빨강')}
                </>
              )}
              {c.kind === 'Map' && (
                <>
                  {selectField('mapMode', l(...ui55.visualization.uiMap), [
                    'Fill',
                    'Bubble',
                    'Route',
                    'Marker'
                  ])}
                  <small>{l(...ui55.visualization.uiAddGeoJSONViaImportData)}</small>
                </>
              )}
              {['Donut', 'Pie'].includes(c.kind) && box('normalize', 'Normalize shares', '비율 정규화 허용')}
              {['Counter', 'Gauge'].includes(c.kind) && num('from', 'Start value', '출발값')}
              <h3>{l(...ui55.visualization.uiNumberFormat)}</h3>
              {field('unit', l(...ui55.common.uiUnit))}
              {field('prefix', l(...ui55.common.uiPrefix))}
              {field('currency', l(...ui55.visualization.uiCurrencyCode))}
              {num('digits', 'Decimals', '소수점')}
              {selectField('round', l(...ui55.common.uiRounding), ['Nearest', 'Floor', 'Ceil', 'Truncate'])}
              {box('compact', 'Compact amounts', '금액 축약')}
              <label>
                <input
                  type="checkbox"
                  checked={s.v.ko}
                  onChange={() => update({ ...doc, visualization: { ...s.v, ko: !s.v.ko } })}
                />
                {l(...ui55.visualization.uiKoreanOutput)}
              </label>
            </>
          ) : mode === 'Motion' ? (
            <>
              <h3>{l(...ui55.visualization.uiTimelineFrames)}</h3>
              <label>
                {l(...ui55.common.uiStart)}
                <input
                  type="number"
                  min={0}
                  value={doc.startFrame}
                  onChange={(e) =>
                    update({ ...doc, startFrame: +e.target.value, endFrame: +e.target.value + s.length })
                  }
                />
              </label>
              <label>
                {l(...ui55.visualization.uiLength)}
                <input
                  type="number"
                  min={1}
                  value={s.length}
                  onChange={(e) =>
                    update({ ...doc, endFrame: doc.startFrame + Math.max(1, +e.target.value) })
                  }
                />
              </label>
              {num('span', 'Duration · 0 = full', '동작 길이 · 0은 전체')}
              {num('delay', 'Delay', '지연')}
              {num('stagger', 'Stagger', '항목 간격')}
              {selectField('easing', l(...ui55.common.uiEasing), ['Linear', 'Smooth', 'Out', 'Step'])}
              <button
                onClick={() =>
                  patch({
                    keys: [
                      ...c.keys.filter(([f]) => f !== s.n),
                      [s.n, Math.min(1, s.n / Math.max(1, s.length - 1))]
                    ]
                  })
                }
              >
                ◆ {l(...ui55.visualization.uiAddKey)}
              </button>
              {c.keys.map(([n, v], i) => (
                <div className="dv-row" key={i}>
                  <button onClick={() => s.seek(n)}>{n} f</button>
                  <input
                    type="number"
                    min={0}
                    max={1}
                    step={0.05}
                    value={v}
                    onChange={(e) =>
                      patch({ keys: c.keys.map((k, j) => (i === j ? [n, +e.target.value] : k)) })
                    }
                  />
                  <button
                    aria-label={uiText55('aRemove')}
                    onClick={() => patch({ keys: c.keys.filter((_, j) => i !== j) })}
                  >
                    −
                  </button>
                </div>
              ))}
              <h3>{l(...ui55.common.uiNarrationSync)}</h3>
              <select value={timing} onChange={(e) => select(e.target.value)}>
                {['Number', ...syncModes].map((q) => (
                  <option value={q} key={q}>
                    {labels(q, ko)}
                  </option>
                ))}
              </select>
              <input
                value={word}
                onChange={(e) => write(e.target.value)}
                placeholder={l(...ui55.visualization.uiWordOrNumber)}
              />
              <button
                data-testid="dv-sync"
                onClick={() => patch(sync(s.a, doc.startFrame, doc.endFrame, timing, word, c))}
              >
                {l(...ui55.visualization.uiSyncNarration)}
              </button>
              {c.sync && (
                <small>
                  {c.sync} · {c.delay} f {c.estimated && l(...ui55.common.uiEstimated)}
                </small>
              )}
            </>
          ) : mode === 'Layout' ? (
            <>
              <h3>{l(...ui55.visualization.uiPositionAndStyle)}</h3>
              {(['x', 'y', 'w', 'h', 'opacity'] as const).map((k, i) => (
                <label key={k}>
                  {
                    [
                      l(...ui55.visualization.uiX),
                      l(...ui55.visualization.uiY),
                      l(...ui55.common.uiWidth),
                      l(...ui55.common.uiHeight),
                      l(...ui55.common.uiOpacity)
                    ][i]
                  }
                  <input
                    type="number"
                    min={0}
                    max={1}
                    step={0.01}
                    value={layer[k]}
                    onChange={(e) =>
                      update({
                        ...doc,
                        layers: doc.layers.map((q) => (q === layer ? { ...q, [k]: +e.target.value } : q))
                      })
                    }
                  />
                </label>
              ))}
              {num('padding', 'Padding', '안쪽 여백', 0.01)}
              {num('ticks', 'Ticks', '눈금')}
              {num('reference', 'Reference', '기준선')}
              {num('forecast', 'Forecast row (0+)', '예측 시작 행 (0부터)')}
              {box('calendar', 'Calendar axis', '날짜 간격')}
              {box('grid', 'Grid', '격자')}
              {box('labels', 'Labels', '레이블')}
              {box('legend', 'Legend', '범례')}
              {box('gradient', 'Gradient', '그라데이션')}
              {box('transparent', 'Transparent', '투명 배경')}
              {(['font', 'numberFont', 'accent', 'secondary', 'background', 'text'] as const).map(
                (key, i) => (
                  <label key={key}>
                    {
                      [
                        l(...ui55.visualization.uiHeading2),
                        l(...ui55.visualization.uiNumbers),
                        l(...ui55.common.uiAccent),
                        l(...ui55.common.uiSecondary),
                        l(...ui55.common.uiBackground),
                        l(...ui55.common.uiText2)
                      ][i]
                    }
                    <input
                      type={i < 2 ? 'text' : 'color'}
                      value={doc.brand[key]}
                      onChange={(e) => update({ ...doc, brand: { ...doc.brand, [key]: e.target.value } })}
                    />
                  </label>
                )
              )}
            </>
          ) : (
            <>
              <h3>{l(...ui55.visualization.uiSourceRecord)}</h3>
              <select value={index} onChange={(e) => pick(+e.target.value)}>
                {data.sources.map((x, i) => (
                  <option key={i} value={i}>
                    {x.datasetName}
                  </option>
                ))}
              </select>
              <select
                data-testid="dv-status"
                value={source.status}
                onChange={(e) =>
                  edit((d) => (d.sources[selected].status = e.target.value as typeof source.status))
                }
              >
                {statuses.map((k) => (
                  <option key={k} value={k}>
                    {labels(k, ko)}
                  </option>
                ))}
              </select>
              {(
                [
                  'publisher',
                  'datasetName',
                  'url',
                  'publication',
                  'period',
                  'accessed',
                  'unit',
                  'method',
                  'notes'
                ] as const
              ).map((k, i) => (
                <label key={k}>
                  {
                    (ko
                      ? [
                          '기관',
                          '자료명',
                          '주소',
                          '발표일',
                          '기준 기간',
                          '수집일',
                          '단위',
                          '조사 방법',
                          '메모'
                        ]
                      : [
                          'Publisher',
                          'Dataset',
                          'URL',
                          'Published',
                          'Period',
                          'Accessed',
                          'Unit',
                          'Method',
                          'Notes'
                        ])[i]
                  }
                  <input
                    value={source[k]}
                    onChange={(e) => edit((d) => (d.sources[selected][k] = e.target.value))}
                  />
                </label>
              ))}
              <button
                onClick={() => {
                  edit((d) =>
                    d.sources.push({
                      ...source,
                      id: crypto.randomUUID(),
                      datasetName: l(...ui55.visualization.uiNewSource),
                      status: 'Missing',
                      publisher: '',
                      url: ''
                    })
                  )
                  pick(data.sources.length)
                }}
              >
                + {l(...ui55.common.uiAddSource)}
              </button>
              {c.ys.map((j, i) => (
                <button key={i} onClick={() => edit((d) => (d.columns[j].source = selected))}>
                  {data.columns[j].name} → {l(...ui55.visualization.uiLinkHere)}
                </button>
              ))}
              {selectField('source', l(...ui55.visualization.uiSourcePosition), ['Bottom', 'Right', 'End'])}
              <label>
                <input
                  type="checkbox"
                  checked={data.frozen}
                  onChange={() =>
                    update({
                      ...doc,
                      visualization: {
                        ...s.v,
                        data: {
                          ...data,
                          frozen: !data.frozen,
                          revision: data.revision + 1,
                          updatedAt: new Date().toISOString()
                        }
                      }
                    })
                  }
                />
                {l(...ui55.visualization.uiFreezeSnapshot)}
              </label>
            </>
          )}
        </fieldset>
      </div>
    </>
  )
}
