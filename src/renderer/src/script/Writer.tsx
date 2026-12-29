import { ui55 } from '../i18n/labels'
import { SourceBadge } from '../research/Link'
import { openResearch } from '../research/state'
import { rows } from '../../../shared/research/evidence'
import { useMemo, useState, type CSSProperties } from 'react'
import { useLabel } from '../components/engine/state'
import { SettingsPanel } from './Settings'
import { Candidates, Quality, Claims, Scenes, Versions } from './Review'
import { Files, Transfer } from './Files'
import { Editor, go } from './Editor'
import { stop, panels, ui, update, edit, useBook, useTiming, useWriter, book, persist, safe } from './session'
import { budget, produce, type Action } from './produce'
import { blank } from '../../../shared/script/model'
import { clock } from '../../../shared/script/timing'
import { facts, review } from '../../../shared/script/review'
import { complete } from '../../../shared/script/chapters'
import { approve, checkpoint } from '../../../shared/script/revise'
import { useError } from '../ai/labels'
import { openAI, useAI } from '../ai/state'
import { save } from '../features/projects'
import './writer.css'

const components = {
  editor: Editor,
  candidates: Candidates,
  quality: Quality,
  claims: Claims,
  scenes: Scenes,
  versions: Versions,
  files: Files,
  transfer: Transfer
}
function Progress({ id }: { id: string }) {
  return useAI((x) => x.entries.find((e) => e.r.id === id)?.text.length ?? 0)
}
export function Writer() {
  const w = useWriter(),
    b = useBook(),
    d = b.draft,
    s = d.settings,
    t = useTiming(d),
    stats = useMemo(() => review(d), [d]),
    count = useMemo(() => facts(d).length, [d]),
    l = useLabel(),
    msg = useError(),
    Body = components[w.panel]
  const draft = !!d.chapters.length,
    ready = complete(d),
    action = draft ? 'resume' : 'quick',
    estimate = budget(d, action, 5)
  const run = (k: Action) => safe(() => produce(k, l))
  const [size, font] = useState(15),
    [line, height] = useState(1.75),
    [side, width] = useState(265),
    [contrast, theme] = useState(false)
  const wizard = l(
    'Topic|Content type|Duration|Audience & voice|References|Model|Generate outline|Review chapters|Generate draft|Length & quality|Review facts|Approve & save',
    '주제|콘텐츠 유형|시간|시청자와 문체|참고 자료|모델|구성안 생성|챕터 검토|대본 생성|분량과 품질|사실 검토|승인과 저장'
  ).split('|')
  function step(n: number) {
    edit({ step: n })
    ui({ panel: n === 9 ? 'quality' : n === 10 ? 'claims' : 'editor' })
  }
  async function finish() {
    persist(approve(book(), l(...ui55.script.uiApproved)))
    ui({ panel: 'transfer', wizard: false })
    await save()
  }
  const errors: Record<string, string> = {
    unsourced: l(...ui55.script.uiAnUnsupportedFigureWasReturnedReview),
    topic: l(...ui55.script.uiEnterATopicFirst),
    locked: l(...ui55.script.uiCheckLocksAndSelectedChapters),
    duration: l(...ui55.script.uiLockedTimesConflictWithTheTarget),
    outline: l(...ui55.script.uiCheckChapterCountAndLocks),
    cancelled: l(...ui55.script.uiStoppedCompletedPartsRetained),
    incomplete: l(...ui55.script.uiCheckMissingSectionsCountOrUnchanged)
  }
  return (
    <div
      className={'writer' + (w.focus ? ' focus' : '') + (contrast ? ' contrast' : '')}
      data-testid="writer"
      style={{ '--font': size + 'px', '--side': side + 'px', '--line': line } as CSSProperties}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing || e.keyCode === 229) e.stopPropagation()
      }}
    >
      <div className="writer-head">
        <div className="ai-row">
          <b>{l(...ui55.common.uiYoutubeScript)}</b>
          <button onClick={() => openAI('storyboard')}>{l(...ui55.common.uiStoryboard)}</button>
          <button onClick={() => openResearch(w.sentence, s.topic)}>{l(...ui55.common.uiResearch)}</button>
          <button
            disabled={!!w.busy}
            onClick={() => {
              if (
                (d.title || d.settings.topic || draft) &&
                !window.confirm(l(...ui55.script.uiArchiveThisDraftAndStartOver))
              )
                return
              update((x) => ({
                ...checkpoint(x, l(...ui55.script.uiPreviousDraft)),
                draft: blank(d.projectId)
              }))
              ui({
                panel: 'editor',
                pending: undefined,
                checked: [],
                paragraph: '',
                chapter: '',
                sentence: ''
              })
            }}
          >
            {l(...ui55.script.uiNew)}
          </button>
          <button aria-pressed={w.wizard} onClick={() => ui({ wizard: !w.wizard })}>
            {l(...ui55.common.uiWizard)}
          </button>
          <button disabled={!!w.busy} data-testid="writer-outline" onClick={() => run('outline')}>
            {l(...ui55.script.uiGenerateOutline)}
          </button>
          <button
            disabled={!!w.busy}
            data-testid="writer-run"
            className="primary"
            onClick={() => run(ready ? 'quick' : action)}
          >
            {draft && !ready
              ? l(...ui55.script.uiContinueDraft)
              : ready
                ? l(...ui55.common.uiRegenerate)
                : l(...ui55.script.uiGenerateScript)}
          </button>
          {w.busy ? (
            <button onClick={stop}>{l(...ui55.common.uiStop)}</button>
          ) : (
            <>
              <button disabled={!draft} onClick={() => run('Expand')}>
                {l(...ui55.script.uiExpand)}
              </button>
              <button disabled={!draft} onClick={() => run('Shorten')}>
                {l(...ui55.script.uiShorten)}
              </button>
              <button
                onClick={() =>
                  safe(async () => {
                    if (!b.draft.revision && !b.draft.settings.topic) return
                    persist(b)
                    await save()
                  })
                }
              >
                {l(...ui55.common.uiSaveDraft)}
              </button>
              <button
                data-testid="writer-approve"
                disabled={!ready || d.status === 'approved'}
                onClick={() => safe(finish)}
              >
                {l(...ui55.script.uiApproveSave)}
              </button>
            </>
          )}
          <button onClick={() => ui({ focus: !w.focus })}>
            {w.focus ? l(...ui55.script.uiShowPanels) : l(...ui55.script.uiFocus)}
          </button>
        </div>
        <div className="ai-row">
          {panels.map((k, i) => (
            <button
              key={k}
              data-testid={'writer-' + k}
              aria-pressed={w.panel === k}
              onClick={() => ui({ panel: k })}
            >
              {
                l(
                  'Editor|Ideas & hooks|Analyze|Fact review|Scenes|Versions|Import & export|Narration',
                  '편집|후보|분석|사실 검토|장면|버전|입출력|나레이션'
                ).split('|')[i]
              }
              {k === 'versions' && w.pending ? ' •' : ''}
            </button>
          ))}
        </div>
        {w.wizard && (
          <div className="ai-row">
            <b>
              {d.step + 1} / 12　{wizard[d.step]}
            </b>
            <button disabled={!d.step || !!w.busy} onClick={() => step(d.step - 1)}>
              {l(...ui55.common.uiBack)}
            </button>
            {[6, 8].includes(d.step) && (
              <button disabled={!!w.busy} onClick={() => run(d.step === 6 ? 'outline' : 'resume')}>
                {l(...ui55.common.uiGenerate)}
              </button>
            )}
            <button
              disabled={
                !!w.busy ||
                (!d.step && !s.topic.trim()) ||
                (d.step === 6 && !draft) ||
                (d.step >= 8 && !ready)
              }
              onClick={() => (d.step === 11 ? safe(finish) : step(d.step + 1))}
            >
              {d.step === 11 ? l(...ui55.script.uiFinish) : l(...ui55.common.uiNext)}
            </button>
          </div>
        )}
      </div>
      <fieldset className="writer-left" disabled={!!w.busy}>
        <SettingsPanel />
      </fieldset>
      <fieldset className="writer-body" disabled={!!w.busy}>
        <Body />
      </fieldset>
      <div className="writer-right">
        <h3>{l(...ui55.script.uiScriptInspector)}</h3>
        {w.sentence &&
          rows(d)
            .filter((r) => r.v.id === w.sentence)
            .map(({ v }) => <SourceBadge v={v} key={v.id} detail />)}
        <b className="time">
          {clock(t.estimate)} / {clock(s.target)}
        </b>
        <p>
          {l(...ui55.script.uiEstimatedTarget)} · ±{s.tolerance}%
        </p>
        <p>
          {l(...ui55.script.uiTtsMeasured2)}　{t.measured ? clock(t.measured) : '—'}
        </p>
        {t.measured === undefined && t.seconds !== t.estimate && (
          <p>
            {l(...ui55.script.uiAdjusted)} {clock(t.seconds)}
          </p>
        )}
        <p className={t.within ? 'ok' : 'warn'}>
          {t.delta > 0 ? '+' : '−'}
          {clock(Math.abs(t.delta))} ·{' '}
          {d.status === 'approved' ? l(...ui55.common.uiApproved2) : l(...ui55.common.uiDraft)}
        </p>
        <p>
          {stats.stats[0]} {l(...ui55.common.uiCharacters)} · {count} {l(...ui55.script.uiClaims)}
        </p>
        <small>
          {stats.words
            .slice(0, 8)
            .map((x) => x[0])
            .join(' · ')}
        </small>
        <h3>{l(...ui55.common.uiChapters)}</h3>
        {d.chapters.map((c, i) => (
          <button
            key={c.id}
            className="ai-link"
            aria-pressed={w.chapter === c.id}
            onClick={() => {
              ui({ chapter: c.id, paragraph: '', sentence: '', checked: [] })
              go(c.id)
            }}
          >
            {i + 1}　{c.title}{' '}
            {w.showTime && (
              <small>
                {clock(t.chapters[i].seconds)} / {clock(c.target)}
              </small>
            )}
          </button>
        ))}
        <details>
          <summary>{l(...ui55.common.uiDisplay)}</summary>
          {[
            [size, 12, 24, font],
            [line, 1, 3, height],
            [side, 208, 340, width]
          ].map(([v, min, max, set], i) => (
            <label key={i}>
              {l('Size|Spacing|Panels', '크기|행간|패널').split('|')[i]}
              <input
                type="range"
                min={Number(min)}
                max={Number(max)}
                step={i === 1 ? 0.1 : 1}
                value={Number(v)}
                onChange={(e) => typeof set === 'function' && set(+e.target.value)}
              />
            </label>
          ))}
          <button onClick={() => theme(!contrast)}>{l(...ui55.script.uiContrast)}</button>
          <button onClick={() => ui({ showTime: !w.showTime })}>{l(...ui55.common.uiTiming)}</button>
        </details>
      </div>
      <div className="writer-foot">
        <div className="chapter-track">
          {d.chapters.map((c, i) => (
            <button title={c.title} key={c.id} style={{ flex: c.target }} onClick={() => go(c.id)}>
              {i + 1}
            </button>
          ))}
        </div>
        {w.error && (
          <strong role="alert" onClick={() => ui({ error: '' })}>
            {errors[w.error] ?? msg(w.error)} ×{' '}
          </strong>
        )}
        {w.status && (
          <span className="ok">
            {w.status === 'exported' ? l(...ui55.script.uiExported) : l(...ui55.script.uiScenesAppended)}{' '}
            ·{' '}
          </span>
        )}
        {w.busy ? (
          <>
            {w.done} / ~{w.total} · <Progress id={w.request} /> {l(...ui55.common.uiCharacters)}
          </>
        ) : (
          !ready && (
            <>
              {l(...ui55.script.uiEstimatedRequests)} ≤ {estimate.total} · USD{' '}
              {estimate.cost?.toFixed(4) ?? '—'}　
            </>
          )
        )}
        {w.tokens || '—'} {l(...ui55.common.uiTokens)} · {l(...ui55.script.uiEstimate)} USD{' '}
        {w.cost.toFixed(4)}
      </div>
    </div>
  )
}
