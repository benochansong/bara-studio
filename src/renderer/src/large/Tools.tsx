import { useT as useLocaleText } from '../i18n'
import { format as format55 } from '../i18n/runtime'
import { ui55 } from '../i18n/labels'
import { exchange, chapterBounds } from './chapters'
import { useMemo, useState, useDeferredValue } from 'react'
import { active, contentLength, sequenceSettings, type Project, type Sequence } from '../../../shared/project'
import { catalog, batch, changeChapter, changeTrackGroup, type Hit } from './catalog'
import { directory, rowsFor } from '../timeline/viewport'
import { api } from '../features/projects'
import { ko, useEngine } from '../components/engine/state'
import { frameCache } from '../preview/render'
import { program } from '../preview/transport'
import { timecode } from '../features/time'
import { cameras, switchAngle } from './angles'
import { selectAssets, useLibrary } from '../features/media'
import { useProxy } from '../proxy/state'
import { select, switchSequence, patchTrack } from '../timeline/actions'
import { usePreferencesStore } from '../stores/preferences'
import { compound, instanceEdit, nest } from './sequences'
import {
  publish,
  useProjectStore,
  useSelectionStore,
  useTimelineStore as timeline,
  seek,
  openDialog
} from '../stores/editor'
const l = (a: string, b: string) => (ko() ? b : a)
export function LargeSettings() {
  const p = usePreferencesStore()
  return (
    <div className="tools53">
      <label>
        <input
          type="checkbox"
          checked={p.overview53}
          onChange={(e) => usePreferencesStore.setState({ overview53: e.target.checked })}
        />
        {l(...ui55.large.uiTimelineNavigator)}
      </label>
      {(['margin53', 'vertical53'] as const).map((k, i) => (
        <label key={k}>
          {i ? l(...ui55.large.uiVerticalOverscan25Tracks) : l(...ui55.large.uiHorizontalOverscan)} {p[k]} px
          <input
            type="range"
            min={24}
            max={640}
            value={p[k]}
            onChange={(e) => usePreferencesStore.setState({ [k]: +e.target.value })}
          />
        </label>
      ))}
      <button onClick={() => openDialog('projectPerformance')}>
        {l(...ui55.large.uiProjectPerformance)}
      </button>
    </div>
  )
}
type Filter = NonNullable<Project['bins']>[number]['filter']
const types = {
  clip: ['Clip', '클립'],
  sequence: ['Sequence', '시퀀스'],
  track: ['Track', '트랙'],
  chapter: ['Chapter', '챕터'],
  subtitle: ['Caption', '자막'],
  media: ['Media', '미디어'],
  marker: ['Marker', '마커'],
  script: ['Script', '대본']
}
function kind(k: keyof typeof types) {
  return types[k][ko() ? 1 : 0]
}
function jump(h: Hit) {
  if (h.asset) {
    selectAssets([h.asset])
    openDialog(null)
    return
  }
  if (h.seq !== useProjectStore.getState().project.activeSequenceId) switchSequence(h.seq)
  openDialog(null)
  const s = active(useProjectStore.getState().project)
  if (h.clip) select([h.clip])
  else if (h.track) useSelectionStore.setState({ trackIds: [h.track] })
  const t = timeline.getState()
  const row = rowsFor(s.tracks, t.heights, t.collapsed).find((r) => r.track.id === h.track)
  requestAnimationFrame(() => {
    seek(h.frame)
    const el = document.querySelector<HTMLElement>('[data-testid=timeline-scroll]')
    if (!el) return
    if (h.type === 'chapter') {
      el.scrollLeft = h.frame * Number(el.dataset.px)
      return
    }
    if (row) el.scrollTop = Math.max(0, row.top - 36)
    el.scrollLeft = Math.max(0, h.frame * Number(el.dataset.px) - el.clientWidth * 0.35)
  })
}
export function ProjectTools() {
  const uiText55 = useLocaleText()

  const { project: p, offline, history } = useProjectStore()
  const s = active(p),
    seq = s.id,
    end = contentLength(s),
    rate = sequenceSettings(p).frameRate
  const [tab, page] = useState(0),
    [query, setQuery] = useState(''),
    [type, setType] = useState<Hit['type'] | ''>(''),
    [filter, choose] = useState<Filter>('all')
  const [text, setText] = useState(''),
    [status, show] = useState(''),
    [busy, setBusy] = useState(false),
    [offset, setOffset] = useState(0)
  const media = useLibrary((st) => st.selected)
  const [angle, chooseAngle] = useState('')
  const [scale, resize] = useState(110)
  const q = useDeferredValue(query),
    index = useMemo(() => catalog(p), [p]),
    hits = useMemo(() => index.search(q, type), [q, index, type])
  const frame = program.get().frame
  const { clipIds, trackIds } = useSelectionStore()
  const links = useProxy((st) => st.links)
  const proxy = (id: string) => links.get(id)?.some((x) => x.status === 'ready')
  const missing = new Set(offline)
  const items = directory(s).items
  const { jobs } = useEngine.getState().state
  function apply(fn: () => Project) {
    try {
      const next = fn()
      if (
        publish(
          { ...next, updatedAt: new Date().toISOString() },
          { type: 'batch', label: 'projectPerformance' }
        )
      ) {
        show(l(...ui55.large.uiAppliedUndoAvailable))
        if (next !== p && clipIds.some((id) => !directory(active(next)).positions.has(id))) select([])
      }
    } catch {
      show(l(...ui55.large.uiCheckSelectionLockedOrLinkedClips))
    }
  }
  const edit = (f: (v: Sequence) => Sequence) =>
    apply(() => ({ ...p, sequences: p.sequences.map((a) => (a === s ? f(a) : a)) }))
  function go(track: string, frame = 0) {
    jump({ seq, type: 'track', name: '', track, frame })
  }
  const stats = [
    [l(...ui55.common.uiClips), items.length],
    [l(...ui55.common.uiTracks), s.tracks.length],
    [l(...ui55.common.uiCaptions), s.captions?.tracks.reduce((n, t) => n + t.cues.length, 0) ?? 0],
    [
      l(...ui55.common.uiKeyframes),
      items.reduce(
        (n, c) =>
          n + c.keyframes.length + (c.animation?.channels.reduce((m, ch) => m + ch.keys.length, 0) ?? 0),
        0
      )
    ],
    [l(...ui55.large.uiMountedClips), document.querySelectorAll('#timeline [data-clip]').length],
    [l(...ui55.common.uiMedia), p.mediaAssets.length],
    [l(...ui55.common.uiMissing), offline.length],
    [l(...ui55.large.uiWithProxy), p.mediaAssets.filter((a) => proxy(a.id)).length],
    [l(...ui55.large.uiSequences), p.sequences.length],
    [l(...ui55.large.uiNested), s.instances?.length ?? 0]
  ]
  const filtered = p.mediaAssets.filter((a) => {
    if (![a.name, a.absolutePath, ...a.tags].join(' ').toLowerCase().includes(q.toLowerCase())) return false
    if (filter === 'unused') return !index.used.has(a.id) && !index.camera.has(a.id)
    if (filter === 'missing') return missing.has(a.id)
    if (filter === 'proxy') return proxy(a.id)
    if (filter === 'high') return Math.max(a.metadata.width ?? 0, a.metadata.height ?? 0) >= 3840
    if (filter === 'long') return (a.metadata.duration ?? 0) >= 60
    return filter === 'all' || a.type === filter
  })
  const title = (
    <input
      type="text"
      placeholder={l(...ui55.common.uiName)}
      aria-label={l(...ui55.common.uiName)}
      value={text}
      maxLength={200}
      onChange={(e) => setText(e.target.value)}
    />
  )
  const field = (
    <input
      type="text"
      data-testid="large-search"
      aria-label={l(...ui55.common.uiSearch)}
      placeholder={l(...ui55.large.uiSearchAcrossSequences)}
      value={query}
      onChange={(e) => {
        setQuery(e.target.value)
        setOffset(0)
      }}
    />
  )
  const pager = (n: number) => (
    <div className="line53">
      <button
        aria-label={uiText55('aPrevious')}
        disabled={!offset}
        onClick={() => setOffset(Math.max(0, offset - 60))}
      >
        ‹
      </button>
      {n ? offset + 1 : 0}–{Math.min(n, offset + 60)} / {n}
      <button
        aria-label={uiText55('aNext')}
        disabled={offset + 60 >= n}
        onClick={() => setOffset(offset + 60)}
      >
        ›
      </button>
    </div>
  )
  return (
    <div className="tools53" data-testid="large-tools">
      <header>
        <b>{s.name}</b>
        <small>
          {timecode(end, rate)} · {rate.num / rate.den} fps · {l(...ui55.common.uiPlayhead)}{' '}
          {timecode(frame, rate)}
        </small>
      </header>
      <nav>
        {[
          l(...ui55.common.uiSearch),
          l(...ui55.large.uiSequences),
          l(...ui55.common.uiChapters),
          l(...ui55.common.uiTracks),
          l(...ui55.large.uiBatch),
          l(...ui55.large.uiSmartBins),
          l(...ui55.large.uiArchive),
          l(...ui55.large.uiCameras)
        ].map((label, i) => (
          <button
            key={label}
            aria-pressed={tab === i}
            onClick={() => {
              page(i)
              setOffset(0)
              show('')
              setQuery('')
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      {tab === 0 && (
        <>
          <div className="stats53">
            {stats.map(([k, v]) => (
              <div key={k}>
                {k}
                <strong>{typeof v === 'number' ? format55().number(v) : v}</strong>
              </div>
            ))}
          </div>
          <small>
            {l(...ui55.common.uiUndo)} {history.cursor} · {(history.bytes / 1048576).toFixed(1)} MiB{' · '}
            {l(...ui55.large.uiFrameHits)} {frameCache.hits}/{frameCache.hits + frameCache.misses}
            {' · '}
            {l(...ui55.common.uiRunning)} {jobs.filter((j) => j.status === 'running').length}
          </small>
          <div className="line53">
            {field}
            <select
              value={type}
              aria-label={l(...ui55.large.uiSearchType)}
              onChange={(e) => {
                setType(e.target.value as typeof type)
                setOffset(0)
              }}
            >
              <option value="">{l(...ui55.large.uiAllTypes)}</option>
              {(Object.keys(types) as Hit['type'][]).map((k) => (
                <option key={k} value={k}>
                  {kind(k)}
                </option>
              ))}
            </select>
          </div>
          <div className="list53">
            {hits.slice(offset, offset + 60).map((h, i) => (
              <button data-testid="large-result" key={offset + i} onClick={() => jump(h)} title={h.name}>
                <small>
                  {kind(h.type)} · {p.sequences.find((a) => a.id === h.seq)?.name} ·{' '}
                  {timecode(
                    h.frame,
                    p.sequences.find((a) => a.id === h.seq)?.settings?.frameRate ?? p.settings.frameRate
                  )}
                  {' · '}　
                </small>
                {h.name}
              </button>
            ))}
          </div>
          {pager(hits.length)}
        </>
      )}
      {tab === 1 && (
        <>
          <div className="line53">
            {title}
            <button
              disabled={clipIds.length < 2 || !text.trim()}
              onClick={() => apply(() => compound(p, clipIds, text))}
            >
              {l(...ui55.large.uiCreateCompoundClip)} ({clipIds.length})
            </button>
          </div>
          <div className="list53">
            {p.sequences
              .filter((a) => a !== s)
              .map((a) => (
                <div key={a.id} className="line53">
                  <span>
                    {a.name} · {contentLength(a)} f{' '}
                    {a.instances?.some((i) => i.source === seq) && l(...ui55.large.uiParent)}
                  </span>
                  <button onClick={() => switchSequence(a.id)}>{l(...ui55.common.uiOpen)}</button>
                  <button disabled={!contentLength(a)} onClick={() => apply(() => nest(p, a.id, frame))}>
                    {l(...ui55.large.uiNestAtPlayhead)}
                  </button>
                </div>
              ))}
          </div>
          <b>{l(...ui55.large.uiLinkedInstances)}</b>
          <div className="list53">
            {s.instances?.map((i) => (
              <div key={i.id} className="line53">
                <span>
                  {p.sequences.find((a) => a.id === i.source)?.name} · {timecode(i.at, rate)}
                </span>
                <button onClick={() => switchSequence(i.source)}>{l(...ui55.common.uiEdit)}</button>
                <button onClick={() => apply(() => instanceEdit(p, i.id, 'move', frame))}>
                  {l(...ui55.large.uiMoveHere)}
                </button>
                <button onClick={() => apply(() => instanceEdit(p, i.id, 'expand'))}>
                  {l(...ui55.large.uiBreakApart)}
                </button>
                <button onClick={() => apply(() => instanceEdit(p, i.id, 'remove'))}>
                  {l(...ui55.large.uiRemoveLink)}
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      {tab === 2 && (
        <>
          <div className="line53">
            {title}
            <button
              disabled={!text.trim() || !end}
              onClick={() => edit((v) => changeChapter(v, text, frame, end))}
            >
              {l(...ui55.large.uiAddRenameHere)}
            </button>
          </div>
          <div className="list53">
            {chapterBounds(s.chapters ?? [], end).map((c, i, all) => (
              <div key={c.id} className="line53">
                <button
                  className="stretch"
                  onClick={() => jump({ seq, frame: c.frame, type: 'chapter', name: c.name })}
                >
                  {timecode(c.frame, rate)}　{c.name}
                </button>
                <button
                  disabled={i === 0}
                  title={l(...ui55.large.uiMoveChapterUp)}
                  onClick={() => edit((v) => exchange(v, i - 1))}
                >
                  ↑
                </button>
                <button
                  disabled={i + 1 === all.length}
                  title={l(...ui55.large.uiMoveChapterDown)}
                  onClick={() => edit((v) => exchange(v, i))}
                >
                  ↓
                </button>
                <button
                  disabled={!c.durationFrames}
                  onClick={() => {
                    timeline.setState({ zoom: Math.min(2000000, (100 * end) / c.durationFrames) })
                    jump({ seq, frame: c.frame, type: 'chapter', name: c.name })
                  }}
                >
                  {l(...ui55.common.uiZoom)}
                </button>
                <button
                  onClick={() =>
                    edit((v) => ({
                      ...v,
                      chapters: chapterBounds(
                        (v.chapters ?? []).filter((a) => a.id !== c.id),
                        end
                      )
                    }))
                  }
                >
                  {l(...ui55.common.uiDelete)}
                </button>
              </div>
            ))}
          </div>
          <textarea
            rows={5}
            readOnly
            aria-label={l(...ui55.large.uiChapterList)}
            value={
              s.chapters?.map((c) => timecode(c.frame, rate).slice(0, 8) + ' ' + c.name).join('\n') ?? ''
            }
          />
        </>
      )}

      {tab === 3 && (
        <>
          <div className="line53">
            {field}
            {title}
            <button
              disabled={!trackIds.length || !text.trim()}
              onClick={() => edit((v) => changeTrackGroup(v, text, trackIds))}
            >
              {l(...ui55.large.uiGroupSelected)} ({trackIds.length})
            </button>
          </div>
          {s.groups?.map((g) => (
            <div key={g.id} className="line53">
              <span>{g.name}</span>
              <button
                onClick={() =>
                  timeline.setState((a) => ({
                    collapsed: g.tracks.every((t) => a.collapsed.includes(t))
                      ? a.collapsed.filter((t) => !g.tracks.includes(t))
                      : [...new Set([...a.collapsed, ...g.tracks])]
                  }))
                }
              >
                {l(...ui55.large.uiCollapseExpand)}
              </button>
              <button onClick={() => edit((v) => ({ ...v, groups: v.groups?.filter((a) => a !== g) }))}>
                {l(...ui55.common.uiUngroup)}
              </button>
            </div>
          ))}
          <div className="list53">
            {s.tracks
              .filter((t) => t.name.toLowerCase().includes(q.toLowerCase()))
              .map((t) => (
                <div className="line53" key={t.id}>
                  <input
                    aria-label={t.name}
                    type="checkbox"
                    checked={trackIds.includes(t.id)}
                    onChange={() =>
                      useSelectionStore.setState({
                        trackIds: trackIds.includes(t.id)
                          ? trackIds.filter((i) => i !== t.id)
                          : [...trackIds, t.id]
                      })
                    }
                  />
                  <button className="stretch" onClick={() => go(t.id, t.clips[0]?.startFrame)}>
                    {t.name} · {t.clips.length}
                  </button>
                  <button onClick={() => select(t.clips.map((c) => c.id))}>
                    {l(...ui55.large.uiSelectClips)}
                  </button>
                  <button
                    disabled={s.instances?.some((i) => i.tracks.includes(t.id))}
                    aria-pressed={t.locked}
                    onClick={() => patchTrack(t.id, { locked: !t.locked })}
                  >
                    {l(...ui55.common.uiLock)}
                  </button>
                </div>
              ))}
          </div>
        </>
      )}
      {tab === 4 && (
        <>
          <strong>
            {clipIds.length} {l(...ui55.large.uiSelected)}
          </strong>
          <div className="line53">
            <button onClick={() => select(items.map((c) => c.id))}>{l(...ui55.large.uiSelectAll)}</button>
            <button
              onClick={() => {
                const ids = new Set(clipIds)
                select(items.filter((c) => !ids.has(c.id)).map((c) => c.id))
              }}
            >
              {l(...ui55.large.uiInvert)}
            </button>
            <button
              disabled={!clipIds.length}
              onClick={() => {
                const media = items.find((c) => c.id === clipIds[0])?.assetId
                if (media) select(directory(s).usage.get(media) ?? [])
              }}
            >
              {l(...ui55.large.uiSameMedia)}
            </button>
            <button onClick={() => select([])}>{l(...ui55.large.uiClear)}</button>
          </div>
          <div className="line53">
            <label>
              {l(...ui55.common.uiScale)} %{' '}
              <input
                min={1}
                max={2000}
                type="number"
                value={scale}
                onChange={(e) => resize(+e.target.value)}
              />
            </label>
            <button disabled={!clipIds.length} onClick={() => apply(() => batch(p, clipIds, { scale }))}>
              {l(...ui55.large.uiApplyScale)}
            </button>
            {['#4285ff', '#ed8e41', '#29a58e', '#b676e7'].map((color) => (
              <button
                key={color}
                title={l(...ui55.large.uiLabel) + ' ' + color}
                disabled={!clipIds.length}
                style={{ background: color }}
                onClick={() => apply(() => batch(p, clipIds, { labelColor: color }))}
              />
            ))}
          </div>
          <small>{l(...ui55.large.uiLockedClipsBlockTheWholeBatch)}</small>
        </>
      )}
      {tab === 5 && (
        <>
          <div className="line53">
            {field}
            <select
              aria-label={l(...ui55.large.uiMediaFilter)}
              value={filter}
              onChange={(e) => {
                choose(e.target.value as Filter)
                setOffset(0)
              }}
            >
              {Object.entries({
                all: l(...ui55.common.uiAll),
                image: l(...ui55.common.uiImages),
                audio: l(...ui55.common.uiAudio),
                video: l(...ui55.common.uiVideo),
                unused: l(...ui55.large.uiNoClipReferences),
                missing: l(...ui55.common.uiMissing),
                proxy: l(...ui55.large.uiWithProxy2),
                high: '4K+',
                long: '60s+'
              }).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            {title}
            <button
              disabled={!text.trim()}
              onClick={() =>
                apply(() => ({
                  ...p,
                  bins: [...(p.bins ?? []), { id: crypto.randomUUID(), name: text.trim(), query, filter }]
                }))
              }
            >
              {l(...ui55.large.uiSaveRule)}
            </button>
          </div>
          <div className="line53">
            {p.bins?.map((b) => (
              <div key={b.id}>
                <button
                  onClick={() => {
                    setQuery(b.query)
                    choose(b.filter)
                    setOffset(0)
                  }}
                >
                  {b.name}
                </button>
                <button
                  title={l(...ui55.large.uiRemoveRule)}
                  onClick={() => apply(() => ({ ...p, bins: p.bins?.filter((a) => a !== b) }))}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
          <div className="list53">
            {filtered.slice(offset, offset + 60).map((a) => (
              <div className="line53" key={a.id}>
                <button
                  className="stretch"
                  onClick={() => {
                    selectAssets([a.id])
                    openDialog(null)
                  }}
                >
                  {a.name}
                </button>
                <button disabled={!index.used.has(a.id)} onClick={() => jump(index.used.get(a.id)![0])}>
                  {l(...ui55.large.uiFirstUse)} · {index.used.get(a.id)?.length ?? 0}
                </button>
              </div>
            ))}
          </div>
          {pager(filtered.length)}
        </>
      )}
      {tab === 7 && (
        <>
          <p>{l(...ui55.large.uiSelect24VideosInMedia)}</p>
          <div className="line53">
            {title}
            <label>
              {l(...ui55.large.uiMainAudio)}
              <select value={angle} onChange={(e) => chooseAngle(e.target.value)}>
                <option value="">—</option>
                {p.mediaAssets
                  .filter((a) => media.includes(a.id) && a.type === 'video')
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </label>
            <button
              disabled={
                !text.trim() ||
                media.length < 2 ||
                media.length > 4 ||
                !media.includes(angle) ||
                media.some((id) => missing.has(id))
              }
              onClick={() => apply(() => cameras(p, media, angle, text))}
            >
              {l(...ui55.large.uiCreateSequence)}
            </button>
          </div>
          {p.sequences
            .filter((a) => a.angles && a.id !== s.id)
            .map((a) => (
              <button key={a.id} onClick={() => switchSequence(a.id)}>
                {a.name}
              </button>
            ))}
          {s.angles && (
            <div className="line53">
              {l(...ui55.large.uiCutAtPlayhead)}
              {s.angles.sources.map((id) => (
                <button key={id} onClick={() => apply(() => switchAngle(p, id, frame))}>
                  {s.tracks.find((t) => t.id === id)?.name ?? '—'}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {tab === 6 && (
        <>
          <strong>
            {p.mediaAssets.length} {l(...ui55.large.uiSourceFiles)}
          </strong>
          <p>{l(...ui55.large.uiCopiesTheProjectAndAllApproved)}</p>
          <button
            disabled={busy || !!offline.length}
            onClick={async () => {
              setBusy(true)
              show(l(...ui55.large.uiCopyingAndVerifying))
              const r = await api({ op: 'archive', project: p })
              setBusy(false)
              show(r.path ?? '')
            }}
          >
            {l(...ui55.large.uiCollectAndVerifyProject)}
          </button>
          {offline.length > 0 && <small>{l(...ui55.large.uiRelinkMissingFilesFirst)}</small>}
        </>
      )}
      <output>{status}</output>
    </div>
  )
}
