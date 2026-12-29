import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { useLabel } from '../components/engine/state'
import { type Source, styles } from '../../../shared/research/model'
import { formats, type Options } from '../../../shared/script/files'
import { credit, modes, refs, report } from '../../../shared/research/publish'
import { rows } from '../../../shared/research/evidence'
import { duration } from '../../../shared/script/timing'
import { apply, draft, rate, current, reset } from '../titles/state'
import { modify } from '../stores/editor'
import { book } from '../script/session'
import { useStudy, useDesk, job, output, patch } from './state'
export function Publish({ a }: { a?: Source }) {
  const s = useStudy(),
    v = useDesk(),
    l = useLabel(),
    d = book().draft,
    c = s.citation
  const [dest, send] = useState(0),
    [format, select] = useState<Options['format']>('md'),
    [mode, pick] = useState(0),
    [date, include] = useState(true),
    [short, type] = useState(''),
    [start, time] = useState(0)
  const text =
    dest === 0
      ? report(s, d, v.lib, format)
      : dest === 1
        ? refs(s, d, modes[mode], a ? [a.id] : [], date)
        : s.notes.map((x) => x.body + ' · ' + x.quote).join('\n')
  const label = short || [a?.publisher, a?.title, a?.reference, a?.published].filter(Boolean).join(' · ')
  const at = Math.round(rate() * start),
    len = Math.round(rate() * c.length),
    risk = current().captions?.tracks.some((t) =>
      t.cues.some((x) => x.startFrame < at + len && x.endFrame > at)
    )
  function overlay() {
    if (!label || start < 0 || !Number.isFinite(start)) throw Error('invalid')
    const face = credit(c, label, rate())
    if (!confirm(l(...ui55.research.uiInsertThisCreditAsAVisible))) return
    if (!draft([{ title: label }], { start: at, duration: len, template: 1 }, face) || !apply()) {
      reset()
      throw Error('invalid')
    }
  }
  return (
    <>
      <div className="ai-row">
        {l(
          'Private report|YouTube sources|Notes|On-screen credit',
          '비공개 보고서|유튜브 참고 자료|메모|화면 출처'
        )
          .split('|')
          .map((x, i) => (
            <button
              key={i}
              aria-pressed={dest === i}
              onClick={() => {
                send(i)
                select('md')
              }}
            >
              {x}
            </button>
          ))}
      </div>
      {dest === 1 && (
        <>
          <small>{l(...ui55.research.uiOnlySourcesMarkedPublicReviewAll)}</small>
          <select value={mode} onChange={(e) => pick(+e.target.value)}>
            {modes.map((x, i) => (
              <option key={x} value={i}>
                {l(x, '전체|사용한 자료|챕터별|기관별|통계|논문|현재 자료'.split('|')[i])}
              </option>
            ))}
          </select>
          <button aria-pressed={date} onClick={() => include(!date)}>
            {l(...ui55.research.uiAccessDate)}
          </button>
          <button disabled={!text} onClick={() => job(() => navigator.clipboard.writeText(text))}>
            {l(...ui55.common.uiCopy)}
          </button>
          <button
            disabled={!text}
            onClick={() =>
              job(() => {
                if (
                  confirm(l(...ui55.research.uiAppendToProjectDescription)) &&
                  !modify((p) => ({
                    metadata: {
                      ...p.metadata,
                      description: [p.metadata.description, text].filter(Boolean).join('\n')
                    }
                  }))
                )
                  throw Error('size')
              })
            }
          >
            {l(...ui55.research.uiAppendToMetadata)}
          </button>
        </>
      )}
      {dest !== 3 ? (
        <>
          <select
            value={format}
            data-testid="rs-format"
            onChange={(e) => select(formats.parse(e.target.value))}
          >
            {(dest ? ['txt', 'md'] : formats.options).map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
          <button
            data-testid="rs-export"
            className="primary"
            disabled={!text}
            onClick={() => job(() => output(format, text))}
          >
            {l(...ui55.common.uiExport3)}
          </button>
          <pre>{text.slice(0, 60000)}</pre>
        </>
      ) : (
        <>
          <h3>{label}</h3>
          <input
            placeholder={l(...ui55.research.uiCustomCredit)}
            value={short}
            onChange={(e) => type(e.target.value)}
          />
          <select
            value={c.style}
            onChange={(e) => patch({ citation: { ...c, style: styles[e.target.selectedIndex] } })}
          >
            {styles.map((x, i) => (
              <option key={x} value={x}>
                {l(
                  x,
                  '왼쪽 아래|오른쪽 아래|가운데 아래|정보 카드|다큐멘터리|그래프 하단|엔딩|사용자 지정'.split(
                    '|'
                  )[i]
                )}
              </option>
            ))}
          </select>
          <label>
            {l(...ui55.research.uiStartS)}
            <input type="number" value={start} onChange={(e) => time(+e.target.value)} />
          </label>
          <select
            onChange={(e) => {
              let n = 0
              const t = duration(d, current().narration)
              for (const [id, r] of t.rows) {
                if (id === e.target.value) {
                  time(n)
                  break
                }
                n += r.seconds
              }
            }}
          >
            <option>{l(...ui55.research.uiFromSentenceTiming)}</option>
            {rows(d).map(({ v }) => (
              <option value={v.id} key={v.id}>
                {v.text.slice(0, 80)}
              </option>
            ))}
          </select>
          <div className="rs-fields">
            {(['size', 'font', 'fg', 'bg', 'opacity', 'length', 'fade', 'x', 'y'] as const).map((k, i) => (
              <label key={k}>
                {l(k, '크기|글꼴|글자색|배경|투명도|길이(초)|페이드|가로|세로'.split('|')[i])}
                <input
                  type={typeof c[k] === 'number' ? 'number' : i === 1 ? 'text' : 'color'}
                  step={0.05}
                  value={c[k] || (k === 'fg' ? '#ffffff' : k === 'bg' ? '#141517' : c[k])}
                  onChange={(e) =>
                    patch(
                      {
                        citation: { ...c, [k]: typeof c[k] === 'number' ? +e.target.value : e.target.value }
                      },
                      k
                    )
                  }
                />
              </label>
            ))}
          </div>
          {risk && <p className="warn">⚠ {l(...ui55.research.uiCaptionAtTheSameTimeCheck)}</p>}
          <button onClick={() => job(overlay)}>{l(...ui55.research.uiInsertTitleClip)}</button>
        </>
      )}
    </>
  )
}
