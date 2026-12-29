import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLabel } from '../components/engine/state'
import { active, type Project } from '../../../shared/project'
import { candidate, compare, reviewed } from '../../../shared/speech/compare'
import { change, gaps, splice } from '../../../shared/speech/transcript'
import { confidence, shown, states, type Transcript, type Segment } from '../../../shared/speech/model'
import { program, source } from '../preview/transport'
import { openSource, useLibrary } from '../features/media'
import { frame, seconds, time } from '../../../shared/subtitles/timing'
import { attempt, set, useSpeech, write } from './jobs'
import { useWorkspaceStore } from '../stores/editor'
export function seekRow(t: Transcript, s: Segment, loop = false) {
  const direct = ['media', 'recording', 'voice'].includes(t.source.kind),
    player = direct ? source : program
  if (direct && useLibrary.getState().sourceId !== t.source.id) openSource(t.source.id)
  useLibrary.setState({ source: direct })
  const go = () => {
    const rate = player.get().rate,
      start = frame(s.start, rate)
    player.seek(start)
    if (loop) {
      player.set({
        work: { startFrame: start, endFrameExclusive: Math.max(start + 1, frame(s.end, rate)), repeat: true }
      })
      player.play()
    }
  }
  if (direct && source.get().asset?.id !== t.source.id) {
    const off = source.use.subscribe((v) => {
      if (v.asset?.id === t.source.id && v.count) {
        off()
        go()
      }
    })
    setTimeout(off, 6000)
  } else go()
}
export function Editor({
  p,
  t,
  selected,
  pick
}: {
  p: Project
  t: Transcript
  selected: string[]
  pick: (a: string[]) => void
}) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    tab = useSpeech((x) => x.tab),
    [q, search] = useState(''),
    [rep, replace] = useState(''),
    [status, filter] = useState(''),
    [who, speaker] = useState(''),
    [top, scroll] = useState(0),
    [show, toggle] = useState(false)
  const [script, edit] = useState(t.script ?? ''),
    [spaces, space] = useState(false),
    [punct, mark] = useState(false)
  const list = useRef<HTMLDivElement>(null),
    area = useRef<HTMLTextAreaElement>(null),
    find = useRef<HTMLInputElement>(null),
    to = useRef<HTMLInputElement>(null)
  const rows = useMemo(
    () =>
      t.segments.filter(
        (s) =>
          (!status || s.status === status) &&
          (!who || s.speaker === who) &&
          shown(s).toLowerCase().includes(q.toLowerCase())
      ),
    [q, t, status, who]
  )
  const x = rows.findIndex((s) => s.id === selected.at(-1)),
    s = rows[Math.max(0, x)],
    ids = s && selected.includes(s.id) ? selected : s ? [s.id] : []
  const compareData = useMemo(
    () => (tab === 'verify' ? compare(p, t, spaces, punct) : undefined),
    [tab, p, t, spaces, punct]
  )
  const ref = compareData?.rows.find((r) => r.id === s?.id)
  const offset = Math.max(0, Math.min(rows.length - 1, Math.floor(top / 60) - 1)),
    play = useLibrary((a) => a.source) ? source : program
  const current = play.use((a) => {
    const pos = seconds(a.frame, a.rate)
    let lo = 0,
      hi = t.segments.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (t.segments[mid].start <= pos) lo = mid + 1
      else hi = mid
    }
    const row = t.segments[lo - 1]
    return row && pos < row.end ? row.id : undefined
  })
  const names = l(
    'Pending|Matched|Review|Omission|Insertion|Repetition|Number or unit|Low confidence|Approved|Ignored|Order|Term|Long gap',
    '대기|일치|검토 필요|누락 가능|추가 가능|반복 가능|숫자·단위|신뢰도 낮음|승인|무시|순서|용어|긴 무음'
  ).split('|')
  const label = (a: Segment['status']) => names[states.indexOf(a)]
  const save = (fn: (s: Segment) => Segment | null) => attempt(() => write(change(t, ids, fn)))
  const apply = () => {
    const value = area.current?.value.trim()
    if (s && value)
      void save((a) =>
        a.id === s.id ? { ...a, edited: value === a.text ? undefined : value, status: 'review' } : a
      )
  }
  const go = (n: number) => {
    const row = rows[n]
    if (row) {
      pick([row.id])
      seekRow(t, row)
      list.current?.scrollTo(0, Math.max(0, n * 60 - 60))
    }
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return
      if (e.ctrlKey && e.key === 'Enter' && e.target === area.current) apply()
      else if (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]'))
        return
      else if (e.altKey && e.key === 'ArrowUp') go(Math.max(0, x - 1))
      else if (e.altKey && e.key === 'ArrowDown') go(Math.max(0, x) + 1)
      else if (e.shiftKey && e.code === 'Space' && s) seekRow(t, s, true)
      else if (e.ctrlKey && e.code === 'KeyF') find.current?.focus()
      else if (e.ctrlKey && e.code === 'KeyH') {
        toggle(true)
        requestAnimationFrame(() => to.current?.focus())
      } else return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  })
  const dict = active(p).narration?.korean?.entries
  const suggested = s ? candidate(shown(s), dict) : ''
  return (
    <>
      {tab === 'verify' && (
        <div className="asr-box">
          <textarea
            value={script}
            placeholder={l(...ui55.speech.uiPasteAScriptOrUseAI)}
            onChange={(e) => edit(e.target.value)}
          />
          <div className="asr-tools">
            <label>
              <input type="checkbox" checked={spaces} onChange={(e) => space(e.target.checked)} />
              {l(...ui55.speech.uiSpaces)}
            </label>
            <label>
              <input type="checkbox" checked={punct} onChange={(e) => mark(e.target.checked)} />
              {l(...ui55.speech.uiPunctuation)}
            </label>
            <button
              disabled={!script.trim() && !active(p).narration}
              onClick={() => attempt(() => write(reviewed(p, { ...t, script }, spaces, punct)))}
            >
              {l(...ui55.speech.uiCompareScript)}
            </button>
          </div>
          <small>{l(...ui55.speech.uiPossibleRecognitionErrorsListenBeforeCorrecting)}</small>
          <details>
            <summary>
              {l(...ui55.speech.uiPossibleOmissions)} · {compareData?.missing.length}
            </summary>
            {compareData?.missing.map((m) => (
              <p key={m.id}>{m.text}</p>
            ))}
          </details>
        </div>
      )}
      <div className="asr-tools">
        <input
          ref={find}
          value={q}
          placeholder={l(...ui55.speech.uiSearchTranscript)}
          onChange={(e) => {
            search(e.target.value)
            list.current?.scrollTo(0, 0)
          }}
        />
        <select value={status} onChange={(e) => filter(e.target.value)}>
          <option value="">{l(...ui55.speech.uiAllStates)}</option>
          {states.map((k) => (
            <option key={k} value={k}>
              {label(k)}
            </option>
          ))}
        </select>
        <select value={who} onChange={(e) => speaker(e.target.value)}>
          <option value="">{l(...ui55.speech.uiAllSpeakers)}</option>
          {t.speakers.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <button onClick={() => toggle(!show)}>{l(...ui55.common.uiReplace2)}</button>
      </div>
      {show && (
        <div className="asr-tools">
          <input ref={to} value={rep} onChange={(e) => replace(e.target.value)} />
          <button
            disabled={!q}
            onClick={() =>
              attempt(() =>
                write(
                  change(
                    t,
                    rows.map((s) => s.id),
                    (s) => ({ ...s, edited: shown(s).replaceAll(q, () => rep), status: 'review' })
                  )
                )
              )
            }
          >
            {l(...ui55.speech.uiReplaceFiltered)}
          </button>
        </div>
      )}
      <div className="asr-list" ref={list} onScroll={(e) => scroll(e.currentTarget.scrollTop)}>
        <div style={{ height: rows.length * 60, position: 'relative' }}>
          {rows.slice(offset, offset + 18).map((a, i) => (
            <button
              data-testid="speech-row"
              key={a.id}
              className={current === a.id ? 'playing' : ''}
              aria-pressed={ids.includes(a.id)}
              style={{ top: (offset + i) * 60 }}
              onDoubleClick={() => area.current?.focus()}
              onClick={(e) => {
                pick(
                  e.ctrlKey ? (ids.includes(a.id) ? ids.filter((b) => b !== a.id) : [...ids, a.id]) : [a.id]
                )
                seekRow(t, a)
              }}
            >
              <small>
                {a.locked ? '🔒 ' : ''}
                {time(a.start * 1000)} – {time(a.end * 1000)} ·{' '}
                {t.speakers.find((x) => x.id === a.speaker)?.name} {label(a.status)} ·{' '}
                {confidence(a)?.toFixed(2) ?? '—'}
              </small>
              <span>{shown(a)}</span>
            </button>
          ))}
        </div>
      </div>
      {s && (
        <section key={s.id + t.updated} className="asr-box">
          <div className="asr-tools">
            <button aria-label={uiText55('aUp')} onClick={() => go(Math.max(0, x - 1))}>
              ↑
            </button>
            <button aria-label={uiText55('aDown')} onClick={() => go(Math.max(0, x) + 1)}>
              ↓
            </button>
            <button onClick={() => seekRow(t, s, true)}>{l(...ui55.speech.uiLoop)}</button>
            <button
              onClick={() =>
                attempt(() =>
                  write({
                    ...t,
                    segments: t.segments.map((a) => (ids.includes(a.id) ? { ...a, locked: !s.locked } : a))
                  })
                )
              }
            >
              {s.locked ? l(...ui55.common.uiUnlock) : l(...ui55.common.uiLock)}
            </button>
            <select
              disabled={s.locked}
              value={s.status}
              onChange={(e) => save((a) => ({ ...a, status: e.target.value as Segment['status'] }))}
            >
              {states.map((k) => (
                <option key={k} value={k}>
                  {label(k)}
                </option>
              ))}
            </select>
          </div>
          <small>
            {l(...ui55.speech.uiRecognized)} · {s.text}
          </small>
          {ref && (
            <div className="asr-match">
              <strong>{label(ref.status)}</strong>
              <p>
                {l(...ui55.common.uiOriginal2)} · {ref.ref?.text}
              </p>
              <p>
                {l(...ui55.speech.uiSpoken)} · {ref.ref?.spoken}
              </p>
              <p>
                {l(...ui55.common.uiDisplay)} · {ref.ref?.display}
              </p>
              <p>
                {l(...ui55.speech.uiNormalized)} · {ref.normalized}
              </p>
              <button
                onClick={() => {
                  set({ focus: ref.ref?.id })
                  useWorkspaceStore.setState({ space: 'script' })
                }}
              >
                {l(...ui55.speech.uiPronunciationAndRegeneration)}
              </button>
            </div>
          )}
          <textarea data-testid="asr-edit" ref={area} readOnly={s.locked} defaultValue={shown(s)} />
          <div className="asr-tools">
            <button className="asr-action" disabled={s.locked} onClick={apply}>
              {l(...ui55.speech.uiApplyEdit)}
            </button>
            {suggested !== shown(s) && (
              <button onClick={() => save((a) => ({ ...a, edited: candidate(shown(a), dict) }))}>
                {l(...ui55.speech.uiSuggest)} · {suggested}
              </button>
            )}
            <button
              onClick={() =>
                save((a) => ({
                  ...a,
                  edited: undefined,
                  start: a.rawStart,
                  end: a.rawEnd,
                  status: 'pending'
                }))
              }
            >
              {l(...ui55.speech.uiRestore)}
            </button>
            {[false, true].map((m) => (
              <button key={String(m)} onClick={() => attempt(() => write(splice(t, s.id, m)))}>
                {m ? l(...ui55.common.uiMergeNext) : l(...ui55.common.uiSplit)}
              </button>
            ))}
            <button onClick={() => save(() => null)}>
              {l(...ui55.speech.uiDeleteText)} · {ids.length}
            </button>
          </div>
          <div className="asr-tools">
            {(['start', 'end'] as const).map((k) => (
              <label key={k}>
                {k === 'start' ? l(...ui55.speech.uiIn) : l(...ui55.speech.uiOut)}
                <input
                  type="number"
                  step=".01"
                  defaultValue={s[k]}
                  onBlur={(e) => {
                    const v = +e.target.value
                    if (v !== s[k]) void save((a) => (a.id === s.id ? { ...a, [k]: v } : a))
                  }}
                />
              </label>
            ))}
          </div>
          <details>
            <summary>
              {l(...ui55.speech.uiWordTimingConfidence)} · {s.words.length}
            </summary>
            {s.words.map((w, i) => (
              <button key={i} onClick={() => seekRow(t, { ...s, ...w })}>
                {w.text} · {w.start.toFixed(2)}–{w.end.toFixed(2)} · {w.confidence?.toFixed(2)}
              </button>
            ))}
          </details>
          <details>
            <summary>{l(...ui55.speech.uiManualSpeakers)}</summary>
            <small>{l(...ui55.speech.uiNoDiarizationModelInstalled)}</small>
            <select
              value={s.speaker ?? ''}
              onChange={(e) => save((a) => ({ ...a, speaker: e.target.value || undefined }))}
            >
              <option value="">{l(...ui55.speech.uiUnassigned)}</option>
              {t.speakers.map((a) => (
                <option value={a.id} key={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <button
              onClick={() =>
                attempt(() => {
                  const id = crypto.randomUUID(),
                    name = l(...ui55.common.uiSpeaker) + (t.speakers.length + 1)
                  write({
                    ...change(t, ids, (a) => ({ ...a, speaker: id })),
                    speakers: [...t.speakers, { id, name, label: name, color: '#75d4ff', description: '' }]
                  })
                })
              }
            >
              {l(...ui55.speech.uiAddSpeaker)}
            </button>
            {t.speakers.map((a) => {
              const changeSpeaker = (name: string, color: string) =>
                attempt(() =>
                  write({
                    ...t,
                    speakers: t.speakers.map((b) => (a === b ? { ...b, name, label: name, color } : b))
                  })
                )
              return (
                <div className="asr-tools" key={a.id}>
                  <input
                    defaultValue={a.name}
                    maxLength={100}
                    onBlur={(e) => changeSpeaker(e.target.value, a.color)}
                  />
                  <input
                    type="color"
                    defaultValue={a.color}
                    onChange={(e) => changeSpeaker(a.name, e.target.value)}
                  />
                  {t.segments.filter((y) => y.speaker === a.id).length}
                  {s.speaker && a.id !== s.speaker && (
                    <button
                      onClick={() =>
                        attempt(() => {
                          if (t.segments.some((x) => x.locked && x.speaker === a.id)) throw Error('locked')
                          write({
                            ...t,
                            speakers: t.speakers.filter((b) => a !== b),
                            segments: t.segments.map((x) =>
                              x.speaker === a.id ? { ...x, speaker: s.speaker } : x
                            )
                          })
                        })
                      }
                    >
                      {l(...ui55.speech.uiMergeIntoSelected)}
                    </button>
                  )}
                </div>
              )
            })}
          </details>
        </section>
      )}
      <details>
        <summary>{l(...ui55.speech.uiNoSpeechDetected1S)}</summary>
        {gaps(t).map(([a, b]) => (
          <p key={a}>
            {time(a * 1000)} – {time(b * 1000)}
          </p>
        ))}
      </details>
    </>
  )
}
