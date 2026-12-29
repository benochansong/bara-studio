import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { createPortal } from 'react-dom'
import { useState, useRef, useEffect } from 'react'
import { Trophy, Undo2, Redo2, X, GripVertical, ChevronRight } from 'lucide-react'
import { useLabel } from '../components/engine/state'
import { useRank } from './session'
import { Wizard, steps, koSteps } from './Wizard'
import { Row } from './Data'
import { Issues, Monitor, Review } from './Studio'
import { fps } from '../../../shared/ranking/model'
import './rank.css'
export function RankingLink() {
  const l = useLabel()
  return (
    <button data-testid="rk-open" onClick={() => window.dispatchEvent(new Event('bara-rank'))}>
      <Trophy size={14} />
      {l(...ui55.ranking.uiRankingStudio)}
    </button>
  )
}
export function RankingWorkspace() {
  const [visible, show] = useState(false)
  useEffect(() => {
    const open = () => show(true)
    function key(e: KeyboardEvent) {
      if (
        e.ctrlKey &&
        e.altKey &&
        e.shiftKey &&
        e.code === 'KeyR' &&
        !e.repeat &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        e.stopPropagation()
        open()
      }
    }
    window.addEventListener('bara-rank', open)
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('bara-rank', open)
      window.removeEventListener('keydown', key, true)
    }
  }, [])
  return visible ? createPortal(<Editor close={() => show(false)} />, document.body) : null
}
function Editor({ close }: { close: () => void }) {
  const uiText55 = useLocaleText()

  const ref = useRef<HTMLDialogElement>(null),
    s = useRank(close),
    { l, t, r, ko, go, step, busy, ctl, info, result, chapter } = s
  const [paused, pause] = useState(false)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  function exit() {
    if (!busy && (!s.dirty || confirm(l(...ui55.common.uiDiscardUnappliedChanges)))) close()
  }
  const list = [...result.display, ...r.items.filter((i) => !result.display.some((x) => i.id === x.id))],
    rate = fps(r),
    progress = r.chapters.length ? info.n / r.chapters.length : 0
  return (
    <dialog
      ref={ref}
      className="rk"
      data-testid="rk"
      onCancel={(e) => {
        e.preventDefault()
        exit()
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.ctrlKey && ['KeyY', 'KeyZ'].includes(e.code)) {
          e.preventDefault()
          s.undo(e.code === 'KeyY' || e.shiftKey)
        }
      }}
    >
      <header>
        <Trophy size={20} />
        <strong>{l(...ui55.ranking.uiRankingStudio)}</strong>
        <button disabled={busy} onClick={s.reset}>
          ＋ {l(...ui55.common.uiNew)}
        </button>
        <button aria-label={uiText55('undo')} disabled={busy} onClick={() => s.undo()}>
          <Undo2 size={16} />
        </button>
        <button aria-label={uiText55('redo')} disabled={busy} onClick={() => s.undo(true)}>
          <Redo2 size={16} />
        </button>
        <small>
          {r.width} × {r.height} · {+rate.toFixed(3)} fps
        </small>
        <span className="rk-spacer" />
        <button disabled={busy} onClick={s.save}>
          {l(...ui55.ranking.uiKeepDraftInProject)}
        </button>
        <button
          data-testid="rk-start"
          className="rk-blue"
          disabled={busy}
          onClick={() => {
            pause(false)
            void s.run(r.automation === 'Assisted' ? 'Selected' : 'All')
          }}
        >
          {r.status === 'Failed'
            ? l(...ui55.ranking.uiRetry)
            : r.status === 'Paused' || r.status === 'Cancelled' || r.status === 'Planning'
              ? l(...ui55.common.uiResume2)
              : l(...ui55.ranking.uiStart)}
        </button>
        <button
          data-testid="rk-apply"
          disabled={busy || s.stale || r.status !== 'Ready' || s.warnings.some((w) => w.level === 'Error')}
          className="rk-blue"
          onClick={() => void s.run('All', true)}
        >
          {l(...ui55.ranking.uiApproveApply)}
        </button>
        <button data-testid="rk-close" disabled={busy} onClick={exit}>
          {r.status === 'Applied' ? l(...ui55.ranking.uiOpenTimeline) : <X size={16} />}
        </button>
      </header>
      <nav>
        {(ko ? koSteps : steps).map((k, j) => (
          <button data-testid={'rk-step-' + j} aria-pressed={step === j} key={j} onClick={() => go(j)}>
            {j + 1} · {k}
          </button>
        ))}
      </nav>
      <div className="rk-main">
        <aside>
          <h3>
            TOP {r.count} · {result.ranked.length} / {r.items.length}
          </h3>
          {list.map((i) => {
            const row = result.ranked.find((x) => x.id === i.id),
              prev = r.snapshot.find((x) => x.id === i.id),
              score = row?.score
            return (
              <button
                data-testid={'rk-row-' + (row?.rank ?? i.id)}
                key={i.id}
                className="rk-row"
                aria-pressed={s.item?.id === i.id}
                disabled={busy}
                draggable
                onDragStart={(e) => e.dataTransfer.setData('text/plain', i.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const id = e.dataTransfer.getData('text/plain'),
                    ids = list.map((x) => x.id)
                  if (id === i.id || !ids.includes(id)) return
                  ids.splice(ids.indexOf(id), 1)
                  ids.splice(ids.indexOf(i.id), 0, id)
                  s.update({ order: 'Custom', custom: ids })
                }}
                onClick={() => s.pick(i.id)}
              >
                <GripVertical size={13} />
                <b>
                  {prev && prev.rank !== row?.rank ? prev.rank + '→' : ''}
                  {row?.rank ?? '–'}
                </b>
                <span>
                  {i.title || l(...ui55.ranking.uiNewEntry)}
                  <small>
                    {i.locked ? '🔒 ' : ''}
                    {t(r.checkpoint[i.id] ?? 'Waiting')} {score != null ? ' · ' + +score.toFixed(2) : ''}
                  </small>
                </span>
              </button>
            )
          })}
          {!list.length && (
            <button onClick={() => go(2)}>
              {l(...ui55.ranking.uiAddYourData)} <ChevronRight size={14} />
            </button>
          )}
        </aside>
        <main>
          <h2>{(ko ? koSteps : steps)[step]}</h2>
          {step === 9 ? (
            <Monitor s={s} />
          ) : (
            <fieldset disabled={busy}>
              <Wizard s={s} />
            </fieldset>
          )}
          {step !== 9 && (
            <div className="rk-line">
              <button disabled={!step} onClick={() => go(step - 1)}>
                {l(...ui55.common.uiBack)}
              </button>
              <span className="rk-spacer" />
              <button className="rk-blue" onClick={() => go(step + 1)}>
                {l(...ui55.common.uiNext)} →
              </button>
            </div>
          )}
        </main>
        <aside>
          {step === 9 && (
            <div className="rk-box">
              <strong>{l(...ui55.ranking.uiProduction)}</strong>
              <small>
                {l(...ui55.ranking.uiChaptersReady)} ·{' '}
                {Object.values(r.checkpoint).filter((x) => x === 'Ready').length} / {r.chapters.length}
              </small>
              <small>
                {t('Media')} · {r.chapters.flatMap((c) => c.scenes).filter((x) => x.media).length}　
                {t('Voice')} · {r.chapters.flatMap((c) => c.scenes).filter((x) => x.voice).length}
              </small>
              <small>
                {t('Subtitles')} ·{' '}
                {r.auto.includes('Subtitles')
                  ? r.chapters.flatMap((c) => c.scenes).filter((x) => x.caption).length
                  : 0}
                　{t('Charts')} ·{' '}
                {r.auto.includes('Charts')
                  ? r.chapters
                      .flatMap((c) => c.scenes)
                      .filter((x) => ['Trend', 'Metric', 'Race', 'Compare'].includes(x.kind)).length
                  : 0}
              </small>
            </div>
          )}
          <fieldset disabled={busy}>
            <Row s={s} />
            {step === 9 && <Review s={s} />}
          </fieldset>
          <Issues s={s} />
        </aside>
      </div>
      <footer>
        <div className="rk-line">
          <strong>{t(busy ? info.stage : r.status)}</strong>
          <small>
            {(r.actual / rate).toFixed(1)} / {r.duration} s · $0
          </small>
          {busy && (
            <>
              <progress max={1} value={progress} />
              <span>
                {info.n} / {r.chapters.length} · {info.eta || '–'} s
              </span>
              <button
                onClick={() => {
                  ctl.current.paused = !paused
                  pause(!paused)
                }}
              >
                {paused ? l(...ui55.common.uiResume2) : l(...ui55.ranking.uiPause)}
              </button>
              <button
                onClick={() => {
                  ctl.current.skip = true
                }}
              >
                {l(...ui55.ranking.uiSkipSpeech)}
              </button>
              <button
                onClick={() => {
                  ctl.current.cancel = true
                  ctl.current.abort?.()
                }}
              >
                {l(...ui55.common.uiCancel)}
              </button>
            </>
          )}
          <span data-testid="rk-message">{s.msg}</span>
        </div>
        <div className="rk-strip">
          {r.chapters.map((c) => (
            <button
              key={c.id}
              aria-pressed={c === chapter}
              onClick={() => {
                s.pick(c.id)
                go(9)
              }}
              style={{ flexGrow: c.frames }}
            >
              {c.rank ? '#' + c.rank : t(c.scenes[0].kind)}
              <small>{(c.start / rate).toFixed(1)} s</small>
            </button>
          ))}
        </div>
      </footer>
    </dialog>
  )
}
