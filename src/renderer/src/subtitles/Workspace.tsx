import { ui55 } from '../i18n/labels'
import { useEffect, useLayoutEffect, useRef, useState, useMemo } from 'react'
import {
  Captions as Icon,
  ChevronRight,
  Check,
  Lock,
  EyeOff,
  AlertTriangle,
  Plus,
  Copy,
  Trash2,
  Scissors,
  Link2
} from 'lucide-react'
import { Monitor } from '../components/preview/Monitor'
import { useLabel } from '../components/engine/state'
import { useLibrary } from '../features/media'
import { fonts } from '../titles/state'
import { program } from '../preview/transport'
import { indexOfCues, type Cue } from '../../../shared/subtitles/model'
import { time, toMS, fromMS, readTime, retime, reviseCue } from '../../../shared/subtitles/timing'
import { reading } from '../../../shared/subtitles/quality'
import {
  useBook,
  useSub,
  set,
  openTrack,
  pick,
  change,
  add,
  remove,
  copyCue,
  split,
  merge,
  move,
  attempt,
  tabs,
  message,
  cancel
} from './state'
import { Timeline } from './Timeline'
import { Inspector } from './Inspector'
import css from './subtitles.module.css'
export function Captions() {
  const { p, seq } = useBook(),
    l = useLabel(),
    tab = useSub((s) => s.tab),
    msg = useSub((s) => s.message)
  useLayoutEffect(() => {
    useLibrary.setState({ source: false })
    void fonts()
    return () => {
      cancel()
    }
  }, [])
  return (
    <div key={p.id + seq.id} data-captions="" className={css.desk}>
      <List />
      <div className={css.screen}>
        <Monitor />
      </div>
      <div className={css.right}>
        <div className={css.tabs}>
          {tabs.map((v, i) => (
            <button
              key={v}
              data-cue-tab={v}
              aria-pressed={v === tab}
              onClick={() => set({ tab: v, message: '' })}
            >
              {
                l(
                  'Design|Auto|Timing|Words|Motion|Find|Tracks|Quality|Files',
                  '디자인|자동|시간|단어|모션|찾기|트랙|검사|파일'
                ).split('|')[i]
              }
            </button>
          ))}
        </div>
        {(msg || seq.rejectedCaptions !== undefined) && (
          <button className={css.warning} role="alert" onClick={() => set({ message: '' })}>
            {msg ? message(msg, l) : l(...ui55.subtitles.uiDamagedCaptionDataIsolatedSaveA)}
          </button>
        )}
        <div className={css.body} key={tab}>
          <Inspector tab={tab} />
        </div>
      </div>
      <Timeline />
    </div>
  )
}
function List() {
  const { b, t, r, ids, c } = useBook(),
    l = useLabel(),
    { query, auto, filter, speaker, speed, issues, undoFocus } = useSub()
  const list = useRef<HTMLDivElement>(null),
    [scroll, top] = useState(0),
    [height, size] = useState(400)
  const [q, setQ] = useState(query),
    [order, sort] = useState('time')
  useEffect(() => {
    const id = setTimeout(() => setQ(query.toLowerCase()), 140)
    return () => clearTimeout(id)
  }, [query])
  const n = program.use((s) => s.frame),
    playing = program.use((s) => s.playing)
  const bad = useMemo(() => new Set(issues.map((v) => v.id)), [issues])
  const filtered = useMemo(
    () =>
      t.cues.filter(
        (c) =>
          (!q || c.text.toLowerCase().includes(q)) &&
          (!speaker || c.speakerId === speaker) &&
          (filter === 'all' ||
            (filter === 'review'
              ? !c.reviewed
              : filter === 'warnings'
                ? bad.has(c.id)
                : c.timingSource === 'Estimated'))
      ),
    [t, q, speaker, filter, bad]
  )
  const rows = useMemo(
    () =>
      order === 'time'
        ? filtered
        : [...filtered].sort((a, b) =>
            order === 'text'
              ? a.text.localeCompare(b.text)
              : order === 'long'
                ? b.endFrame - b.startFrame - (a.endFrame - a.startFrame)
                : b.startFrame - a.startFrame
          ),
    [filtered, order]
  )
  const now = indexOfCues(t.cues).at(n),
    focus = playing ? now[0]?.id : ids[0]
  const row = 84
  const first = Math.max(0, Math.floor(scroll / row) - 2)
  useLayoutEffect(() => {
    const el = list.current!
    const observer = new ResizeObserver(() => size(el.clientHeight))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    if (!auto || !focus) return
    const i = rows.findIndex((c) => c.id === focus),
      el = list.current!
    if (i >= 0 && (i * row < el.scrollTop || (i + 1) * row > el.scrollTop + el.clientHeight))
      el.scrollTop = Math.max(0, i * row - el.clientHeight * 0.35)
  }, [focus, auto, rows])
  useEffect(() => {
    if (undoFocus)
      requestAnimationFrame(() =>
        list.current?.querySelector<HTMLTextAreaElement>('[aria-selected=true] textarea')?.focus()
      )
  }, [undoFocus])
  const label = l('Add|Duplicate|Split|Merge|Delete', '추가|복제|분할|병합|삭제').split('|')
  return (
    <div className={css.left}>
      <div className={css.head}>
        <Icon size={16} />
        <strong>{l(...ui55.common.uiCaptions)}</strong>
        <small>
          {rows.length} / {t.cues.length}
        </small>
        <button aria-pressed={auto} onClick={() => set({ auto: !auto })}>
          {l(...ui55.subtitles.uiFollow)}
        </button>
        <button onClick={() => set({ tab: 'file' })}>{l(...ui55.common.uiImport)}</button>
        <button className={css.primary} onClick={() => set({ tab: 'auto' })}>
          {l(...ui55.common.uiGenerate)}
        </button>
      </div>
      <div className={css.row}>
        <select
          aria-label={l(...ui55.subtitles.uiCaptionTrack)}
          value={t.id}
          onChange={(e) => openTrack(b.tracks.find((v) => v.id === e.target.value)!)}
        >
          {b.tracks.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name} · {v.cues.length}
            </option>
          ))}
        </select>
        <button onClick={() => set({ tab: 'tracks' })}>
          {l(...ui55.common.uiTracks)} <ChevronRight size={12} />
        </button>
      </div>
      <div className={css.row}>
        <input
          value={query}
          placeholder={l(...ui55.subtitles.uiSearchCaptions)}
          onChange={(e) => set({ query: e.target.value })}
        />
        <select
          aria-label={l(...ui55.common.uiFilter)}
          value={filter}
          onChange={(e) => set({ filter: e.target.value })}
        >
          {['all', 'estimated', 'review', 'warnings'].map((v, i) => (
            <option key={v} value={v}>
              {l('All|Estimated|Unreviewed|Issues', '모두|추정 시간|미검토|문제').split('|')[i]}
            </option>
          ))}
        </select>
        {!!b.speakers.length && (
          <select
            aria-label={l(...ui55.common.uiSpeaker2)}
            value={speaker}
            onChange={(e) => set({ speaker: e.target.value })}
          >
            <option value="">{l(...ui55.subtitles.uiSpeakers)}</option>
            {b.speakers.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className={css.head}>
        {[Plus, Copy, Scissors, Link2, Trash2].map((I, i) => (
          <button
            key={i}
            data-cue-action={i}
            aria-label={label[i]}
            title={label[i]}
            disabled={t.locked || (!i ? false : !c)}
            onClick={() => [add, () => copyCue(), () => split(), () => merge(), remove][i]()}
          >
            <I size={14} />
            {i === 0 ? label[i] : ''}
          </button>
        ))}
        <button onClick={() => set({ ids: rows.map((v) => v.id) })}>{l(...ui55.subtitles.uiAll)}</button>
        <small>{ids.length}</small>
        <select
          style={{ flex: 1 }}
          aria-label={l(...ui55.subtitles.uiSortBy)}
          value={order}
          onChange={(e) => sort(e.target.value)}
        >
          {['time', 'reverse', 'long', 'text'].map((v, i) => (
            <option key={v} value={v}>
              {l('Time ↑|Time ↓|Length|Text', '시간 ↑|시간 ↓|길이|문구').split('|')[i]}
            </option>
          ))}
        </select>
      </div>
      <div
        className={css.scroller}
        ref={list}
        data-cue-list=""
        onScroll={(e) => top(e.currentTarget.scrollTop)}
      >
        {!rows.length ? (
          <div className={css.empty}>
            <Icon size={34} />
            <b>
              {t.cues.length
                ? l(...ui55.subtitles.uiNoMatches)
                : l(...ui55.subtitles.uiStartYourFirstCaption)}
            </b>
            <button className={css.primary} onClick={() => set({ tab: 'auto' })}>
              {l(...ui55.subtitles.uiGenerateFromScript)}
            </button>
          </div>
        ) : (
          <div style={{ height: rows.length * row, position: 'relative' }}>
            {rows.slice(first, first + Math.ceil(height / row) + 5).map((a, j) => {
              const i = first + j,
                read = reading(a, r, speed),
                selected = ids.includes(a.id)
              return (
                <div
                  key={a.id}
                  data-cue-row={a.id}
                  aria-selected={selected}
                  className={css.entry}
                  data-live={now.includes(a)}
                  style={{ top: i * row, height: row }}
                  onClick={(e) => {
                    if ((e.target as Element).closest('input,textarea')) return
                    if (e.shiftKey && c && rows.includes(c)) {
                      const k = rows.indexOf(c)
                      set({ ids: rows.slice(Math.min(i, k), Math.max(i, k) + 1).map((c) => c.id) })
                    } else pick(a, e.ctrlKey)
                  }}
                >
                  <div className={css.times}>
                    <b>{i + 1}</b>
                    {[a.startFrame, a.endFrame].map((n, k) => (
                      <input
                        key={k + '-' + n}
                        aria-label={l(k ? 'End' : 'Start', k ? '종료' : '시작')}
                        defaultValue={time(toMS(n, r))}
                        disabled={t.locked || a.locked}
                        onFocus={() => {
                          if (!selected) pick(a)
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.currentTarget.value = time(toMS(n, r))
                            e.currentTarget.blur()
                          }
                          if (e.key === 'Enter') e.currentTarget.blur()
                        }}
                        onBlur={(e) => {
                          const el = e.currentTarget
                          attempt(() => {
                            const x = fromMS(readTime(el.value), r)
                            if (x !== n) move([retime(a, r, k ? a.startFrame : x, k ? x : a.endFrame)])
                          })
                          el.value = time(toMS(n, r))
                        }}
                      />
                    ))}
                    <small>{(((a.endFrame - a.startFrame) * r.den) / r.num).toFixed(2)}s</small>
                  </div>
                  <Text c={a} selected={selected} locked={t.locked} />
                  <div className={css.meta}>
                    {a.locked && <Lock size={10} />}
                    {a.disabled && <EyeOff size={10} />}
                    {a.reviewed && <Check size={10} />}
                    {bad.has(a.id) && <AlertTriangle size={11} color="#f5a623" />}
                    <span>{b.speakers.find((v) => v.id === a.speakerId)?.label ?? a.metadata?.voice}</span>
                    <span>
                      {a.timingSource === 'Estimated'
                        ? l(...ui55.subtitles.uiEstimated)
                        : l(
                            a.timingSource,
                            {
                              Manual: '수동',
                              Imported: '가져옴',
                              TTS: 'TTS',
                              SpeechRecognition: '음성 인식',
                              ForcedAlignment: '강제 정렬'
                            }[a.timingSource]
                          )}
                    </span>
                    <span style={{ marginLeft: 'auto', color: read.level >= 2 ? '#ffba58' : undefined }}>
                      {read.chars} · {read.speed.toFixed(1)} {speed.unit.toUpperCase()} ·{' '}
                      {l('Slow|Normal|Fast|Very fast', '느림|보통|빠름|매우 빠름').split('|')[read.level]}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
function Text({ c, selected, locked }: { c: Cue; selected: boolean; locked: boolean }) {
  const [draft, setText] = useState(c.text),
    ime = useRef(false),
    skip = useRef(false)
  useEffect(() => setText(c.text), [c.text])
  return (
    <textarea
      data-cue-text=""
      aria-label={'#' + c.id}
      value={draft}
      disabled={locked || c.locked}
      onChange={(e) => setText(e.currentTarget.value)}
      onFocus={() => {
        if (!selected) pick(c)
      }}
      onSelect={(e) => {
        const { selectionStart: a, selectionEnd: b } = e.currentTarget
        set({ cursor: a, range: [a, b] })
      }}
      onCompositionStart={() => {
        ime.current = true
      }}
      onCompositionEnd={(e) => {
        ime.current = false
        setText(e.currentTarget.value)
      }}
      onBlur={(e) => {
        if (!skip.current && c.text !== e.currentTarget.value) {
          const v = reviseCue(c, e.currentTarget.value)
          if (!change(c, v)) setText(c.text)
        }
        skip.current = false
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (ime.current || e.nativeEvent.isComposing || e.keyCode === 229) return
        if (e.key === 'Escape') {
          skip.current = true
          setText(c.text)
          e.currentTarget.blur()
        }
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault()
          e.currentTarget.blur()
          if (e.ctrlKey) {
            program.seek(c.endFrame)
            add()
          }
        }
      }}
    />
  )
}
