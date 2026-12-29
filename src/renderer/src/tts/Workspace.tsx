import { EnglishReading } from '../i18n/EnglishReading'
import { scrub } from '../../../shared/i18n/issues'
import { useT as useLocaleText } from '../i18n'
import { format as format55 } from '../i18n/runtime'
import { content, primary } from '../../../shared/i18n/model'
import { useT } from '../i18n'
import { ui55 } from '../i18n/labels'
import { openAI } from '../ai/state'
import { quick } from '../ai/writing'
import { useSpeech } from '../speech/jobs'
import { Panel as KoreanPanel } from '../korean/Panel'
import { useState, useEffect, useRef, useMemo } from 'react'
import { Mic, ChevronLeft, ChevronRight } from 'lucide-react'
import { useLabel } from '../components/engine/state'
import { useProjectStore } from '../stores/editor'
import { active } from '../../../shared/project'
import {
  type Draft,
  type Voice,
  type Segment,
  type Take,
  current,
  empty,
  settings,
  getSpeaker
} from '../../../shared/tts/model'
import { type Reply, type Query } from '../../../shared/tts/ipc'
import { changed, estimateNarrationCost, segment, request, timing } from '../../../shared/tts/script'
import { send, write, useJob, clear, cancel, generateNarrationAssets } from './jobs'
import { Library, Settings } from './Library'
import { Player } from './Player'
import { Output, type Run } from './Output'
import './voice.css'
const system = (v: Voice) => {
  const { voice, provider, locale, model } = v
  return { voice, provider, locale, model }
}
export function Workspace() {
  const p = useProjectStore((x) => x.project)
  return <VoiceEditor key={p.id + active(p).id} />
}
function VoiceEditor() {
  const uiText55 = useLocaleText()

  const translateUI = useT()
  const p = useProjectStore((x) => x.project),
    speechLanguage = primary(content(p).narrationLanguage),
    seq = active(p),
    job = useJob(),
    l = useLabel(),
    ko = l('en', 'ko') === 'ko'
  const [lib, setLib] = useState<Reply>({}),
    [draft, init] = useState<Draft>(),
    [index, select] = useState(() =>
      Math.max(0, seq.narration?.segments.findIndex((x) => x.id === useSpeech.getState().focus) ?? 0)
    ),
    [notice, msg] = useState(''),
    [error, err] = useState(''),
    [busy, wait] = useState(false),
    [pre, listen] = useState<Take[]>([]),
    [force, regen] = useState(false),
    [find, search] = useState(''),
    [rep, replace] = useState(''),
    [count, range] = useState(1)
  const spokenArea = useRef<HTMLTextAreaElement>(null)
  const d = seq.narration ?? draft,
    s = d?.segments[index],
    sp = d && (s ? getSpeaker(d, s) : d.speakers[0]),
    area = useRef<HTMLTextAreaElement>(null)
  const run: Run = async (f) => {
    wait(true)
    msg('')
    err('')
    try {
      await f()
    } catch (e) {
      err(e instanceof Error ? e.message : 'error')
    } finally {
      wait(false)
    }
  }
  const load = async (q: Query) => {
    const r = await send(q)
    if (r.voices) {
      setLib(r)
      const v = r.voices.find((a) => a.locale.startsWith(speechLanguage)) ?? r.voices[0]
      if (v) init((prev) => prev ?? empty(v))
    } else if (r.bytes !== undefined) setLib((a) => ({ ...a, bytes: r.bytes }))
  }
  useEffect(() => {
    let stop = false
    const read = async () => {
      try {
        const r = await send({ op: 'voices' })
        if (stop) return
        setLib(r)
        const v = r.voices?.find((a) => a.locale.startsWith(speechLanguage)) ?? r.voices?.[0]
        if (v) init(empty(v))
        else err('voice')
      } catch {
        if (!stop) setTimeoutOnce()
      }
    }
    let timer = 0,
      tries = 0
    function setTimeoutOnce() {
      if (tries++ < 5) timer = window.setTimeout(read, 1000)
      else err('ffmpeg')
    }
    void read()
    return () => {
      stop = true
      clearTimeout(timer)
    }
  }, [])
  const summary = useMemo(() => {
    if (!d) return
    const missing = d.segments.filter((x) => x.failed || changed(d, x))
    const cost = estimateNarrationCost(
      d.segments.map((x) => request(d, x)),
      lib.price
    )
    const duration =
      d.segments.length && !missing.length && !d.pendingSplit ? timing(d).at(-1)!.end / 48000 : undefined
    return { cost, missing, duration }
  }, [d, lib.price])
  if (!d || !sp || !summary)
    return (
      <div className="voice-empty">
        <h2>{l('AI Voice', 'AI 음성')}</h2>
        {error ? l(...ui55.tts.uiInstallAWindowsDesktopSpeechVoice) : l(...ui55.tts.uiDetectingVoices)}
        <button onClick={() => run(() => load({ op: 'voices' }))}>{l(...ui55.common.uiRefresh)}</button>
        <button onClick={() => run(() => load({ op: 'piper', ko }))}>Piper ONNX</button>
      </div>
    )
  function edit(next: Draft, key?: string) {
    try {
      write(p, next, [], key)
      msg('')
      err('')
      listen([])
    } catch {
      err('save')
    }
  }
  const update = (patch: Partial<Segment>, key?: string) => {
    if (s) edit({ ...d, segments: d.segments.with(index, { ...s, ...patch }) }, key)
  }
  const change = (v: typeof sp) =>
    edit(
      {
        ...d,
        speakers: d.speakers.map((a) => (a.id === v.id ? { ...v, settings: settings.parse(v.settings) } : a))
      },
      'profile-' + v.id
    )
  const split = (value = d.original) => {
    try {
      const next = segment(d, value)
      edit(next)
      select(0)
    } catch {
      err('locked')
    }
  }
  const t = s && current(s),
    input = s && request(d, s),
    fallback = sp.settings.locale.startsWith('ko')
      ? '안녕하세요. 바라 스튜디오입니다. 오늘은 미래를 바꾸는 산업 기술에 대해 알아보겠습니다.'
      : 'Welcome to BARA STUDIO. Today, we explore the technologies shaping our future.'
  const sample = async (vs?: Voice[]) => {
    const sampleText = input?.text || d.original.trim().slice(0, 300) || fallback
    const takes: Take[] = []
    for (const v of vs ?? [undefined]) {
      const cfg = v
        ? { ...sp.settings, ...system(v), native: v.provider === 'windows' && sp.settings.native }
        : sp.settings
      const r = await send({
        op: 'generate',
        input: { ...input, text: sampleText, spoken: input?.spoken ?? sampleText, settings: cfg },
        preview: true,
        force: false,
        ko
      })
      if (r.take) takes.push(r.take)
    }
    listen(takes)
  }
  const rows = d.segments
  const { missing, cost, duration } = summary
  const generate = (a: Segment[]) =>
    run(async () => {
      const list = a.filter((x) => !x.locked && !current(x)?.locked)
      if (!list.length) throw Error('locked')
      listen([])
      await generateNarrationAssets(p, d, list, force, ko)
      await load({ op: 'voices' })
    })
  const locked = job.busy || busy,
    selected = t ? [t] : [],
    play = pre.length ? pre : selected,
    first = Math.floor(index / 30) * 30
  const issue = error || job.error
  return (
    <section className="voice" data-testid="voice">
      <header>
        <Mic size={17} />
        <strong>{l('AI Voice', 'AI 음성')}</strong>
        <span>{p.name}</span>
        <small>
          {rows.length} {l(...ui55.tts.uiSentences)} · {d.original.length} {l(...ui55.common.uiCharacters)} ·{' '}
          {cost.words} {l(...ui55.common.uiWords)} ·{' '}
          {duration === undefined
            ? '~' + Math.round(cost.seconds) + ' s'
            : l(...ui55.common.uiDuration) + ' ' + duration.toFixed(2) + ' s'}{' '}
          ·{' '}
          {cost.paid
            ? l(...ui55.tts.uiEstimate) +
              ' ' +
              (cost.cost == null ? '—' : format55().currency(cost.cost, 'USD', 5)) +
              ' / ' +
              lib.remaining
            : 'API $0'}
        </small>
        <button disabled={locked} onClick={() => run(() => sample())} data-testid="tts-preview">
          ▶ {l(...ui55.tts.uiPreview)}
        </button>
        <button
          className="v-blue"
          disabled={locked || !rows.length || d.pendingSplit}
          data-testid="tts-generate"
          onClick={() => generate(rows)}
        >
          {l(...ui55.tts.uiGenerateAll)}
        </button>
      </header>
      <fieldset disabled={locked} className="v-main">
        <Library
          lib={lib}
          d={d}
          sp={sp}
          change={change}
          edit={edit}
          ask={(q) => run(() => load(q))}
          compare={(vs) => run(() => sample(vs))}
        />
        <article>
          {!lib.voices?.some((v) => v.locale.startsWith(speechLanguage)) && lib.voices && (
            <p role="alert">{translateUI('locVoiceMismatch')}</p>
          )}
          <h3>
            {l(...ui55.common.uiNarrationScript)}
            <button onClick={() => openAI('writer')}>{l(...ui55.common.uiYoutubeScript)}</button>
            <button
              onClick={() =>
                run(async () => {
                  const r = await send({ op: 'import' })
                  if (r.text) split(r.text)
                })
              }
            >
              {l(...ui55.common.uiImport)}
            </button>
            {p.scriptScenes.length > 0 && (
              <button onClick={() => split(p.scriptScenes.map((x) => x.script).join('\n'))}>
                {l(...ui55.common.uiScenes)}
              </button>
            )}
            <button
              onClick={() => split(seq.captions?.tracks.flatMap((t) => t.cues.map((c) => c.text)).join('\n'))}
              disabled={!seq.captions}
            >
              {l(...ui55.common.uiSubtitles)}
            </button>
          </h3>
          <textarea
            data-testid="tts-script"
            onKeyDown={(e) => {
              if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'r') {
                e.preventDefault()
                quick(e.currentTarget, 5, true)
              }
            }}
            rows={4}
            maxLength={500000}
            value={d.original}
            onChange={(e) => edit({ ...d, pendingSplit: true, original: e.target.value }, 'voice-text')}
            placeholder={fallback}
          />
          <div className="v-line">
            <button
              className="v-blue"
              onClick={(e) => {
                const box = e.currentTarget.parentElement?.previousElementSibling
                if (box instanceof HTMLTextAreaElement) quick(box, 5, true)
              }}
              disabled={!d.original.trim()}
            >
              AI
            </button>
            <button
              className="v-blue"
              data-testid="tts-split"
              disabled={!d.original.trim()}
              onClick={() => split()}
            >
              {l(...ui55.tts.uiSplitScript)}
            </button>
            <input
              placeholder={l(...ui55.tts.uiFind)}
              value={find}
              onChange={(e) => search(e.target.value)}
            />
            <input
              value={rep}
              placeholder={l(...ui55.common.uiReplace2)}
              onChange={(e) => replace(e.target.value)}
            />
            <button
              disabled={!find}
              onClick={() =>
                edit({
                  ...d,
                  pendingSplit: true,
                  original: d.original.replaceAll(find, () => rep).slice(0, 500000)
                })
              }
            >
              {l(...ui55.common.uiReplace2)}
            </button>
          </div>
          <small>
            {l(...ui55.tts.uiSplitAfterEditingUseABlank)} · {/[가-힣]/.test(d.original) ? 'ko-KR' : 'en-US'}{' '}
            {/[가-힣]/.test(d.original) && /[A-Za-z]/.test(d.original) ? l(...ui55.tts.uiMixedLanguages) : ''}
          </small>
          {!s && <p>{l(...ui55.tts.uiChooseAVoiceEnterAScript)}</p>}
          {d.pendingSplit && !!rows.length && (
            <strong>{l(...ui55.tts.uiSplitToUpdateTheSentencesBelow)}</strong>
          )}
          {!!rows.length && (
            <>
              <div className="v-line">
                <b>
                  {index + 1} / {rows.length}
                </b>
                <button
                  aria-label={uiText55('aPrevious')}
                  disabled={!first}
                  onClick={() => select(first - 1)}
                >
                  <ChevronLeft size={12} />
                </button>
                <button
                  aria-label={uiText55('aNext')}
                  disabled={first + 30 >= rows.length}
                  onClick={() => select(first + 30)}
                >
                  <ChevronRight size={12} />
                </button>
                <button disabled={!missing.length} onClick={() => generate(missing)}>
                  {l(...ui55.tts.uiMissingChanged)} · {missing.length}
                </button>
                <button
                  disabled={!rows.some((x) => x.failed)}
                  onClick={() => generate(rows.filter((x) => x.failed))}
                >
                  {l(...ui55.common.uiRetryFailed)}
                </button>
              </div>
              <div className="v-table">
                {rows.slice(first, first + 30).map((a, i) => {
                  const v = current(a)
                  return (
                    <button
                      key={a.id}
                      aria-pressed={a === s}
                      onClick={() => {
                        select(first + i)
                        listen([])
                      }}
                    >
                      <b>{first + i + 1}</b>
                      <span>{getSpeaker(d, a).name}</span>
                      <span>{a.text}</span>
                      <small>
                        {a.failed ? '!' : changed(d, a) ? '…' : a.reviewed ? '✓' : '●'}{' '}
                        {v ? (v.quality.samples / 48000).toFixed(2) + 's' : ''}
                      </small>
                    </button>
                  )
                })}
              </div>
            </>
          )}
          {s && input && (
            <>
              <div className="v-line">
                <b>
                  {l(...ui55.common.uiSentence)} {index + 1}
                </b>
                <select
                  disabled={s.locked}
                  value={sp.id}
                  onChange={(e) => update({ speaker: e.target.value })}
                >
                  {d.speakers.map((v) => (
                    <option value={v.id} key={v.id}>
                      {v.name} · {v.settings.locale}
                    </option>
                  ))}
                </select>
                <label>
                  <input
                    type="checkbox"
                    checked={s.locked}
                    onChange={(e) => update({ locked: e.target.checked })}
                  />
                  {l(...ui55.common.uiLock)}
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={s.reviewed}
                    onChange={(e) => update({ reviewed: e.target.checked })}
                  />
                  {l(...ui55.tts.uiReviewed)}
                </label>
              </div>
              <fieldset disabled={s.locked}>
                <textarea
                  rows={2}
                  ref={area}
                  value={s.text}
                  maxLength={500}
                  onChange={(e) =>
                    update(
                      { text: e.target.value || ' ', reading: undefined, spoken: undefined, reviewed: false },
                      s.id + 'text'
                    )
                  }
                />
                <div className="v-line">
                  <button
                    onClick={() => {
                      const n = area.current?.selectionStart ?? 0
                      if (
                        n &&
                        n < s.text.length &&
                        Array.from(new Intl.Segmenter().segment(s.text)).some((x) => x.index === n)
                      ) {
                        const a = { ...s, text: s.text.slice(0, n), spoken: undefined, reading: undefined }
                        edit({
                          ...d,
                          segments: rows.toSpliced(index, 1, a, {
                            ...a,
                            text: s.text.slice(n),
                            id: crypto.randomUUID(),
                            active: undefined,
                            takes: []
                          })
                        })
                      }
                    }}
                  >
                    {l(...ui55.tts.uiSplitHere)}
                  </button>
                  <button
                    disabled={
                      !rows[index + 1] ||
                      rows[index + 1].locked ||
                      s.text.length + (rows[index + 1]?.text.length ?? 0) > 499
                    }
                    onClick={() =>
                      edit({
                        ...d,
                        segments: rows.toSpliced(index, 2, {
                          ...s,
                          spoken: undefined,
                          reading: undefined,
                          text: s.text + ' ' + rows[index + 1].text
                        })
                      })
                    }
                  >
                    {l(...ui55.common.uiMergeNext)}
                  </button>
                  <label>
                    {l(...ui55.tts.uiBefore)} ms
                    <input
                      type="number"
                      min="0"
                      max="10000"
                      value={s.before}
                      onChange={(e) =>
                        update({ before: Math.max(0, Math.min(10000, Math.round(+e.target.value))) })
                      }
                    />
                  </label>
                  <label>
                    {l(...ui55.tts.uiAfter)} ms
                    <input
                      type="number"
                      min="0"
                      max="10000"
                      value={s.after ?? ''}
                      onChange={(e) =>
                        update({
                          after: e.target.value
                            ? Math.max(0, Math.min(10000, Math.round(+e.target.value)))
                            : undefined
                        })
                      }
                    />
                  </label>
                </div>
                {sp.settings.locale.startsWith('en') && (
                  <EnglishReading
                    draft={d}
                    tag={sp.settings.locale}
                    text={s.text}
                    edit={edit}
                    apply={(spoken) => update({ spoken, reviewed: false })}
                  />
                )}
                <KoreanPanel projectId={p.id} d={d} s={s} edit={edit} select={select} price={lib.price} />
                <small>
                  {l(...ui55.tts.uiSpokenText)}{' '}
                  <button
                    disabled={sp.settings.provider === 'piper' || input.spoken.length > 1990}
                    onClick={() => {
                      const n = spokenArea.current?.selectionStart ?? 0
                      update({
                        spoken: input.spoken.slice(0, n) + '[[500ms]]' + input.spoken.slice(n),
                        reviewed: false
                      })
                    }}
                  >
                    + 500 ms
                  </button>
                </small>
                <textarea
                  rows={2}
                  ref={spokenArea}
                  data-testid="tts-spoken"
                  value={input.spoken}
                  maxLength={2000}
                  onChange={(e) =>
                    update({ spoken: e.target.value || ' ', reviewed: false }, s.id + 'spoken')
                  }
                />
                <div className="v-line">
                  <button onClick={() => update({ spoken: undefined })}>{l(...ui55.tts.uiNormalize)}</button>
                  <button onClick={() => update({ spoken: s.text })}>{l(...ui55.common.uiOriginal2)}</button>
                  <label>
                    <input type="checkbox" checked={force} onChange={(e) => regen(e.target.checked)} />
                    {l(...ui55.tts.uiSkipCache)}
                  </label>
                  <button onClick={() => generate([s])}>{l(...ui55.tts.uiGenerateSentence)}</button>
                </div>
                <details>
                  <summary>{l(...ui55.tts.uiGenerateRange)}</summary>
                  <input
                    type="number"
                    min="1"
                    max={rows.length - index}
                    value={count}
                    onChange={(e) => range(+e.target.value)}
                  />
                  <button onClick={() => generate(rows.slice(index, index + count))}>
                    {l(...ui55.tts.uiFromHere)}
                  </button>
                  <button onClick={() => generate(rows.filter((x) => x.paragraph === s.paragraph))}>
                    {l(...ui55.common.uiParagraph)}
                  </button>
                  <button onClick={() => generate(rows.filter((x) => x.chapter === s.chapter))}>
                    {l(...ui55.common.uiChapter)}
                  </button>
                </details>
              </fieldset>
              {!!t && (
                <div className="v-line">
                  <select
                    value={pre.length === 1 && s.takes.includes(pre[0]) ? pre[0].id : t.id}
                    onChange={(e) => listen([s.takes.find((x) => x.id === e.target.value)!])}
                  >
                    {s.takes.map((x, i) => (
                      <option value={x.id} key={x.id}>
                        v{i + 1} · {x.settings.voice} · {x.created}
                      </option>
                    ))}
                  </select>
                  <button
                    disabled={s.locked}
                    onClick={() =>
                      update({ takes: s.takes.map((v) => (v.id === t.id ? { ...v, locked: !v.locked } : v)) })
                    }
                  >
                    {t.locked ? l(...ui55.tts.uiUnlockVersion) : l(...ui55.tts.uiLockVersion)}
                  </button>
                  <button
                    disabled={
                      s.locked ||
                      !pre[0] ||
                      pre[0].locked ||
                      t === pre[0] ||
                      !s.takes.includes(pre[0]) ||
                      d.placed?.timing.some((a) => a.take === pre[0].id)
                    }
                    onClick={() => update({ takes: s.takes.filter((v) => v.id !== pre[0].id) })}
                  >
                    {l(...ui55.tts.uiRemoveVersion)}
                  </button>
                  <button
                    disabled={s.locked || !pre[0] || !s.takes.includes(pre[0])}
                    onClick={() => {
                      const x = pre[0]
                      const profile = d.speakers.find(
                        (a) => JSON.stringify(a.settings) === JSON.stringify(x.settings)
                      )
                      const restored = profile ?? {
                        ...sp,
                        id: crypto.randomUUID(),
                        name: String(d.speakers.length + 1),
                        settings: x.settings
                      }
                      edit({
                        ...d,
                        speakers: profile ? d.speakers : [...d.speakers, restored],
                        segments: rows.with(index, {
                          ...s,
                          speaker: restored.id,
                          text: x.text,
                          spoken: x.reading ? undefined : x.spoken,
                          reading: x.reading,
                          active: x.id
                        })
                      })
                    }}
                  >
                    {l(...ui55.common.uiRestore)}
                  </button>
                </div>
              )}
            </>
          )}
          <Player key={play[0]?.id} takes={play} apply={(a) => change({ ...sp, settings: a.settings })} />
        </article>
        <aside>
          <Settings sp={sp} change={change} d={d} edit={edit} />
          <Output p={p} d={d} lib={lib} run={run} s={s} msg={msg} last={pre[0]} />
        </aside>
      </fieldset>
      <footer>
        {job.id && (
          <>
            <progress value={job.done} max={job.total || 1} />
            <span data-testid="tts-progress">
              {job.cancel
                ? l(...ui55.tts.uiStopped)
                : job.paused
                  ? l(...ui55.tts.uiPaused)
                  : job.busy
                    ? l(...ui55.tts.uiGenerating)
                    : l(...ui55.tts.uiFinished)}{' '}
              · {job.done}/{job.total} · {job.cached} {l(...ui55.tts.uiCached)} · {job.failed}{' '}
              {l(...ui55.tts.uiFailed)} · {(job.elapsed / 1000).toFixed(1)}s{' '}
              {job.busy && job.done > 0
                ? ' · ETA ' + Math.ceil((job.elapsed * (job.total - job.done)) / job.done / 1000) + 's'
                : ''}
            </span>
          </>
        )}
        {issue ? (
          <strong role="alert">
            {l(...ui55.tts.uiCheckVoiceTextLocksPlacementAnd)} · {scrub(issue).slice(0, 64)}
          </strong>
        ) : (
          <span>{notice}</span>
        )}
        {job.busy && (
          <button onClick={() => useJob.setState({ paused: !job.paused })}>
            {job.paused ? l(...ui55.common.uiResume2) : l(...ui55.common.uiPause)}
          </button>
        )}
        {locked ? (
          <button onClick={cancel}>{l(...ui55.common.uiStop3)}</button>
        ) : (
          job.id && <button onClick={clear}>{l(...ui55.tts.uiClear)}</button>
        )}
      </footer>
    </section>
  )
}
