import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { SourceBadge } from '../research/Link'
import { useState } from 'react'
import { useLabel } from '../components/engine/state'
import { type Chapter, type Paragraph, type Sentence, visualTypes } from '../../../shared/script/model'
import { allocate, paragraph, sentence, structure, prose } from '../../../shared/script/chapters'
import { commands, edited, replaceAll } from '../../../shared/script/revise'
import { clock } from '../../../shared/script/timing'
import { produce } from './produce'
import { useBook, useTiming, ui, useWriter, safe, edit } from './session'
export function go(id: string) {
  ui({ panel: 'editor', find: '' })
  requestAnimationFrame(() => {
    const t = document.getElementById(id)
    if (!t) return
    for (let e: HTMLElement | null = t; e; e = e.parentElement)
      if (e instanceof HTMLDetailsElement) e.open = true
    t.scrollIntoView({ block: 'center' })
    t.focus()
  })
}
export function Editor() {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    b = useBook(),
    d = b.draft,
    t = useTiming(d),
    w = useWriter()
  const [rep, replace] = useState(''),
    [op, command] = useState(0)
  const select = (c: Chapter, p?: Paragraph, v?: Sentence) =>
    ui({ chapter: c.id, paragraph: p?.id ?? '', sentence: v?.id ?? '', checked: [] })
  function move(i: number, how: Parameters<typeof structure>[2], to?: number) {
    safe(() => {
      edit(structure(d, i, how, to))
      ui({ sentence: '', paragraph: '', chapter: '', checked: [] })
    })
  }
  return (
    <>
      <div className="ai-row">
        <input
          placeholder={l(...ui55.script.uiFind)}
          value={w.find}
          onChange={(e) => ui({ find: e.target.value })}
        />
        <input
          placeholder={l(...ui55.script.uiReplace)}
          value={rep}
          onChange={(e) => replace(e.target.value)}
        />
        <button disabled={!w.find} onClick={() => edit(replaceAll(d, w.find, rep))}>
          {l(...ui55.script.uiReplaceUnlocked)}
        </button>
        <button onClick={() => move(d.chapters.length - 1, 'add')}>+ {l(...ui55.common.uiChapter)}</button>
      </div>
      <label className="stack">
        {l(...ui55.script.uiWorkingTitle)}
        <input
          data-testid="writer-title"
          value={d.title}
          onChange={(e) => edit({ title: e.target.value }, 'title')}
        />
      </label>
      {d.message && <p>{d.message}</p>}
      <div className="ai-row sticky">
        <button onClick={() => ui({ chapter: '', paragraph: '', sentence: '', checked: [] })}>
          {l(...ui55.common.uiAll)}
        </button>
        <b>
          {w.checked.length
            ? w.checked.length
            : w.sentence
              ? l(...ui55.common.uiSentence)
              : w.paragraph
                ? l(...ui55.common.uiParagraph)
                : w.chapter
                  ? l(...ui55.common.uiChapter)
                  : l(...ui55.script.uiAllUnlocked)}
        </b>
        <select value={op} onChange={(e) => command(+e.target.value)}>
          {commands.map((x, i) => (
            <option value={i} key={i}>
              {l(
                x,
                '다시 쓰기|쉽게|늘리기|줄이기|자연스럽게|전문적으로|예시 추가|중복 제거|연결 개선|번역|대안|맞춤법 검토'.split(
                  '|'
                )[i]
              )}
            </option>
          ))}
        </select>
        <button onClick={() => safe(() => produce(commands[op], l))}>
          {l(...ui55.script.uiPreviewEdit)}
        </button>
      </div>
      {!d.chapters.length && (
        <section className="writer-empty">
          <h2>{l(...ui55.script.uiStartWithATopic)}</h2>
          <p>{l(...ui55.script.uiReviewAnOutlineBeforeWritingOr)}</p>
        </section>
      )}
      {d.chapters.map((c, i) => {
        const patch = (v: Partial<Chapter>, key?: string, reflow = false) =>
          safe(() => {
            let chapters = d.chapters.map((x) => (c === x ? { ...c, ...v } : x))
            if (reflow) chapters = allocate(chapters, d.settings, v.target ? c.id : undefined)
            edit({ chapters }, key && c.id + key)
          })
        const locked = c.locked
        const ps = c.paragraphs.filter((p) => !w.find || prose(p).includes(w.find))
        if (w.find && !ps.length) return null
        return (
          <details
            open
            key={c.id}
            id={c.id}
            className="chapter"
            data-current={w.chapter === c.id}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              const from = d.chapters.findIndex(
                (x) => x.id === e.dataTransfer.getData('application/x-bara-chapter')
              )
              if (from >= 0 && from !== i) move(from, 'move', i)
            }}
          >
            <summary
              draggable
              onDragStart={(e) => e.dataTransfer.setData('application/x-bara-chapter', c.id)}
            >
              {String(i + 1).padStart(2, '0')}　{c.title}{' '}
              {w.showTime && (
                <span>
                  {clock(t.chapters[i].seconds)} / {clock(c.target)}
                </span>
              )}
            </summary>
            <div className="ai-row">
              <input
                type="checkbox"
                aria-label={l(...ui55.script.uiSelectChapters)}
                checked={w.checked.includes(c.id)}
                onChange={(e) =>
                  ui({
                    checked: e.target.checked ? [...w.checked, c.id] : w.checked.filter((x) => x !== c.id)
                  })
                }
              />
              <button aria-pressed={w.chapter === c.id && !w.paragraph} onClick={() => select(c)}>
                {l(...ui55.common.uiSelect)}
              </button>
              <button aria-pressed={locked} onClick={() => patch({ locked: !locked })}>
                {l(...ui55.common.uiLock)}
              </button>
              <button disabled={locked} aria-pressed={c.fixed} onClick={() => patch({ fixed: !c.fixed })}>
                {l(...ui55.script.uiFixTime)}
              </button>
              <button aria-label={uiText55('aUp')} disabled={!i} onClick={() => move(i, 'move', i - 1)}>
                ↑
              </button>
              <button
                aria-label={uiText55('aDown')}
                disabled={i === d.chapters.length - 1}
                onClick={() => move(i, 'move', i + 1)}
              >
                ↓
              </button>
              {(['add', 'delete', 'split', 'merge'] as const).map((k, j) => (
                <button key={k} onClick={() => move(i, k)}>
                  {l(k, '추가|삭제|분할|병합'.split('|')[j])}
                </button>
              ))}
              <button
                onClick={() => {
                  select(c)
                  safe(() => produce('again', l))
                }}
              >
                {l(...ui55.common.uiRegenerate2)}
              </button>
            </div>
            <fieldset disabled={locked}>
              <div className="ai-row">
                <input
                  aria-label={l(...ui55.script.uiChapterTitle)}
                  maxLength={500}
                  value={c.title}
                  onChange={(e) => patch({ title: e.target.value }, 'title')}
                />
                <label>
                  {l(...ui55.common.uiSeconds)}
                  <input
                    type="number"
                    min={1}
                    disabled={c.fixed}
                    value={c.target}
                    onChange={(e) => patch({ target: +e.target.value }, 'target', true)}
                  />
                </label>
                <label>
                  {l(...ui55.script.uiWeight)}
                  <input
                    type="number"
                    min={0.01}
                    value={c.weight}
                    onChange={(e) => patch({ weight: +e.target.value }, 'weight', true)}
                  />
                </label>
              </div>
              <details>
                <summary>
                  {l(...ui55.script.uiOutline)} · {c.purpose}
                </summary>
                {(['purpose', 'message', 'keywords', 'visual', 'check'] as const).map((k, j) => (
                  <label key={k}>
                    {l(k, '목적|메시지|키워드|화면|검토'.split('|')[j])}
                    <input value={c[k]} onChange={(e) => patch({ [k]: e.target.value }, k)} />
                  </label>
                ))}
              </details>
              {ps.map((p, j) => {
                const set = (v: Partial<Paragraph>, key?: string) =>
                  patch(
                    { paragraphs: c.paragraphs.map((x) => (x === p ? { ...x, ...v } : x)) },
                    key && p.id + key
                  )
                return (
                  <section className="writer-para" key={p.id}>
                    <button aria-pressed={w.paragraph === p.id && !w.sentence} onClick={() => select(c, p)}>
                      ¶ {j + 1}
                    </button>
                    <button aria-pressed={p.locked} onClick={() => set({ locked: !p.locked })}>
                      {l(...ui55.script.uiLockParagraph)}
                    </button>
                    <fieldset disabled={p.locked}>
                      {p.sentences.map((v) => {
                        const line = (value: Sentence) =>
                          set({ sentences: p.sentences.map((x) => (x === v ? value : x)) }, v.id)
                        const m = t.rows.get(v.id)!
                        return (
                          <div key={v.id} className="writer-line" data-current={v.id === w.sentence}>
                            <textarea
                              id={v.id}
                              rows={Math.max(2, Math.ceil(v.text.length / 36))}
                              value={v.text}
                              readOnly={v.locked}
                              onFocus={() => select(c, p, v)}
                              onChange={(e) => line(edited(v, e.target.value))}
                            />
                            <div>
                              <SourceBadge v={v} />
                              <button
                                title={l(...ui55.script.uiLockSentence)}
                                aria-pressed={v.locked}
                                onClick={() => line({ ...v, locked: !v.locked })}
                              >
                                {v.locked ? '🔒' : '○'}
                              </button>
                              {w.showTime && <small>{m.seconds.toFixed(1)}s</small>}
                            </div>
                            {w.sentence === v.id && (
                              <section>
                                <small>
                                  {m.spoken} ·{' '}
                                  {m.source === 'measured'
                                    ? l(...ui55.script.uiTtsMeasured)
                                    : m.source === 'calibrated'
                                      ? l(...ui55.script.uiCalibrated)
                                      : l(...ui55.script.uiEstimated)}{' '}
                                  · {v.stale ? l(...ui55.script.uiReviewSync) : l(...ui55.script.uiReading)}
                                </small>
                                <details>
                                  <summary>{l(...ui55.script.uiReviewReferences)}</summary>
                                  <label>
                                    {l(...ui55.script.uiReviewedByMe)}
                                    <input
                                      type="checkbox"
                                      checked={v.review === 'reviewed'}
                                      onChange={(e) =>
                                        line({ ...v, review: e.target.checked ? 'reviewed' : 'unverified' })
                                      }
                                    />
                                  </label>
                                  <label>
                                    {l(...ui55.script.uiNote)}
                                    <input
                                      value={v.notes}
                                      maxLength={500}
                                      onChange={(e) => line({ ...v, notes: e.target.value })}
                                    />
                                  </label>
                                  {d.settings.sources.map((a) => (
                                    <label key={a.id}>
                                      {a.title} · {a.date}
                                      <input
                                        type="checkbox"
                                        checked={v.sources.includes(a.id)}
                                        onChange={(e) =>
                                          line({
                                            ...v,
                                            sources: e.target.checked
                                              ? [...v.sources, a.id]
                                              : v.sources.filter((k) => k !== a.id),
                                            review: 'unverified'
                                          })
                                        }
                                      />
                                    </label>
                                  ))}
                                </details>
                                <div className="ai-row">
                                  <label>
                                    {l(...ui55.script.uiPauseS)}
                                    <input
                                      type="number"
                                      disabled={v.locked}
                                      value={v.pause}
                                      min="0"
                                      step=".1"
                                      onChange={(e) => line({ ...v, pause: +e.target.value, stale: true })}
                                    />
                                  </label>
                                  <button
                                    disabled={v.locked}
                                    aria-pressed={v.emphasis}
                                    onClick={() => line({ ...v, emphasis: !v.emphasis, stale: true })}
                                  >
                                    {l(...ui55.script.uiEmphasis)}
                                  </button>
                                  <button
                                    aria-label={uiText55('aRemove')}
                                    disabled={v.locked || p.sentences.length === 1}
                                    onClick={() => set({ sentences: p.sentences.filter((x) => x !== v) })}
                                  >
                                    −
                                  </button>
                                </div>
                              </section>
                            )}
                          </div>
                        )
                      })}
                      <button onClick={() => set({ sentences: [...p.sentences, sentence('')] })}>
                        + {l(...ui55.common.uiSentence)}
                      </button>
                      <details>
                        <summary>
                          {l(...ui55.common.uiDirection)} · {p.direction.visual}
                        </summary>
                        <select
                          value={p.direction.type}
                          onChange={(e) =>
                            set({
                              direction: {
                                ...p.direction,
                                type: visualTypes.parse(e.target.value),
                                real: e.target.value === 'Footage'
                              }
                            })
                          }
                        >
                          {visualTypes.options.map((k, i) => (
                            <option value={k} key={k}>
                              {l(
                                k,
                                '촬영|스톡|정지|AI|3D|인포그래픽|막대|원|선|지도|연대표|순위|비교|카운터|문자|아이콘'.split(
                                  '|'
                                )[i]
                              )}
                            </option>
                          ))}
                        </select>
                        {(['visual', 'search', 'english', 'camera', 'transition', 'sound'] as const).map(
                          (k, i) => (
                            <label key={k}>
                              {l(k, '화면|검색어|영어|카메라|전환|음향'.split('|')[i])}
                              <input
                                value={p.direction[k]}
                                onChange={(e) =>
                                  set({ direction: { ...p.direction, [k]: e.target.value } }, k)
                                }
                              />
                            </label>
                          )
                        )}
                      </details>
                    </fieldset>
                  </section>
                )
              })}
              <button
                onClick={() => {
                  const p = { ...paragraph('…', d.settings), original: '', sentences: [sentence('')] }
                  patch({
                    paragraphs: [...c.paragraphs, p],
                    parts: Math.max(c.parts, c.paragraphs.length + 1)
                  })
                  go(p.sentences[0].id)
                }}
              >
                + {l(...ui55.common.uiParagraph)}
              </button>
              {c.parts > c.paragraphs.length && (
                <button disabled={!c.paragraphs.length} onClick={() => patch({ parts: c.paragraphs.length })}>
                  {l(...ui55.script.uiEndChapterHere)}
                </button>
              )}
            </fieldset>
          </details>
        )
      })}
    </>
  )
}
