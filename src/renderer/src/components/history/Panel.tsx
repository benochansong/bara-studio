import { format as format55 } from '../../i18n/runtime'
import { useState, useRef, useLayoutEffect } from 'react'
import {
  Bookmark,
  History,
  SlidersHorizontal,
  ChevronRight,
  ChevronsRight,
  Save,
  Undo2,
  Trash2,
  Scissors,
  Move,
  Plus,
  Layers,
  Sliders,
  Music,
  Pencil,
  RotateCcw,
  Ellipsis,
  FileInput,
  Crosshair,
  Film,
  Flag,
  Sparkles,
  LayoutList,
  Copy,
  Target
} from 'lucide-react'
import { useHistoryUI, historyDialog, jump, toggleHistory } from '../../history/actions'
import { label, counted } from '../../history/labels'
import type { Entry } from '../../history/model'
import { useT } from '../../i18n'
import { usePreferencesStore } from '../../stores/preferences'
import { Button } from '../common/UI'
import { fileSize } from '../../../../shared/media'
import { HistoryTools, useAvailability } from './Tools'
import s from './History.module.css'
const row = 34
export const clock = (ms: number) => format55().dateTime(ms, 'time')
function icon(e?: Entry) {
  if (!e) return Target
  switch (e.label) {
    case 'historyVolume':
    case 'historyPan':
    case 'mute':
    case 'solo':
      return Music
    case 'historySplit':
      return Scissors
    case 'historyRemove':
    case 'rippleDelete':
      return Trash2
    case 'historyMove':
      return Move
    case 'historyCopy':
      return Copy
    case 'historyAdd':
      return Plus
    case 'historyHold':
      return Film
  }
  switch (e.type) {
    case 'ai':
      return Sparkles
    case 'batch':
      return Layers
    case 'marker':
    case 'removeMarker':
      return Flag
    case 'import':
      return FileInput
    case 'snapshot':
      return Bookmark
    case 'sequence':
    case 'create':
    case 'duplicate':
    case 'removeSequence':
      return Film
    case 'edit':
      return Crosshair
    case 'track':
    case 'addTracks':
      return LayoutList
    case 'transform':
      return Sliders
    default:
      return Pencil
  }
}
function HistoryList() {
  const t = useT(),
    { history: h, busy } = useAvailability(),
    times = usePreferencesStore((x) => x.history.timestamps)
  const ref = useRef<HTMLDivElement>(null),
    [top, scroll] = useState(0),
    [height, resize] = useState(300)
  const [choice, select] = useState<number | null>(null)
  const last = h.entries.length,
    first = Math.max(0, Math.floor(top / row) - 2)
  function show(index: number) {
    const el = ref.current
    if (!el) return
    if (el.scrollTop > index * row) el.scrollTop = index * row
    else if (el.scrollTop + el.clientHeight < (index + 1) * row)
      el.scrollTop = (index + 1) * row - el.clientHeight
    scroll(el.scrollTop)
  }
  useLayoutEffect(() => {
    const el = ref.current!,
      observer = new ResizeObserver(() => resize(el.clientHeight))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    select(null)
    show(h.cursor)
  }, [h.cursor, h.currentId, h.sessionId, height])
  const state = (i: number) => (i ? h.entries[i - 1]?.afterId : h.baseId)
  return (
    <div
      ref={ref}
      className={s.list}
      role="listbox"
      tabIndex={0}
      data-testid="history-list"
      aria-label={t('history')}
      aria-activedescendant={'history-row-' + (choice ?? h.cursor)}
      onScroll={(e) => scroll(e.currentTarget.scrollTop)}
      onBlur={() => select(null)}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing || e.ctrlKey || e.altKey) return
        const i = choice ?? h.cursor
        const next = (
          { Home: 0, End: last, ArrowUp: Math.max(0, i - 1), ArrowDown: Math.min(last, i + 1) } as Record<
            string,
            number
          >
        )[e.key]
        if (next !== undefined) {
          select(next)
          show(next)
        } else if (e.key === 'Enter') {
          if (!e.repeat) void jump(i)
        } else if (e.key === 'Escape') {
          select(null)
          e.currentTarget.blur()
        } else return
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <div style={{ height: (last + 1) * row, position: 'relative' }}>
        {Array.from(
          { length: Math.max(0, Math.min(last + 1 - first, Math.ceil(height / row) + 5)) },
          (_, k) => {
            const i = first + k,
              e = h.entries[i - 1],
              Icon = icon(e),
              saved = state(i) === h.savedId,
              now = i === h.cursor
            const title = e ? label(e, t) : t(h.baseId === h.initialId ? 'historyInitial' : 'historyBase')
            const group = e && ((e.operations ?? 0) > 1 || e.clips.length > 1 || e.assets.length > 1)
            const info = e
              ? [
                  e.name,
                  e.sequenceName,
                  e.clips.length ? counted('historyCount', t, e.clips.length) : '',
                  e.operations ? t('historyStepsSummary').replace('{n}', String(e.operations)) : ''
                ]
                  .filter(Boolean)
                  .join(' · ')
              : ''
            return (
              <button
                tabIndex={-1}
                role="option"
                aria-current={now ? 'step' : undefined}
                aria-selected={(choice ?? h.cursor) === i}
                id={'history-row-' + i}
                key={e?.id ?? h.baseId}
                data-index={i}
                data-saved={saved}
                disabled={busy}
                className={[
                  s.row,
                  now ? s.now : i > h.cursor ? s.redo : '',
                  choice === i ? s.choice : ''
                ].join(' ')}
                style={{ top: i * row }}
                data-tip={[
                  title,
                  info,
                  e && clock(e.time),
                  saved && t('historySaved'),
                  now && t('historyNow')
                ]
                  .filter(Boolean)
                  .join('  ·  ')}
                onMouseDown={(ev) => ev.preventDefault()}
                onClick={() => {
                  ref.current?.focus({ preventScroll: true })
                  select(null)
                  void jump(i)
                }}
              >
                <small>{i}</small>
                <Icon size={14} />
                <span>
                  <b>{title}</b>
                  {info && <small>{info}</small>}
                </span>
                {times && e && <time>{clock(e.time)}</time>}
                {group && <Layers size={11} aria-label={t('historyBatch')} />}
                {saved && <Save size={13} className={s.saved} aria-label={t('historySaved')} />}
                {now ? (
                  <ChevronRight size={15} aria-label={t('historyNow')} />
                ) : i > h.cursor ? (
                  <ChevronsRight size={12} />
                ) : null}
              </button>
            )
          }
        )}
      </div>
    </div>
  )
}
export function HistoryPanel() {
  const t = useT(),
    { history: h, busy } = useAvailability(),
    prefs = usePreferencesStore((x) => x.history)
  const [snapshots, tab] = useState(false)
  const offline = useHistoryUI((x) => x.offline)
  const outside =
    h.savedId !== null && h.savedId !== h.baseId && !h.entries.some((e) => e.afterId === h.savedId)
  return (
    <section className={s.panel} data-testid="history-panel" aria-label={t('historyPanel')} aria-busy={busy}>
      <div className={s.tabs}>
        <Button label="history" active={!snapshots} onClick={() => tab(false)}>
          <History />
          {t('history')}
        </Button>
        <Button label="historySnapshots" active={snapshots} onClick={() => tab(true)}>
          <Bookmark />
          {t('historySnapshots')} {h.snapshots.length}
        </Button>
        <span className="spacer" />
        <Button label="right" onClick={toggleHistory}>
          <SlidersHorizontal />
        </Button>
      </div>
      <HistoryTools />
      {offline && (
        <button className={s.warn} onClick={() => useHistoryUI.setState({ offline: false })}>
          {t('historyMissing')}
        </button>
      )}
      {snapshots ? (
        <div className={s.snapshots}>
          <p>{t('historyLost')}</p>
          {!h.snapshots.length && <p>{t('historyNoSnapshots')}</p>}
          {h.snapshots.map((item) => (
            <div key={item.id} className={s.card}>
              <button onClick={() => historyDialog('historyInfo', item)}>
                <b>{item.name}</b>
                <small>
                  {clock(item.time)} · {fileSize(item.bytes)}
                </small>
                <small>
                  {counted('historySequences', t, item.project.sequences.length)} ·{' '}
                  {counted('historyCount', t, item.clips)}
                </small>
              </button>
              <Button
                label="historyRestore"
                disabled={busy}
                onClick={() => historyDialog('historyRestore', item)}
              >
                <RotateCcw />
              </Button>
              <Button label="more" onClick={() => historyDialog('historyInfo', item)}>
                <Ellipsis />
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <HistoryList />
      )}
      <div className={s.stats}>
        <div>
          <span>
            {t('historyTotal')} {h.entries.length}/{prefs.steps}
          </span>
          <span>
            <Undo2 size={12} /> {h.cursor} · {t('redo')} {h.entries.length - h.cursor}
          </span>
        </div>
        <div data-tip={t('historyBytes')}>
          <span>
            {fileSize(h.bytes)} / {prefs.memory} MB
          </span>
          <span
            className={outside ? s.warn : h.savedId === h.currentId ? s.saved : ''}
            data-tip={outside ? t('historyUnreachable') : undefined}
          >
            {h.savedId === h.currentId ? t('saved') : t('unsaved')}
          </span>
        </div>
        <progress value={h.bytes} max={prefs.memory * 1024 * 1024} />
      </div>
    </section>
  )
}
