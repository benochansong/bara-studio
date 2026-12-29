import { ui55 } from '../i18n/labels'
import { openSpeech } from '../speech/jobs'
import { useState, useEffect } from 'react'
import { sequenceSettings, contentLength } from '../../../shared/project'
import { freshTrack, makeCue, type Cue, type Source, source } from '../../../shared/subtitles/model'
import { context, defaults, modes, policies, previewSubtitlePlan } from '../../../shared/subtitles/plan'
import { names, koNames, kitTrack } from '../../../shared/subtitles/styles'
import { profile, profiles } from '../../../shared/subtitles/segment'
import { formats, serialize, type Format } from '../../../shared/subtitles/formats'
import { seconds } from '../../../shared/subtitles/timing'
import { prefs } from '../titles/state'
import { Field, Num, Pick, Toggle } from '../titles/Fields'
import { useProjectStore as store, useSelectionStore } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { program } from '../preview/transport'
import { set, apply, cancel, atBook, attempt, fail, useBook, useSub, edit } from './state'
import { job, stop } from './jobs'
import css from './subtitles.module.css'
export function Progress() {
  const n = useSub((s) => s.progress),
    l = useLabel()
  useEffect(() => () => stop(), [])
  return n ? (
    <div className={css.row}>
      <progress value={n} max={100} />
      <button onClick={stop}>{l(...ui55.common.uiCancel)}</button>
    </div>
  ) : null
}
const sources = ['script', 'scenes', 'markers', 'titles', ...formats] as const
export function Auto({ file = false }: { file?: boolean }) {
  const { p, t, b, seq, r } = useBook(),
    l = useLabel(),
    ko = l('en', 'ko') === 'ko'
  const plan = useSub((s) => s.plan),
    busy = useSub((s) => s.progress),
    kits = prefs(p).brands
  const [raw, input] = useState(''),
    [mode, choose] = useState<(typeof sources)[number]>(file ? 'srt' : 'script')
  const [encoding, select] = useState<'utf-8' | 'euc-kr'>('utf-8'),
    [timing, from] = useState<Source>('Imported')
  const [cfg, configure] = useState(() => ({ ...defaults(), start: program.get().frame })),
    [prof, setProfile] = useState('0')
  const [lang, language] = useState(t.languageCode),
    [style, design] = useState(t.defaultStyleId),
    [kit, brand] = useState(''),
    [invalid, errors] = useState<number[]>([])
  const [format, output] = useState<Format>('srt'),
    [bom, withBom] = useState(false),
    [crlf, lines] = useState(false)
  const [labels, voice] = useState(t.labels),
    [custom, setCustom] = useState(false)
  useEffect(() => () => cancel(), [])
  const plain = mode === 'script' || mode === 'scenes' || mode === 'txt'
  const o = cfg.options
  const option = (v: Partial<typeof o>) => configure({ ...cfg, options: { ...o, ...v } })
  const setCfg = (v: Partial<typeof cfg>) => configure({ ...cfg, ...v })
  async function open() {
    const v = await window.studio!.subtitleFile({ op: 'open', encoding })
    if (typeof v === 'object' && 'text' in v) {
      choose(v.format)
      input(v.text)
      if (v.text.includes('\uFFFD')) fail('invalid')
    } else if (v === 'failed') fail(v)
  }
  const dump = async () => {
    const cues = t.cues.map((c) => ({
      ...c,
      metadata: {
        ...c.metadata,
        voice: b.speakers.find((v) => v.id === c.speakerId)?.name ?? c.metadata?.voice
      }
    }))
    const data = serialize({ ...t, cues }, format, r, undefined, crlf, bom)
    const result = await window.studio!.subtitleFile({ op: 'save', format, data })
    if (typeof result === 'string' && result !== 'cancelled') fail(result)
  }
  function generate() {
    const ctx = context(p, store.getState().revision)
    let data: string | Cue[] = raw
    const base = cfg.policy === 'new' ? freshTrack(seq.id, b.tracks.length + 1, lang) : t
    let target = {
      ...base,
      languageCode: lang,
      labels,
      defaultStyleId: style,
      ...(custom ? {} : { custom: undefined, animation: undefined, highlight: undefined })
    }
    const found = kits.find((v) => v.id === kit)
    if (found) target = kitTrack(target, found)
    if (mode === 'scenes') data = p.scriptScenes.map((v) => v.script).join('\n')
    if (mode === 'markers')
      data = seq.markers.map((m) =>
        makeCue(
          t.id,
          m.name,
          m.frame,
          m.frame + (m.durationFrames || Math.round((cfg.fixed * r.num) / r.den))
        )
      )
    if (mode === 'titles') {
      const ids = useSelectionStore.getState().clipIds
      data = seq.tracks.flatMap((v) =>
        v.clips.flatMap((c) =>
          c.type === 'text' && (!ids.length || ids.includes(c.id))
            ? [makeCue(t.id, c.text.value, c.startFrame, c.startFrame + c.durationFrames)]
            : []
        )
      )
    }
    if (plain && !data.length) return fail('empty')
    job(
      {
        kind: 'plan',
        ctx,
        t: target,
        settings: sequenceSettings(p),
        source: data,
        format: plain || mode === 'markers' || mode === 'titles' ? 'script' : (mode as Format),
        timing,
        cfg: { ...cfg, mode: plain ? cfg.mode : 'timed' }
      },
      (result) => {
        const next = result.plan!
        errors(result.invalid ?? [])
        set({ plan: next, limits: cfg.options })
        if (!next.validationResult) return
        attempt(() => {
          const draft = previewSubtitlePlan(ctx, next)
          program.pause()
          set({ preview: atBook(p, draft), limits: o })
          requestAnimationFrame(() => program.seek(next.generatedCues[0].startFrame))
        })
      }
    )
  }
  const items = plan?.generatedCues ?? [],
    length = items.length
      ? seconds(Math.max(...items.map((v) => v.endFrame)) - Math.min(...items.map((v) => v.startFrame)), r)
      : 0
  return (
    <>
      {file && (
        <details open>
          <summary>{l(...ui55.subtitles.uiExportCaptions)}</summary>
          <div className={css.stack}>
            <Pick
              label={l(...ui55.subtitles.uiMovieCaptions)}
              options={['burn', 'off', 'embed', 'srt', 'vtt']}
              labels={l(
                'Burn in|No captions|Selectable tracks|Separate SRT|Separate VTT',
                '화면에 굽기|자막 제외|선택 자막 내장|SRT 별도|VTT 별도'
              ).split('|')}
              value={b.mode}
              on={(mode) => edit({ ...b, mode })}
            />
            <small>{l(...ui55.subtitles.uiMovieUsesTracksCheckedForExport)}</small>
            <Pick label={l(...ui55.subtitles.uiFileType)} options={formats} value={format} on={output} />
            <Toggle label="UTF-8 BOM" value={bom} on={withBom} />
            <Toggle label="CRLF" value={crlf} on={lines} />
            <small>
              {format === 'json'
                ? l(...ui55.subtitles.uiBaraTrackDataSharedSpeakersAnd)
                : l(...ui55.subtitles.uiOnlyBasicTextAndSupportedTiming)}
            </small>
            <button disabled={!t.cues.length} onClick={dump}>
              {l(...ui55.subtitles.uiSaveSelectedTrack)}
            </button>
          </div>
        </details>
      )}
      {plan ? (
        <div data-cue-plan="" className={css.stack}>
          <strong>
            {l(...ui55.subtitles.uiCaptionPlan)} · {items.length}
          </strong>
          <small>
            {plan.characters} {l(...ui55.subtitles.uiCharacters)} · {length.toFixed(2)}s ·{' '}
            {(plan.characters / Math.max(0.01, length)).toFixed(1)} GPS
          </small>
          <b>
            {plan.timingSource === 'Estimated' ? l(...ui55.subtitles.uiEstimatedTiming) : plan.timingSource} ·{' '}
            {l(...ui55.subtitles.uiWords)} {plan.wordTimings}
          </b>
          <span>
            {l(...ui55.subtitles.uiMatches)} {plan.generatedHighlights} · {l(...ui55.common.uiReplace)}{' '}
            {plan.removedIds.length}
          </span>
          <span className={css.alert}>
            {l(...ui55.common.uiConflicts)} {plan.conflicts.length} · {l(...ui55.common.uiWarnings)}{' '}
            {plan.warnings.length + invalid.length}
          </span>
          {plan.warnings.map((k) => (
            <small key={k}>
              {k === 'estimated'
                ? l(...ui55.subtitles.uiEstimatedTimingNeedsReview)
                : k === 'wrap'
                  ? l(...ui55.subtitles.uiCheckLineBreaks)
                  : l(...ui55.subtitles.uiReadingSpeedMayBeHigh)}
            </small>
          ))}
          {!!invalid.length && (
            <small>
              {l(...ui55.subtitles.uiSkippedBlocks)} {invalid.slice(0, 30).join(', ')}
            </small>
          )}
          <div className={css.row}>
            <button onClick={cancel}>{l(...ui55.common.uiCancel)}</button>
            <button
              className={css.primary}
              disabled={!plan.validationResult}
              onClick={apply}
              data-cue-apply=""
            >
              {l(...ui55.common.uiApplyAll)}
            </button>
          </div>
          {items.slice(0, 200).map((c) => (
            <button key={c.id} onClick={() => program.seek(c.startFrame)}>
              {c.startFrame} · {c.text}
            </button>
          ))}
        </div>
      ) : (
        <fieldset disabled={!!busy} className={css.stack}>
          <Pick
            label={l(...ui55.common.uiInput)}
            value={mode}
            options={sources}
            labels={[
              ...l(
                'Script|Script workspace|Markers|Selected titles',
                '대본|대본 작업 공간|마커|선택 타이틀'
              ).split('|'),
              ...formats.map((v) => v.toUpperCase())
            ]}
            on={choose}
          />
          <div className={css.row}>
            <select
              aria-label={l(...ui55.common.uiEncoding)}
              value={encoding}
              onChange={(e) => select(e.target.value as typeof encoding)}
            >
              <option>utf-8</option>
              <option>euc-kr</option>
            </select>
            <button onClick={open}>{l(...ui55.common.uiOpenFile)}</button>
          </div>
          {!['scenes', 'markers', 'titles'].includes(mode) && (
            <textarea
              aria-label={l(...ui55.subtitles.uiScriptOrSubtitles)}
              data-cue-script=""
              rows={5}
              value={raw}
              onChange={(e) => input(e.target.value)}
              placeholder={plain ? l(...ui55.subtitles.uiPasteYourScriptHere) : mode.toUpperCase()}
            />
          )}
          <div className={css.row}>
            <button className={css.primary} data-cue-generate="" onClick={generate}>
              {l(...ui55.common.uiGeneratePreview)}
            </button>
          </div>
          <Pick
            label={l(...ui55.subtitles.uiExistingCues)}
            value={cfg.policy}
            options={policies}
            labels={l(
              'Preserve|Replace range|Replace generated|New track|Empty range only',
              '보존|선택 시간대 교체|자동 생성분 교체|새 트랙|빈 영역만'
            ).split('|')}
            on={(policy) => setCfg({ policy })}
          />
          <Field label={l(...ui55.subtitles.uiLanguageCode)} value={lang} on={language} />
          <Pick
            label={l(...ui55.subtitles.uiStyle)}
            value={String(style)}
            options={names.map((_, i) => String(i + 1))}
            labels={ko ? koNames : names}
            on={(id) => design(+id)}
          />
          <Pick
            label={l(...ui55.common.uiBrand)}
            options={['', ...kits.map((v) => v.id)]}
            labels={['—', ...kits.map((v) => v.name)]}
            value={kit}
            on={brand}
          />
          <Toggle label={l(...ui55.subtitles.uiKeepCustomTrackStyle)} value={custom} on={setCustom} />
          <Toggle label={l(...ui55.common.uiSpeakerLabels)} value={labels} on={voice} />
          <Toggle
            label={l(...ui55.subtitles.uiEstimateMissingWordTimes)}
            value={cfg.estimate}
            on={(estimate) => setCfg({ estimate })}
          />
          <Toggle
            label={l(...ui55.subtitles.uiAutoHighlight)}
            value={cfg.keywords}
            on={(keywords) => setCfg({ keywords })}
          />
          <Num
            label={l(...ui55.common.uiStartFrame)}
            value={cfg.start}
            max={999999999}
            on={(start) => setCfg({ start })}
          />
          <Num
            label={l(...ui55.subtitles.uiEnd0Auto)}
            value={cfg.end}
            max={999999999}
            on={(end) => setCfg({ end })}
          />
          <button onClick={() => setCfg({ start: 0, end: contentLength(seq) })}>
            {l(...ui55.subtitles.uiFitSequence)}
          </button>
          {plain ? (
            <>
              <Pick
                label={l(...ui55.common.uiTiming)}
                value={cfg.mode}
                options={modes.slice(0, 3)}
                labels={l('Fixed|Proportional|Reading speed', '고정 길이|비례|읽기 속도').split('|')}
                on={(mode) => setCfg({ mode })}
              />
              <Num
                label={l(...ui55.subtitles.uiFixedSeconds)}
                value={cfg.fixed}
                min={0.1}
                max={600}
                step={0.1}
                on={(fixed) => setCfg({ fixed })}
              />
              <Pick
                label={l(...ui55.subtitles.uiProfile)}
                value={prof}
                options={profiles.map((_, i) => String(i))}
                labels={ko ? ['유튜브 표준', '다큐', '교육', '뉴스', '쇼츠', '사용자'] : profiles}
                on={(v) => {
                  setProfile(v)
                  setCfg({ options: profile(+v) })
                }}
              />
              {(['chars', 'lines', 'min', 'max', 'cps', 'pause', 'width'] as const).map((k, i) => (
                <Num
                  key={k}
                  label={
                    l(
                      'Characters|Lines|Min seconds|Max seconds|Reading GPS|Pause s|Line width',
                      '글자 수|줄 수|최소 초|최대 초|초당 글자|쉼(초)|폭'
                    ).split('|')[i]
                  }
                  value={o[k]}
                  step={i < 2 ? 1 : 0.01}
                  max={[500, 8, 60, 600, 100, 10, 1][i]}
                  on={(n) => option({ [k]: n })}
                />
              ))}
              {(['sentence', 'punctuation', 'paragraph'] as const).map((k, i) => (
                <Toggle
                  key={k}
                  label={
                    l(
                      'Sentence split|Punctuation|Preserve paragraphs',
                      '문장 분할|문장 부호|문단 보존'
                    ).split('|')[i]
                  }
                  value={o[k]}
                  on={(v) => option({ [k]: v })}
                />
              ))}
            </>
          ) : mode === 'json' || mode === 'csv' ? (
            <Pick
              label={l(...ui55.subtitles.uiTimestampSource)}
              value={timing}
              options={source.options.filter((x) => x !== 'Manual')}
              labels={l(
                'Import|Estimated|Recognized|Forced alignment|TTS',
                '가져옴|추정|인식 결과|강제 정렬|TTS'
              ).split('|')}
              on={from}
            />
          ) : null}
          <button onClick={() => openSpeech()}>Whisper · {l(...ui55.subtitles.uiSpeechRecognition)}</button>
        </fieldset>
      )}
    </>
  )
}
