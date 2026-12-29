import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState, useEffect, useMemo } from 'react'
import { Film, Pause, Play, ChevronLeft, ChevronRight } from 'lucide-react'
import { active } from '../../../shared/project'
import { locked, defaults, type Board } from '../../../shared/storyboard/model'
import { review } from '../../../shared/storyboard/requirements'
import { validate } from '../../../shared/storyboard/validate'
import { views, type edits } from '../../../shared/storyboard/catalog'
import { at } from '../../../shared/storyboard/generate'
import { time, toMS, seconds } from '../../../shared/subtitles/timing'
import { useProjectStore } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { Sidebar } from './Sidebar'
import { Inspector } from './Inspector'
import { Preview } from './Preview'
import { Cards } from './Cards'
import { Pick, useWord } from './labels'
import { ui, set, safe, operation, produce, cancel, apply, choose, shown } from './state'
import { init as openImageShot } from '../imageGen/state'
import { start as findMedia } from '../stock/state'
import { openAI } from '../ai/state'
import { set as selectVisual } from '../visualPrompt/state'
import './story.css'
function jump(n: number) {
  const b = shown()
  if (!b) return
  const { frame, show, ids } = ui.getState()
  const i = b.scenes.findIndex((s) => s.id === (show ? at(b, frame)?.id : ids[0]))
  choose(b.scenes[Math.max(0, Math.min(b.scenes.length - 1, Math.max(i, 0) + n))].id)
}
const play = () => set((v) => ({ show: true, playing: !v.playing }))
function key(e: KeyboardEvent) {
  if (
    e.defaultPrevented ||
    e.metaKey ||
    e.isComposing ||
    e.keyCode === 229 ||
    (e.target instanceof Element && e.target.closest('input,select,textarea,[contenteditable=true]'))
  )
    return
  const k = e.code,
    u = ui.getState()
  let fn: (() => unknown) | undefined
  if (k === 'Escape') fn = cancel
  else if (e.altKey && ['ArrowLeft', 'ArrowRight'].includes(k)) fn = () => jump(k === 'ArrowLeft' ? -1 : 1)
  else if (k === 'Space' && shown()) fn = play
  else if (!u.busy && !u.proposal) {
    if (e.ctrlKey && e.shiftKey && k === 'KeyB') fn = () => produce()
    else if (shown()) {
      const op: (typeof edits)[number] | undefined =
        k === 'Delete'
          ? 'Delete'
          : e.ctrlKey && k === 'KeyD'
            ? e.shiftKey
              ? 'Split'
              : 'Duplicate'
            : e.ctrlKey && k === 'KeyM'
              ? 'Merge'
              : undefined
      if (op) fn = () => operation(op)
      if (e.ctrlKey && k === 'Enter') fn = () => produce(true)
      if (e.ctrlKey && k === 'KeyL')
        fn = () => document.querySelector<HTMLButtonElement>('.sb-panel[data-testid] button')?.click()
    }
  }
  if (fn) {
    e.preventDefault()
    e.stopImmediatePropagation()
    if (!e.repeat) safe(fn)
  }
}
function Wave({ b, id }: { b: Board; id: string }) {
  const line = b.lines.find((l) => l.id === id),
    [path, draw] = useState('')
  useEffect(() => {
    draw('')
    if (!line?.asset) return
    let used = true
    void window
      .studio!.subtitleFile({
        op: 'wave',
        asset: line.asset,
        channel: 'both',
        start: 0,
        duration: Math.min(7200, line.end - line.start)
      })
      .then((w) => {
        if (used && typeof w !== 'string' && 'peaks' in w)
          draw(
            Array.from({ length: 400 }, (_, i) => {
              const h = w.peaks[Math.floor((i * w.peaks.length) / 400)] * 10
              return 'M' + i + ' ' + (10 - h) + 'v' + h * 2
            }).join(' ')
          )
      })
      .catch(() => {})
    return () => {
      used = false
    }
  }, [line])
  return path ? (
    <svg viewBox="0 0 400 20" height={20} width="100%">
      <path d={path} stroke="#42B883" />
    </svg>
  ) : null
}
export function Storyboard() {
  const uiText55 = useLocaleText()

  const p = useProjectStore((s) => s.project),
    offline = useProjectStore((s) => s.offline),
    u = ui(),
    l = useLabel(),
    w = useWord(),
    { ids, busy, proposal, frame, view, chapter, filter, playing, show, error, section } = u
  const [width, size] = useState(0),
    b = proposal?.board ?? p.ai?.storyboard
  const report = useMemo(() => b && review(p, b, offline), [b, p, offline]),
    issues = useMemo(() => (b ? validate(p, b, report).issues : []), [p, b, report])
  const rows = useMemo(
    () =>
      b?.scenes.filter(
        (s) =>
          (!chapter || s.chapter === chapter) &&
          (filter === 'All' ||
            (filter === 'Missing'
              ? report?.byScene.get(s.id)?.some((v) => !v.ready)
              : filter === 'Locked'
                ? locked(b, s)
                : filter === 'Required'
                  ? s.footage === 'Required'
                  : filter === 'Favorites'
                    ? s.star
                    : s.shots.some((h) => h.visual === filter)))
      ) ?? [],
    [b, chapter, filter, report]
  )
  const s =
      (b && (show ? at(b, frame) : b.scenes.find((s) => ids.includes(s.id)))) || rows[0] || b?.scenes[0],
    stats = report?.statistics,
    tl = proposal?.timeline
  useEffect(() => {
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('keydown', key, true)
      set({ playing: false })
    }
  }, [])
  return (
    <section className="sb" data-testid="storyboard">
      <header className="sb-flex">
        <button
          disabled={!!busy}
          onClick={() => {
            cancel()
            set({
              k: { ...defaults('YouTube', 0, l('en', 'ko') as 'ko' | 'en'), input: 'Direct' },
              raw: '',
              section: 'settings',
              ids: [],
              chapter: '',
              filter: 'All'
            })
          }}
        >
          {l(...ui55.storyboard.uiNew)}
        </button>
        <button disabled={!!busy || !!proposal} onClick={() => safe(() => produce(false, true))}>
          {l(...ui55.common.uiAnalyze)}
        </button>
        <button
          className="primary"
          data-testid="sb-generate"
          disabled={!!busy || !!proposal}
          onClick={() => safe(() => produce())}
        >
          {l(...ui55.storyboard.uiGenerateScenes)}
        </button>
        {['settings', 'style', 'check', 'send', 'export'].map((k, i) => (
          <button
            key={k}
            data-testid={'sb-' + k}
            aria-pressed={section === k}
            disabled={!b && i !== 0}
            onClick={() => set({ section: k })}
          >
            {l(
              ['Settings', 'Visual planning', 'Validate', 'Send to timeline', 'Export'][i],
              ['설정', '화면 계획', '검사', '타임라인 전송', '내보내기'][i]
            )}
            {i === 2 ? ' ' + issues.length : ''}
          </button>
        ))}
        {b && (
          <>
            <button
              disabled={!!proposal || !!busy}
              onClick={() => {
                selectVisual({
                  shot: s?.shots[0]?.id ?? '',
                  ids: b.scenes.filter((v) => ids.includes(v.id)).flatMap((v) => v.shots.map((h) => h.id)),
                  chapter: '',
                  filter: ''
                })
                openAI('visualPrompts')
              }}
            >
              {l(...ui55.common.uiVisualPrompts)}
            </button>
            <button
              disabled={!!proposal || !!busy}
              onClick={() => {
                openImageShot(s?.shots[0]?.id)
                openAI('imageGen')
              }}
            >
              {l(...ui55.common.uiGenerateImage)}
            </button>
            <button disabled={!!proposal || !!busy} onClick={() => findMedia(s?.shots[0]?.id)}>
              {l(...ui55.storyboard.uiFindMedia)}
            </button>
            <Pick
              items={views}
              value={view}
              set={(view) => set({ view, show: view === 'Presentation', playing: false })}
            />
            <input
              type="range"
              min="0"
              max="460"
              step="10"
              value={width}
              aria-label={l(...ui55.storyboard.uiCardSize)}
              onChange={(e) => size(+e.target.value ? Math.max(165, +e.target.value) : 0)}
            />
          </>
        )}
        {(busy || proposal) && (
          <button onClick={cancel}>
            {l(...ui55.common.uiCancel)} {busy}
          </button>
        )}
      </header>
      {(error || u.info || proposal) && (
        <div className="sb-flex sb-alert">
          {error ? (
            <strong role="alert" onClick={() => set({ error: '' })}>
              {w(error)} ×
            </strong>
          ) : u.info ? (
            u.info.split(' · ').map(w).join(' · ')
          ) : null}
          {proposal && (
            <>
              <b>{tl ? l(...ui55.storyboard.uiTimelinePreview) : l(...ui55.storyboard.uiDraftNotApplied)}</b>
              {tl
                ? tl.plan.ops.length +
                  ' ' +
                  l(...ui55.storyboard.uiEvents) +
                  ' · ' +
                  tl.plan.missing +
                  ' f ' +
                  l(...ui55.storyboard.uiUnfilled) +
                  ' · ' +
                  tl.removed +
                  ' ' +
                  l(...ui55.storyboard.uiReplaced)
                : (proposal.delta >= 0 ? '+' : '') +
                  proposal.delta +
                  ' f · ' +
                  proposal.conflicts.length +
                  ' ' +
                  l(...ui55.storyboard.uiProtected)}
              {proposal.board.warnings.map(w).join(' · ')}
              <button data-testid="sb-apply" className="primary" onClick={() => safe(apply)}>
                {tl ? l(...ui55.common.uiApplyToTimeline) : l(...ui55.storyboard.uiApplyStoryboard)}
              </button>
            </>
          )}
        </div>
      )}
      <div className="sb-body">
        <Sidebar p={p} b={b} r={report} issues={issues} />
        {b && report && s ? (
          <>
            <main>
              {show ? (
                <Preview b={b} p={p} r={report} />
              ) : (
                <Cards p={p} b={b} r={report} rows={rows} width={width} />
              )}
            </main>
            <Inspector p={p} b={b} s={s} r={report} />
          </>
        ) : (
          <div className="sb-empty">
            <Film size={35} />
            <h2>{l(...ui55.storyboard.uiPlanTheFirstShot)}</h2>
            <p>{l(...ui55.storyboard.uiSelectAScriptOrPasteText)}</p>
            <small>{l(...ui55.storyboard.uiRulesWorkOfflineLocalAIIs)}</small>
          </div>
        )}
      </div>
      {b && stats && (
        <footer>
          <div className="sb-flex">
            <button aria-label={uiText55('aPrevious')} onClick={() => jump(-1)}>
              <ChevronLeft size={14} />
            </button>
            <button data-testid="sb-play" onClick={play}>
              {playing ? <Pause size={14} /> : <Play size={14} />}
            </button>
            <button aria-label={uiText55('aNext')} onClick={() => jump(1)}>
              <ChevronRight size={14} />
            </button>
            <button onClick={() => set({ show: !show, playing: false })}>
              {show ? l(...ui55.common.uiCards) : l(...ui55.common.uiPreview)}
            </button>
            <b data-testid="sb-time">
              {time(toMS(frame, b.rate), '.')} / {time(toMS(b.total, b.rate), '.')}
            </b>
            <span data-testid="sb-total">
              {stats.scenes} {l(...ui55.common.uiScenes2)} · {stats.shots} {l(...ui55.common.uiShots)} ·{' '}
              {b.total} f
            </span>
            <small>
              {l(...ui55.storyboard.uiReadyScenes)} {stats.scenePercent.toFixed(1)}% ·{' '}
              {l(...ui55.storyboard.uiTime)} {stats.timePercent.toFixed(1)}% ·{' '}
              {seconds(stats.uncovered, b.rate).toFixed(1)}s {l(...ui55.storyboard.uiMissing)}
            </small>
          </div>
          <div className="sb-strip">
            {b.scenes.map((v, i) => (
              <button
                key={v.id}
                title={v.title}
                style={{ flexGrow: v.end - v.start }}
                className={s === v ? 'on' : b.chapters.findIndex((c) => c.id === v.chapter) % 2 ? 'alt' : ''}
                onClick={() => choose(b.scenes[i].id)}
              />
            ))}
            {active(p).captions?.tracks[0]?.cues.map((v) => (
              <i key={v.id} style={{ left: (100 * v.startFrame) / b.total + '%' }} />
            ))}
          </div>
          <input
            className="sb-seek"
            type="range"
            min={0}
            max={b.total - 1}
            value={frame}
            onChange={(e) => set({ frame: +e.target.value, playing: false, show: true })}
          />
          {!playing && show && s?.parts.length > 0 && <Wave b={b} id={s.parts[0][0]} />}
        </footer>
      )}
    </section>
  )
}
