import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { korean } from './labels'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { AudioLines, Search, Play, Pause, Star, Folder, PanelLeft, PanelRight, X, Music2 } from 'lucide-react'
import { all, kinds, nameOf, seconds, tempo, type Item } from '../../../shared/library/model'
import { useResults } from './search'
import { warnings } from '../../../shared/library/credits'
import { useProjectStore } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { Monitor } from '../components/preview/Monitor'
import { useLibrary } from '../features/media'
import { step } from '../history/actions'
import { beginMedia } from '../timeline/drag'
import { showSounds, usePanel } from './panel'
import { watch, call, patch, useSounds, select, star, stage, projectAudio, cancel, apply } from './state'
import { mark, listen, prepareAudition, usePlayer, stop } from './player'
import { Player, Wave, labelKind, duration } from './Fields'
import { Beats, Info, RightsEditor } from './Inspect'
import { Import, Filters, Sets } from './Manage'
import { Generator, Design } from './Design'
import './sounds.css'
const color = (a: Item) =>
  a.offline
    ? '#ef4444'
    : {
        Music: '#22c55e',
        Ambience: '#a855f7',
        'Sound Effects': '#f59e0b',
        Voice: '#4285ff',
        Foley: '#fab767',
        Other: '#7fa4d9'
      }[a.note.kind]
function List({ rows }: { rows: Item[] }) {
  const { current, selected, view, db, detail } = useSounds(),
    l = useLabel(),
    playing = usePlayer((s) => s.playing)
  const ref = useRef<HTMLDivElement>(null),
    [top, scroll] = useState(0),
    [h, height] = useState(400)
  const card = view === 'Card',
    cols = card ? 2 : 1,
    size = card ? 112 : view === 'Wave' ? 68 : view === 'Detail' ? 80 : 37
  const first = Math.max(0, Math.floor(top / size) - 2) * cols
  const ids = useMemo(() => new Set(selected), [selected])
  useEffect(() => {
    const e = ref.current!,
      ob = new ResizeObserver(([v]) => height(v.contentRect.height))
    ob.observe(e)
    return () => ob.disconnect()
  }, [])
  useEffect(() => {
    const index = rows.findIndex((a) => a.id === current),
      el = ref.current!,
      y = Math.floor(index / cols) * size
    if (index < 0) el.scrollTop = 0
    else if (y < el.scrollTop || y + size > el.scrollTop + h) el.scrollTop = Math.max(0, y - size)
  }, [current, rows, h, cols, size])
  return (
    <div className="sl-list" ref={ref} onScroll={(e) => scroll(e.currentTarget.scrollTop)} data-view={view}>
      <div style={{ height: Math.ceil(rows.length / cols) * size, position: 'relative' }}>
        {rows.slice(first, first + (Math.ceil(h / size) + 5) * cols).map((a, j) => {
          const i = j + first,
            on = a.id === current,
            n = a.note,
            warn = warnings(n.rights).length > 0
          return (
            <div
              key={a.id}
              className="sl-item"
              data-id={a.id}
              data-current={on}
              data-selected={ids.has(a.id)}
              style={{
                top: Math.floor(i / cols) * size,
                left: (i % cols) * 50 + '%',
                height: size - 3,
                width: 100 / cols + '%',
                borderLeftColor: color(a)
              }}
              draggable={!a.offline}
              onDragStart={(e) => {
                stop()
                select(a, false, false)
                beginMedia(e, [a.asset.id], 'audioOnly', false, {
                  asset: a.asset,
                  place: (track, frame) => void stage([a], 'Insert', { track, frame })
                })
              }}
              onClick={(e) => {
                select(a, e.ctrlKey)
                e.currentTarget.closest('section')?.focus()
              }}
              onDoubleClick={() => void stage([a], 'Insert')}
            >
              <div className="sl-title">
                <button
                  aria-label={l(...ui55.library.uiPlay) + nameOf(a)}
                  onClick={(e) => {
                    e.stopPropagation()
                    select(a, false, false)
                    void listen(a, db.prefs.policy)
                  }}
                >
                  {playing && on ? <Pause /> : <Play />}
                </button>
                <strong title={a.asset.absolutePath}>{nameOf(a)}</strong>
                <time>{duration(seconds(a))}</time>
                <button
                  aria-label={l(...ui55.common.uiFavorite)}
                  className={n.favorite ? 'gold' : ''}
                  onClick={(e) => {
                    e.stopPropagation()
                    star(a)
                  }}
                >
                  <Star fill={n.favorite ? 'currentColor' : 'none'} />
                </button>
              </div>
              {view !== 'Compact' && (
                <div className="sl-row" style={{ color: color(a) }}>
                  <span>{a.offline ? l(...ui55.common.uiOffline) : l(n.kind, labelKind(n.kind))}</span>
                  <Wave
                    data={
                      a.summary?.wave ??
                      a.thumbnail?.wave ??
                      (on && detail?.id === a.id ? detail.thumbnail?.wave : undefined)
                    }
                  />
                  {tempo(a) && <span>{tempo(a)} BPM</span>}
                  <small className={warn ? 'warn' : ''}>
                    {warn ? '⚠ ' : ''}
                    {l(n.rights.status, korean(n.rights.status))}
                  </small>
                </div>
              )}
              {(card || view === 'Detail') && (
                <small>
                  {l(a.provider, labelKind(a.provider))} · {[...n.genre, ...n.mood, ...n.tags].join(' · ')}{' '}
                  {n.rating ? '★ ' + n.rating : ''}
                </small>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
const tabs = ['Info', 'Beats', 'Plan', 'Make', 'Rights', 'Import', 'Filter', 'Sets']
export function Sounds() {
  const uiText55 = useLocaleText()

  const s = useSounds(),
    { db, category, filter, tab } = s,
    l = useLabel()
  const p = useProjectStore((s) => s.project),
    offline = useProjectStore((s) => s.offline)
  const project = useMemo(() => projectAudio(p, offline), [p, offline])
  const plan = usePanel((s) => s.plan)
  const [left, nav] = useState(true),
    [right, inspector] = useState(true)
  const root = useRef<HTMLElement>(null),
    search = useRef<HTMLInputElement>(null),
    panel = useRef<HTMLElement>(null)
  const results = useResults(db, filter, category, project)
  const rows = results ?? []
  const a = (category === 'Project' ? project : db.items).find((v) => v.id === s.current)
  useEffect(() => {
    useLibrary.setState({ source: false })
    root.current?.focus()
    const off = watch()
    const closeAudio = prepareAudition()
    return () => {
      off()
      closeAudio()
    }
  }, [])
  useEffect(() => {
    if (plan) inspector(true)
    if (panel.current) panel.current.scrollTop = 0
  }, [tab, plan, s.current])
  function open(t: string) {
    patch({ tab: t })
    inspector(true)
  }
  function change(v: string) {
    stop()
    patch({
      category: v,
      filter: all,
      current: '',
      selected: [],
      detail: undefined,
      analysis: undefined,
      message: ''
    })
  }
  function next(d: number) {
    const i = rows.findIndex((v) => v.id === a?.id),
      v = rows[Math.max(0, Math.min(rows.length - 1, i + d))]
    if (v) select(v)
  }
  function keys(e: KeyboardEvent) {
    if (e.nativeEvent.isComposing || e.keyCode === 229 || e.altKey) return
    const text =
      e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable=true]')
    if (text && e.code !== 'Escape') {
      e.stopPropagation()
      return
    }
    if (e.ctrlKey) {
      if (e.code === 'KeyF') search.current?.focus()
      else if (e.code === 'KeyA') patch({ selected: rows.map((v) => v.id) })
      else if (e.code === 'KeyZ' || e.code === 'KeyY') step(e.shiftKey || e.code === 'KeyY' ? 1 : -1)
      else return
    } else if (e.code === 'Escape') {
      if (plan) cancel()
      else if (usePlayer.getState().playing) stop()
      else if (filter.query) patch({ filter: { ...filter, query: '' } })
      else showSounds(false)
    } else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') next(e.code === 'ArrowDown' ? 1 : -1)
    else if (e.code === 'Enter' && plan) void apply()
    else if (a && e.code === 'Enter') void stage([a], 'Insert')
    else if (a && e.code === 'Space') void listen(a, db.prefs.policy)
    else if (a && e.code === 'KeyF') star(a)
    else if (a && ['KeyI', 'KeyO'].includes(e.code)) mark(e.code === 'KeyI' ? 'from' : 'to')
    else return
    e.preventDefault()
    e.stopPropagation()
  }
  const names: Record<string, string> = {
    all: l(...ui55.library.uiAllAudio),
    Generated: l(...ui55.library.uiGenerated),
    Imported: l(...ui55.library.uiImported),
    Favorites: l(...ui55.common.uiFavorites),
    Recent: l(...ui55.library.uiRecent),
    Project: l(...ui55.library.uiProjectAudio),
    Duplicates: l(...ui55.library.uiDuplicates)
  }
  const button = (v: string, label: string, count?: number) => (
    <button key={v} className="sl-entry" aria-pressed={v === category} onClick={() => change(v)}>
      {v === 'Favorites' ? <Star className="gold" /> : v === 'Music' ? <Music2 /> : <Folder />}
      <span>{label}</span>
      <time>{count}</time>
    </button>
  )
  return (
    <section className="sl" ref={root} tabIndex={-1} onKeyDown={keys} data-testid="sounds">
      <header>
        <button aria-label={uiText55('aLeft')} onClick={() => nav(!left)}>
          <PanelLeft />
        </button>
        <AudioLines className="sl-logo" />
        <strong>{l(...ui55.library.uiAudioLibrary)}</strong>
        <label className="sl-search">
          <Search />
          <input
            ref={search}
            data-testid="sl-search"
            placeholder={l(...ui55.library.uiSearchTitlesTagsScenes)}
            value={filter.query}
            onChange={(e) => patch({ filter: { ...filter, query: e.target.value } })}
          />
          {filter.query && (
            <button
              aria-label={uiText55('aRemove')}
              onClick={() => patch({ filter: { ...filter, query: '' } })}
            >
              ×
            </button>
          )}
        </label>
        <span>
          {l(...ui55.library.uiResults)} {rows.length} / {l(...ui55.library.uiLibrary)} {db.items.length}
        </span>
        <select
          aria-label={uiText55('locView')}
          value={s.view}
          onChange={(e) => patch({ view: e.target.value })}
        >
          {['Compact', 'Detail', 'Wave', 'Card'].map((x, i) => (
            <option key={x} value={x}>
              {l(x, ['간단히', '자세히', '파형', '카드'][i])}
            </option>
          ))}
        </select>
        {tabs.slice(5).map((v, i) => (
          <button key={v} aria-pressed={tab === v && right} data-testid={'sl-' + v} onClick={() => open(v)}>
            {l(['Import', 'Filters', 'Collections'][i], ['가져오기', '필터', '모음'][i])}
          </button>
        ))}
        <button aria-label={uiText55('aRight')} onClick={() => inspector(!right)}>
          <PanelRight />
        </button>
        <button aria-label={l(...ui55.library.uiCloseLibrary)} onClick={() => showSounds(false)}>
          <X />
        </button>
      </header>
      <div className="sl-body">
        {left && (
          <nav>
            <h4>{l(...ui55.library.uiMyLibrary)}</h4>
            {['all', ...kinds, 'Generated', 'Imported', 'Favorites', 'Recent', 'Project', 'Duplicates'].map(
              (v) =>
                button(
                  v,
                  names[v] ?? l(v, labelKind(v)),
                  v === 'Project' ? project.length : v === 'all' ? db.items.length : undefined
                )
            )}
            {db.folders.length > 0 && <h4>{l(...ui55.library.uiFolders)}</h4>}
            {db.folders.map((v) => button(v.id, v.path.split(/[\\/]/).at(-1) ?? v.path))}
            {db.collections.length > 0 && <h4>{l(...ui55.library.uiCollections)}</h4>}
            {db.collections.map((v) =>
              button(v.id, (v.filter ? '◎ ' : '') + v.name, v.filter ? undefined : v.ids.length)
            )}
          </nav>
        )}
        <main>
          {!results ? (
            <div className="sl-blank">{l(...ui55.library.uiIndexing)}</div>
          ) : rows.length ? (
            <List rows={rows} />
          ) : (
            <div className="sl-blank">
              <AudioLines />
              <strong>{l(...ui55.library.uiNoMatchingSounds)}</strong>
              <p>{l(...ui55.library.uiImportLocalFilesOrGenerateYour)}</p>
              <div className="sl-buttons">
                <button onClick={() => open('Import')}>{l(...ui55.library.uiAddFiles)}</button>
                <button className="primary" onClick={() => open('Make')}>
                  {l(...ui55.library.uiGenerator)}
                </button>
              </div>
            </div>
          )}
          <div className="sl-status">
            {plan && (
              <button className="primary" onClick={() => open('Plan')}>
                {l(...ui55.library.uiReview)} · {plan.clips.length}
              </button>
            )}
            <span>
              {s.busy
                ? l(s.progress?.label ?? '…', korean(s.progress?.label ?? '…')) +
                  ' ' +
                  (s.progress ? Math.round(s.progress.done) + ' / ' + s.progress.total : '')
                : s.message || l(...ui55.common.uiSelected) + ' ' + s.selected.length}
            </span>
            {s.busy ? (
              <button onClick={() => void call({ op: 'cancel' })}>{l(...ui55.common.uiCancel)}</button>
            ) : (
              <button
                disabled={!s.selected.length}
                onClick={() => void call({ op: 'analyze', ids: s.selected })}
              >
                {l(...ui55.common.uiAnalyze)}
              </button>
            )}
          </div>
        </main>
        {right && (
          <aside>
            <div className="sl-buttons sl-tabs">
              {tabs.slice(0, 5).map((v, i) => (
                <button key={v} data-testid={'sl-' + v} aria-pressed={tab === v} onClick={() => open(v)}>
                  {l(
                    ['Info', 'Beats', 'Place', 'Generate', 'License'][i],
                    ['정보', '박자', '배치', '생성', '권한'][i]
                  )}
                </button>
              ))}
            </div>
            <article ref={panel}>
              {tab === 'Plan' ? (
                <Design a={a} rows={rows} />
              ) : tab === 'Import' ? (
                <Import />
              ) : tab === 'Filter' ? (
                <Filters />
              ) : tab === 'Sets' ? (
                <Sets a={a} />
              ) : tab === 'Make' ? (
                <Generator a={a} />
              ) : tab === 'Rights' ? (
                <RightsEditor key={a?.id} a={a} />
              ) : !a ? (
                <p>{l(...ui55.library.uiSelectASoundToInspectIt)}</p>
              ) : tab === 'Beats' ? (
                <Beats a={a} key={a.id} />
              ) : (
                <Info a={a} key={a.id + '-' + a.updated} />
              )}
            </article>
          </aside>
        )}
      </div>
      <Player a={a} step={next} />
      <div className="sl-monitor" data-show={!!plan && right && tab === 'Plan'}>
        <Monitor />
      </div>
    </section>
  )
}
