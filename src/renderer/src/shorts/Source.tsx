import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { modes, type Options } from '../../../shared/shorts/schema'
import { templates } from '../../../shared/shorts/templates'
import { useSelectionStore } from '../stores/editor'
import { ko } from '../components/engine/state'
import type { Studio } from './session'
export const scoreNames = (l: Studio['l']) =>
  l(
    'Information|Context|Hook|Visual|Audio|Text|Novelty|Reframe',
    '정보|문맥|도입|화면|소리|문장|새로움|구도'
  ).split('|')
export function Source({ s }: { s: Studio }) {
  const uiText55 = useLocaleText()

  const { l, p, o, configure: set, stats, a } = s
  const clipId = useSelectionStore((v) => v.clipId),
    clip = a.clips.find((x) => x.id === clipId)
  const [name, edit] = useState('')
  const q = o.quiz ?? { question: '', options: ['', '', ''], answer: 0, explanation: '', verified: false }
  function quiz(x: Partial<typeof q>) {
    set({ quiz: { ...q, verified: false, ...x } })
  }
  const modesKo =
    '하이라이트|챕터|개별 순위|TOP 3|요약|핵심 문장|명언|데이터|학습|질문과 답|인터뷰|이야기|비교|예고|수동 구간|대본|이미지|표|오디오|사용자 지정|TOP 5|TOP 10|1위|상위 비교|퀴즈'.split(
      '|'
    )
  const num = (k: keyof Options, t: string, min: number, max: number, step = 1) => (
    <label>
      {t}
      <input
        data-testid={'ss-' + k}
        type="number"
        min={min}
        max={max}
        step={step}
        value={Number(o[k])}
        onChange={(e) => set({ [k]: +e.target.value })}
      />
    </label>
  )
  return (
    <fieldset disabled={!!s.busy} className="ss-stack">
      <strong>{l(...ui55.shorts.ui01SourceLibrary)}</strong>
      <select
        data-testid="ss-asset"
        value={o.asset}
        onChange={(e) => set({ asset: e.target.value, rights: false })}
      >
        <option value="">
          {l(...ui55.common.uiTimeline)} · {p.name}
        </option>
        {p.mediaAssets
          .filter((m) => m.type !== 'subtitle')
          .map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
      </select>
      <select
        data-testid="ss-mode"
        value={o.mode}
        onChange={(e) => set({ mode: e.target.value as Options['mode'] })}
      >
        {modes.map((m, i) => (
          <option key={m} value={m}>
            {l(m, modesKo[i])}
          </option>
        ))}
      </select>
      <select
        data-testid="ss-template"
        value={o.template}
        onChange={(e) => set(templates[+e.target.value - 1]?.patch ?? { template: 0 })}
      >
        <option value="0">
          {l(...ui55.common.uiTemplates)} · {templates.length}
        </option>
        {templates.map((t) => (
          <option key={t.id} value={t.id}>
            {t.id} · {l(t.name, t.ko)} · {t.patch.duration}s
          </option>
        ))}
      </select>
      {o.template > 0 && (
        <small>{l(templates[o.template - 1].description[0], templates[o.template - 1].description[1])}</small>
      )}
      <input
        value={o.title}
        maxLength={160}
        placeholder={l(...ui55.shorts.uiOptionalTitle)}
        onChange={(e) => set({ title: e.target.value })}
      />
      <div className="ss-two">
        {num('count', l(...ui55.shorts.uiCount0Auto), 0, 60)}
        {num('duration', l(...ui55.common.uiSeconds), 15, 180)}
      </div>
      {o.mode === 'Manual' && (
        <div className="ss-two">
          {num('from', l(...ui55.shorts.uiInFrame), 0, 1e9)}
          {num('to', l(...ui55.shorts.uiOut0Auto), 0, 1e9)}
        </div>
      )}
      {['Manual', 'Script', 'Images', 'Table', 'Data'].includes(o.mode) && (
        <textarea
          data-testid="ss-script"
          placeholder={l(...ui55.shorts.uiScriptOrCaption)}
          value={o.script}
          maxLength={50000}
          onChange={(e) => set({ script: e.target.value })}
        />
      )}
      {['Table', 'Data'].includes(o.mode) && (
        <>
          <button onClick={() => void s.documentFile()}>{l(...ui55.shorts.uiOpenTable)}</button>
          <textarea
            placeholder={l(...ui55.shorts.uiNameValue)}
            value={o.data}
            onChange={(e) => set({ data: e.target.value })}
          />
        </>
      )}
      {o.mode === 'Quiz' && (
        <>
          <textarea
            placeholder={l(...ui55.shorts.uiQuestion)}
            value={q.question}
            onChange={(e) => quiz({ question: e.target.value })}
          />
          <small>{l(...ui55.shorts.uiSelectCorrectAnswer)}</small>
          {q.options.map((x, i) => (
            <label key={i}>
              <input
                type="radio"
                name="answer"
                checked={q.answer === i}
                onChange={() => quiz({ answer: i })}
              />
              <input
                placeholder={String(i + 1)}
                value={x}
                onChange={(e) => quiz({ options: q.options.map((v, j) => (i === j ? e.target.value : v)) })}
              />
            </label>
          ))}
          <div className="ss-row">
            <button
              aria-label={uiText55('aAdd')}
              disabled={q.options.length >= 6}
              onClick={() => quiz({ options: [...q.options, ''] })}
            >
              +
            </button>
            <button
              aria-label={uiText55('aRemove')}
              disabled={q.options.length <= 2}
              onClick={() => quiz({ options: q.options.slice(0, -1), answer: 0 })}
            >
              −
            </button>
          </div>
          <textarea
            placeholder={l(...ui55.shorts.uiExplanation)}
            value={q.explanation}
            onChange={(e) => quiz({ explanation: e.target.value })}
          />
          <label>
            <input
              type="checkbox"
              checked={q.verified}
              onChange={(e) => quiz({ verified: e.target.checked })}
            />
            {l(...ui55.shorts.uiAnswerVerified)}
          </label>
        </>
      )}
      <input
        placeholder={l(...ui55.shorts.uiSourceCitation)}
        value={o.source}
        maxLength={512}
        onChange={(e) =>
          set({ source: e.target.value, quiz: o.quiz ? { ...q, verified: false } : undefined })
        }
      />
      <label>
        <input
          data-testid="ss-rights"
          type="checkbox"
          checked={o.rights}
          onChange={(e) => s.visual({ rights: e.target.checked })}
        />
        {l(...ui55.shorts.uiIHaveMediaRights)}
      </label>
      <label>
        <input type="checkbox" checked={o.sample} onChange={(e) => set({ sample: e.target.checked })} />
        {l(...ui55.shorts.uiLabelFictionalData)}
      </label>
      {o.asset && (
        <>
          <label>
            <input type="checkbox" checked={s.stt} onChange={(e) => s.listen(e.target.checked)} />
            {l(...ui55.shorts.uiAnalyzeWithLocalWhisperSmall)}
          </label>
          <small>{l(...ui55.shorts.uiBakedTextCannotBeSeparatedCheck)}</small>
        </>
      )}
      {clip && (
        <button
          onClick={() =>
            set({
              asset: '',
              mode: 'Manual',
              from: clip.startFrame,
              to: clip.startFrame + clip.durationFrames,
              duration: Math.max(15, Math.min(180, Math.ceil(clip.durationFrames / a.fps)))
            })
          }
        >
          {l(...ui55.shorts.uiUseSelectedClipRange)}
        </button>
      )}
      {a.rankingData?.snapshot.length === 10 && (
        <button
          data-testid="ss-series"
          onClick={() => void s.search(false, { asset: '', mode: 'Ranking', duration: 45, count: 12 }, true)}
        >
          {l(...ui55.shorts.uiRankingSeries10TOP3TOP)}
        </button>
      )}
      <button className="ss-blue" data-testid="ss-analyze" onClick={() => void s.search(true)}>
        {l(...ui55.shorts.uiAnalyzeVideo)}
      </button>
      <button data-testid="ss-find" onClick={() => void s.search(false)}>
        {l(...ui55.shorts.uiFindHighlightsTimelineRules)}
      </button>
      {stats && (
        <>
          <small>
            {l(...ui55.shorts.uiCutsTrackingCache)} · {stats.boundaries.length} / {stats.tracking.length} /{' '}
            {stats.hits} · {stats.elapsed} ms
          </small>
          {!!stats.energy.length && (
            <svg width="100%" height="38" viewBox="0 0 200 40" preserveAspectRatio="none">
              {stats.energy.slice(0, 1000).map((v, i) => (
                <path
                  key={i}
                  d={'M' + (200 * i) / Math.min(1000, stats.energy.length) + ' 20v' + -18 * v + 'v' + 36 * v}
                  stroke="#5bbecc"
                />
              ))}
            </svg>
          )}
        </>
      )}
      <details>
        <summary>{l(...ui55.shorts.uiScoringLimits)}</summary>
        {num('threshold', l(...ui55.shorts.uiMinimumScore), 0, 100)}
        {num('overlap', l(...ui55.shorts.uiOverlap), 0, 1, 0.05)}
        {num('min', l(...ui55.shorts.uiMinimumSeconds), 1, 180)}
        {num('max', l(...ui55.shorts.uiMaximumSeconds), 15, 180)}
        {scoreNames(l).map((t, i) => (
          <label key={i}>
            {t}
            <input
              type="range"
              min="0"
              max="100"
              value={o.weights[i]}
              onChange={(e) => set({ weights: o.weights.map((x, j) => (i === j ? +e.target.value : x)) })}
            />
            {o.weights[i]}
          </label>
        ))}
        {(['intro', 'ending', 'combine'] as const).map((k, i) => (
          <label key={k}>
            <input type="checkbox" checked={o[k]} onChange={(e) => set({ [k]: e.target.checked })} />
            {l(
              ['Include start', 'Include end', 'Combine excerpts'][i],
              ['도입 포함', '마지막 포함', '여러 구간 결합'][i]
            )}
          </label>
        ))}
      </details>
      <details>
        <summary>
          {l(...ui55.shorts.uiSourceRanges)} · {a.spans.length}
        </summary>
        {a.spans.slice(0, 300).map((x, i) => (
          <button key={i} onClick={() => set({ mode: 'Manual', from: x.from, to: x.to, script: x.text })}>
            {x.from} · {(x.text || x.title).slice(0, 50)}
          </button>
        ))}
      </details>
      <details>
        <summary>{l(...ui55.shorts.uiMyTemplates)}</summary>
        <input
          placeholder={ko() ? '이름' : 'Name'}
          value={name}
          maxLength={100}
          onChange={(e) => edit(e.target.value)}
        />
        <button disabled={!name.trim()} onClick={() => void s.saveStyle(name)}>
          {l(...ui55.shorts.uiSaveStyle)}
        </button>
        {s.styles.map((x) => (
          <button
            key={x.name}
            onClick={() =>
              set({
                ...x.options,
                asset: o.asset,
                script: o.script,
                data: o.data,
                title: o.title,
                source: o.source
              })
            }
          >
            {x.name}
          </button>
        ))}
      </details>
    </fieldset>
  )
}
