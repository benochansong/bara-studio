import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useEffect, useState, useMemo, useRef } from 'react'
import { ChevronRight, Copy, Clipboard, PencilLine, Undo2, Power, Trash2, AudioLines } from 'lucide-react'
import { active, contentLength, sequenceSettings } from '../../../shared/project'
import { frameToSample, bounds } from '../../../shared/audio/clock'
import { isSound, roles, roleOf } from '../../../shared/audio/model'
import { boardFor } from '../../../shared/mixer/board'
import { makeEffect, type Effect, type Lane } from '../../../shared/mixer/schema'
import { effectPath } from '../../../shared/fx/model'
import { isAdvanced, category } from '../../../shared/fx/registry'
import { db } from '../../../shared/fx/dynamics'
import { modes } from '../../../shared/fx/presets'
import { enhance, type Analysis } from '../../../shared/fx/voice'
import {
  createAudioEffectPlan,
  previewAudioEffectPlan,
  applyAudioEffectPlan,
  policies,
  type AudioEffectPlan,
  type Policy
} from '../../../shared/fx/plan'
import { useLabel, useEngine } from '../components/engine/state'
import { Monitor } from '../components/preview/Monitor'
import { useProjectStore, useSelectionStore } from '../stores/editor'
import { inputs, send, useAudio } from '../audio/playback'
import { program } from '../preview/transport'
import { useMixer, set } from '../mixer/session'
import { cancel, safe } from '../mixer/actions'
import { NumberField, nameOf } from '../mixer/Strip'
import { description } from './descriptions'
import { Library, title } from './Library'
import { Response, DynamicsCurve, Analyzer, Wave } from './Graphs'
import { Inspector, Graphic } from './Inspector'
import { useAudition, useComparison, type AudioData } from './listen'
import { edit, write } from './actions'
import css from './FX.module.css'

const empty: Effect[] = [],
  none: Lane[] = []
function Scrubber() {
  const frame = program.use((s) => s.frame),
    count = program.use((s) => s.count),
    l = useLabel()
  const level = useAudio((s) => s.meters?.mix)
  return (
    <div className={css.row}>
      <small>
        {frame} / {count}
      </small>
      <input
        aria-label={l(...ui55.common.uiFrame)}
        type="range"
        value={frame}
        min={0}
        max={Math.max(1, count - 1)}
        onChange={(e) => program.seek(+e.target.value)}
      />
      {level && <small>Master {db(level.peak).toFixed(1)} dB</small>}
    </div>
  )
}
function Display(props: Omit<Parameters<typeof Analyzer>[0], 'live' | 'rate'>) {
  const live = useAudio((s) => s.live)
  const rate = useAudio((s) => s.tapRate)
  return <Analyzer {...props} live={live} rate={rate} />
}
export function Workspace({ close }: { close: () => void }) {
  const uiText55 = useLocaleText()

  const { project, revision } = useProjectStore(),
    s = active(project),
    settings = sequenceSettings(project),
    hz = settings.sampleRate
  const ready = useEngine((x) => !!x.state.caps.ffmpeg && !!x.state.caps.ffprobe)
  const l = useLabel(),
    sel = useSelectionStore(),
    { ids, preview, clipPreview, fx: copied } = useMixer()
  const base = useMemo(() => boardFor(s), [s]),
    b = preview ?? base
  const clips = useMemo(() => s.tracks.flatMap((t) => t.clips.filter(isSound)), [s])
  const [target, aim] = useState(ids[0] ?? b.channels[0].id),
    [index, pick] = useState(0),
    [band, select] = useState(0),
    [solo, isolate] = useState(false)
  const clip = clips.find((c) => c.id === target),
    c = b.channels.find((x) => x.id === (clip?.trackId ?? target)) ?? b.channels[0],
    id = clip?.id ?? c.id
  const effects = clip ? (clipPreview?.get(id) ?? clip.audio.rack ?? empty) : c.inserts
  const indexNow = Math.max(0, Math.min(index, effects.length - 1)),
    f = effects[indexNow]
  const selectedBand = Math.min(band, (f?.bands?.length ?? 1) - 1)
  const lanes = clip || c.mode === 'off' ? none : c.lanes
  const audition = useAudition(),
    [source, load] = useState<AudioData>(),
    [start, from] = useState(0),
    [duration, length] = useState(3)
  const analyzed = useMemo(
    () =>
      !solo || !f?.bands
        ? effects
        : effects.map((e) =>
            e === f ? { ...e, bands: e.bands?.map((a, i) => ({ ...a, bypass: i !== selectedBand })) } : e
          ),
    [effects, solo, selectedBand]
  )
  const { value: result, error } = useComparison(source, analyzed, lanes)
  const [busy, loading] = useState(false),
    [scope, targetGroup] = useState('one'),
    [policy, how] = useState<Policy>('preserve'),
    [plan, review] = useState<AudioEffectPlan | null>(null),
    [progress, percent] = useState(-1)
  const [mode, voice] = useState(0),
    [intensity, strength] = useState(1),
    [plot, view] = useState(false),
    token = useRef(''),
    batchToken = useRef(''),
    [reports, report] = useState<{ name: string; data: Analysis }[]>([]),
    run = useRef(0)
  const fail = () => set({ error: 'invalid' })
  const choose = (i: number) => {
    pick(i)
    select(0)
    isolate(false)
    view(false)
  }
  function reset() {
    run.current++
    if (batchToken.current) void send({ op: 'cancel', token: batchToken.current })
    percent(-1)
    review(null)
    cancel()
    audition.stop()
  }
  useEffect(
    () => () => {
      run.current++
      if (batchToken.current) void send({ op: 'cancel', token: batchToken.current })
      if (token.current) void send({ op: 'cancel', token: token.current })
      cancel()
    },
    []
  )
  useEffect(() => {
    if (!preview && plan) review(null)
  }, [preview])
  useEffect(() => {
    const t = clip
      ? bounds(clip, settings).start / hz
      : frameToSample(program.get().frame, settings.frameRate, hz) / hz
    from(t)
    load(undefined)
    if (token.current) void send({ op: 'cancel', token: token.current })
    token.current = ''
    loading(false)
    if (ready && clips.length) void inspect(t, 3)
  }, [id, hz, ready])
  useEffect(() => {
    choose(0)
  }, [id])
  async function inspect(t = start, d = duration) {
    audition.stop()
    const at = Math.round(t * hz),
      count = Math.round(d * hz)
    if (!count) return
    if (token.current) void send({ op: 'cancel', token: token.current })
    const key = (token.current = crypto.randomUUID())
    loading(true)
    const { items } = inputs(project, at - hz * 32, count + hz * 33)
    const q = await send({
      op: 'fxInput',
      token: key,
      start: at,
      count,
      settings,
      items,
      board: b,
      channel: c.id,
      clip: clip?.id
    })
    if (key !== token.current) return
    loading(false)
    if (!q.pcm) return fail()
    load({ pcm: q.pcm, at, hz })
  }
  function save(e: Effect[], live = false, removedBand?: number) {
    safe(() => {
      if (plan || c.locked) throw Error(c.locked ? 'locked' : 'preview')
      write(
        edit(s, id, !!clip, e, removedBand !== undefined ? { effect: f.id, index: removedBand } : undefined),
        revision,
        live
      )
    })
  }
  function change(next: Effect, live = false, removedBand?: number) {
    save(
      effects.map((x) => (x === f ? next : x)),
      live,
      removedBand
    )
  }
  function add(chain: Effect[], name: string) {
    if (plan || progress >= 0) return
    if (scope === 'one' && policy === 'preserve' && chain.length === 1 && !chain[0].presetId) {
      save([...effects, ...chain])
      choose(effects.length)
    } else void batch(chain, name)
  }
  async function batch(chain: Effect[], name: string, task: 'apply' | 'analyze' | 'enhance' = 'apply') {
    const chosen =
      scope === 'clips'
        ? clips.filter((x) => sel.clipIds.includes(x.id))
        : scope === 'all'
          ? clips
          : scope.startsWith('role/')
            ? s.tracks
                .filter((t) => t.kind === 'audio' && roleOf(t) === scope.slice(5))
                .flatMap((t) => t.clips.filter(isSound))
            : scope === 'one' && clip
              ? [clip]
              : []
    const channelIds =
      scope === 'one' && !clip
        ? [c.id]
        : scope === 'tracks'
          ? b.channels
              .filter((x) => x.type === 'track' && (sel.trackIds.includes(x.id) || ids.includes(x.id)))
              .map((x) => x.id)
          : scope === 'buses'
            ? b.channels.filter((x) => x.type !== 'track' && ids.includes(x.id)).map((x) => x.id)
            : []
    const key = ++run.current
    const clipIds: string[] = []
    for (let i = 0; i < chosen.length; i++) {
      if (i % 16 === 0) {
        percent(Math.round((i / chosen.length) * 100))
        await new Promise((r) => setTimeout(r, 12))
        if (key !== run.current) return
      }
      clipIds.push(chosen[i].id)
    }
    const separate: { id: string; analysis: Analysis; effects: Effect[] }[] = []
    if (task === 'analyze' || (task === 'enhance' && scope !== 'one')) {
      const targets = [...clipIds, ...channelIds]
      const rows: { name: string; data: Analysis }[] = []
      if (!targets.length) {
        percent(-1)
        return fail()
      }
      batchToken.current = crypto.randomUUID()
      for (const [i, ident] of targets.entries()) {
        percent(Math.floor((100 * i) / targets.length))
        const clip = chosen.find((v) => v.id === ident)
        const span = clip ? bounds(clip, settings) : undefined
        const at = span?.start ?? Math.round(hz * start)
        const count = Math.max(1, Math.min(span?.length ?? hz * duration, Math.round(hz * duration)))
        const { items } = inputs(project, clip ? at : at - 32 * hz, clip ? count : count + 33 * hz)
        const q = await send({
          op: 'fxInput',
          token: batchToken.current,
          settings,
          board: b,
          channel: clip?.trackId ?? ident,
          clip: clip?.id,
          start: at,
          count: Math.round(count),
          items: clip ? items.filter((x) => x.clip.id === ident) : items,
          summarize: true
        })
        if (key !== run.current) return
        if (!q.analysis) {
          percent(-1)
          return fail()
        }
        rows.push({
          name: clip
            ? clip.name + ' @ ' + clip.startFrame + 'f'
            : (b.channels.find((x) => x.id === ident)?.name ?? ident),
          data: q.analysis
        })
        separate.push({ id: ident, analysis: q.analysis, effects: enhance(q.analysis, mode, intensity) })
      }
      report(rows)
      if (task === 'analyze') {
        percent(-1)
        return
      }
    }
    percent(-1)
    safe(() => {
      const p = createAudioEffectPlan(s, revision, {
        clipIds,
        channelIds,
        effects: chain,
        policy,
        name,
        hz,
        analysis: result?.analysis,
        separate: separate.length ? separate : undefined
      })
      if (!p.validationResult) throw Error(p.conflicts.length ? 'conflict' : 'missing')
      write(previewAudioEffectPlan(p, s, revision), revision, true)
      review(p)
      choose(policy === 'replace' ? 0 : effects.length)
    })
  }
  useEffect(() => {
    if (audition.mode && source && result && source.pcm.length === result.data.length)
      audition.play(audition.mode, source, result, f, true)
  }, [result])
  useEffect(
    () =>
      program.use.subscribe((q, p) => {
        if (q.playing && !p.playing) audition.stop()
      }),
    []
  )
  const move = (n: number) => {
    const a = effects.slice()
    a.splice(indexNow, 1)
    a.splice(indexNow + n, 0, f)
    save(a)
    choose(indexNow + n)
  }
  const editor = { f, hz, band: selectedBand, select, change }
  useEffect(() => {
    set({ watch: { id: f?.id ?? 'master', owner: id } })
    return () => set({ watch: undefined })
  }, [id, f?.id])
  const metric = result?.meters.get(f?.id)
  const total = frameToSample(contentLength(s), settings.frameRate, hz) / hz
  const locked = !!plan || c.locked || progress >= 0
  return (
    <div className={css.space}>
      <div className={css.top}>
        <select
          aria-label={l(...ui55.fx.uiFxTarget)}
          value={id}
          onChange={(e) => {
            reset()
            aim(e.target.value)
          }}
        >
          {b.channels.map((x) => (
            <option key={x.id} value={x.id}>
              {x.id} · {nameOf(x, l)}
            </option>
          ))}
          <optgroup label={l(...ui55.common.uiClips)}>
            {clips.map((x) => (
              <option key={x.id} value={x.id}>
                {x.trackId} · {x.name} @ {x.startFrame}f
              </option>
            ))}
          </optgroup>
        </select>
        <span>{l(...ui55.fx.uiApplyTo)}</span>
        <select value={scope} onChange={(e) => targetGroup(e.target.value)}>
          {['one', 'clips', 'tracks', 'buses', 'all'].map((x, i) => (
            <option key={x} value={x}>
              {l(
                ['Current', 'Selected clips', 'Selected tracks', 'Selected buses', 'All clips'][i],
                ['현재 대상', '선택 클립', '선택 트랙', '선택 버스', '모든 클립'][i]
              )}
            </option>
          ))}
          {roles.map((x, i) => (
            <option value={'role/' + x} key={x}>
              {l(
                'Role · ' + x,
                '역할 · ' +
                  [
                    '내레이션',
                    '음악',
                    '효과음',
                    '환경음',
                    '대사',
                    '인터뷰',
                    '보이스오버',
                    '폴리',
                    '디자인',
                    '이펙트',
                    '사용자'
                  ][i]
              )}
            </option>
          ))}
        </select>
        <select value={policy} onChange={(e) => how(e.target.value as Policy)}>
          {policies.map((x, i) => (
            <option key={x} value={x}>
              {l(
                [
                  'Preserve manual',
                  'Append',
                  'Empty racks only',
                  'Replace generated',
                  'Replace all',
                  'Reset',
                  'Bypass'
                ][i],
                ['수동 효과 보호', '끝에 추가', '빈 랙만', '생성 효과만 교체', '모두 교체', '초기화', '우회'][
                  i
                ]
              )}
            </option>
          ))}
        </select>
        <button disabled={locked} onClick={() => void batch(effects, l(...ui55.fx.uiCurrentRack))}>
          {l(...ui55.fx.uiPreviewBatch)}
        </button>
        <button disabled={locked || !ready} onClick={() => void batch([], '', 'analyze')}>
          {l(...ui55.fx.uiAnalyzeBatch)}
        </button>
        {progress >= 0 && (
          <>
            <progress value={progress} max={100} />
            <button onClick={reset}>{l(...ui55.common.uiCancel)}</button>
          </>
        )}
      </div>
      <Library
        effects={effects}
        f={f}
        custom={s.fxPresets ?? []}
        save={(fxPresets) => safe(() => write({ ...s, fxPresets }, revision))}
        add={add}
        fail={fail}
      />
      <div className={css.middle}>
        {reports.length > 0 && (
          <details className={css.plan}>
            <summary>
              {l(...ui55.common.uiAnalysis)} · {reports.length}
            </summary>
            {reports.map(({ name, data }, i) => (
              <p key={i}>
                {name} · Peak {data.peak.toFixed(1)} · RMS {data.rms.toFixed(1)} · {l(...ui55.common.uiNoise)}{' '}
                {data.noise.toFixed(1)} dB · {l(...ui55.fx.uiClips)} {data.clips}
              </p>
            ))}
          </details>
        )}
        {plan && (
          <div className={css.plan}>
            <div className={css.row}>
              <b>
                {plan.selectedPreset} × {plan.generatedEffectChains.length}
              </b>
              <button
                onClick={() =>
                  safe(() => {
                    write(applyAudioEffectPlan(plan, s, revision), revision)
                    review(null)
                  })
                }
              >
                {l(...ui55.fx.uiApplyFX)}
              </button>
              <button onClick={reset}>{l(...ui55.fx.uiCancelPreview)}</button>
            </div>
            <details>
              <summary>
                {l(...ui55.fx.uiReviewChanges)} · {plan.warnings.length} {l(...ui55.fx.uiSkipped)}
              </summary>
              {plan.parameterChanges.map((v, i) => (
                <p key={i}>
                  {plan.generatedEffectChains[i].id} · {v} · Δ {plan.latencyChanges[i]} smp
                </p>
              ))}
            </details>
          </div>
        )}
        <div className={css.row}>
          <select
            value={mode}
            aria-label={l(...ui55.fx.uiVoiceMode)}
            onChange={(e) => voice(+e.target.value)}
          >
            {modes.map((v, i) => (
              <option value={i} key={v}>
                {v}
              </option>
            ))}
          </select>
          <select
            value={[0.25, 0.5, 1, 1.5].includes(intensity) ? intensity : 0}
            onChange={(e) => strength(+e.target.value || 1.1)}
          >
            {[0.25, 0.5, 1, 1.5, 0].map((v, i) => (
              <option key={i} value={v}>
                {l(
                  ['Minimal', 'Subtle', 'Normal', 'Strong', 'Custom'][i],
                  ['최소', '약하게', '보통', '강하게', '사용자'][i]
                )}
              </option>
            ))}
          </select>
          <NumberField
            value={intensity}
            min={0.1}
            max={2}
            label={l(...ui55.common.uiStrength)}
            on={strength}
          />
          <button
            disabled={locked || !result || !source || (scope === 'one' && result.analysis.peak < -75)}
            onClick={() =>
              result && void batch(enhance(result.analysis, mode, intensity), modes[mode], 'enhance')
            }
          >
            <AudioLines size={14} />
            {l(...ui55.fx.uiEnhanceVoice)}
          </button>
        </div>
        <div className={css.flow}>
          {effects.length === 0 && <span>{l(...ui55.fx.uiAddAProcessorFromTheLibrary)}</span>}
          {effects.map((x, i) => (
            <button
              key={x.id}
              data-family={x.type === 'limiter' ? 'limit' : isAdvanced(x.type) ? category(x.type) : ''}
              aria-pressed={i === indexNow}
              onClick={() => choose(i)}
              style={{ opacity: x.bypass || !x.enabled ? 0.5 : 1 }}
            >
              {i + 1} · {title(x.type, l)}
              <ChevronRight size={11} />
            </button>
          ))}
        </div>
        <div className={css.row}>
          <button aria-pressed={!plot} onClick={() => view(false)}>
            {l(...ui55.fx.uiProcessor)}
          </button>
          <button aria-pressed={plot} onClick={() => view(true)}>
            {l(...ui55.fx.uiSpectrum)}
          </button>
          <span>{l(...ui55.fx.uiInputWindow)}</span>
          <NumberField label={l(...ui55.common.uiStart)} value={start} min={0} max={total} on={from} />s
          <NumberField label={l(...ui55.common.uiDuration)} value={duration} min={0.01} max={8} on={length} />
          s
          <button
            aria-label={uiText55('aPoint')}
            onClick={() => from(frameToSample(program.get().frame, settings.frameRate, hz) / hz)}
          >
            ↦
          </button>
          <button disabled={busy || !ready} onClick={() => void inspect()}>
            {busy ? '…' : l(...ui55.common.uiAnalyze)}
          </button>
        </div>
        <div className={css.screen}>
          {plot ||
          !f ||
          !isAdvanced(f.type) ||
          (![0, 3].includes(category(f.type)) && f.type !== 'compressor') ? (
            source && result ? (
              <Display source={source} result={result} />
            ) : (
              <p>
                {error
                  ? l(...ui55.common.uiAnalysisFailed)
                  : source || busy
                    ? l(...ui55.common.uiAnalyzing)
                    : l(...ui55.fx.uiChooseAudioToAnalyze)}
              </p>
            )
          ) : f.type === 'compressor' ? (
            <DynamicsCurve f={f} history={result?.history.get(f.id)} />
          ) : (
            <>
              <Response {...editor} before={source?.pcm} after={result?.data} />
              {(f.type === 'graphic10' || f.type === 'graphic31') && <Graphic {...editor} />}
            </>
          )}
        </div>
        {source && (
          <>
            <div className={css.row}>
              <small>
                {(source.at / hz).toFixed(3)} – {((source.at + source.pcm.length / 2) / hz).toFixed(3)} s ·{' '}
                {l(...ui55.fx.uiDragToSelectNoiseOrSpeech)}
              </small>
            </div>
            <Wave
              marks={metric?.eventsAt}
              data={source}
              choose={(a, b) => {
                const left = Math.floor(a),
                  right = Math.ceil(b)
                load({ ...source, pcm: source.pcm.slice(left * 2, right * 2), at: source.at + left })
                from((source.at + left) / hz)
                length((right - left) / hz)
              }}
            />
            {result && (
              <>
                <div className={css.row}>
                  {['A', 'B', 'Match', 'Diff', ...(f?.type === 'deEsser' ? ['Band'] : [])].map((k, i) => (
                    <button
                      key={k}
                      aria-pressed={audition.mode === k}
                      onClick={() => audition.play(k, source, result, f)}
                    >
                      {l(
                        [
                          'A · Input',
                          'B · Output',
                          result.inputLUFS !== null && result.outputLUFS !== null
                            ? 'Match LUFS'
                            : 'Match RMS',
                          'Difference',
                          'Detector'
                        ][i],
                        [
                          'A · 입력',
                          'B · 출력',
                          result.inputLUFS !== null && result.outputLUFS !== null ? 'LUFS 맞춤' : 'RMS 맞춤',
                          '제거 신호',
                          '검출 대역'
                        ][i]
                      )}
                    </button>
                  ))}
                  <button aria-label={uiText55('aStop')} onClick={audition.stop}>
                    ■
                  </button>
                </div>
                <div className={css.stats}>
                  <span>
                    Peak {result.analysis.peak.toFixed(1)} → {result.after.peak.toFixed(1)} dB
                  </span>
                  {result.inputLUFS !== null && result.outputLUFS !== null && (
                    <span>
                      {result.inputLUFS.toFixed(1)} → {result.outputLUFS.toFixed(1)} LUFS
                    </span>
                  )}
                  <span>
                    RMS {result.analysis.rms.toFixed(1)} → {result.after.rms.toFixed(1)} dB
                  </span>
                  <span>
                    {l(...ui55.fx.uiNoiseP10)} {result.analysis.noise.toFixed(1)} dB
                  </span>
                </div>
                <details>
                  <summary>{l(...ui55.common.uiSignalAnalysis)}</summary>
                  <div className={css.stats}>
                    {Object.entries(result.analysis).map(([k, v], i) => (
                      <span key={k}>
                        {l(
                          k,
                          [
                            '피크',
                            'RMS',
                            '좌우 차이',
                            '클리핑',
                            '무음 비율',
                            '잡음',
                            '다이내믹 범위',
                            '저역',
                            '중역',
                            '치찰음 대역',
                            '고역',
                            '험 후보 Hz',
                            '신뢰도'
                          ][i]
                        )}{' '}
                        {v.toFixed(2)}
                      </span>
                    ))}
                  </div>
                </details>
              </>
            )}
          </>
        )}
        {error && <p role="alert">{l(...ui55.common.uiAnalysisFailed)}</p>}
        <Scrubber />
      </div>
      <div className={css.side}>
        <div className={css.row}>
          <b>{f ? title(f.type, l) : l(...ui55.common.uiInspector)}</b>
          <small>{effects.length} / 8</small>
          <button
            disabled={!copied || locked}
            title={l(...ui55.common.uiPaste)}
            onClick={() => copied && save([...effects, { ...copied, id: crypto.randomUUID() }])}
          >
            <Clipboard size={13} />
          </button>
        </div>
        {c.type === 'return' && <small>{l(...ui55.fx.uiUse100WetToAvoidSumming)}</small>}
        {f && (
          <>
            <small>{description(f.type, l)}</small>
            <fieldset disabled={locked}>
              <div className={css.row}>
                <button
                  aria-label={uiText55('aToggle')}
                  aria-pressed={f.enabled}
                  onClick={() => change({ ...f, enabled: !f.enabled })}
                >
                  <Power size={13} />
                </button>
                <button aria-pressed={f.bypass} onClick={() => change({ ...f, bypass: !f.bypass })}>
                  {l(...ui55.common.uiBypass)}
                </button>
                <button aria-label={uiText55('aPrevious')} disabled={!indexNow} onClick={() => move(-1)}>
                  ←
                </button>
                <button
                  aria-label={uiText55('aNext')}
                  disabled={indexNow >= effects.length - 1}
                  onClick={() => move(1)}
                >
                  →
                </button>
                <button
                  title={l(...ui55.common.uiReset)}
                  onClick={() => {
                    change({ ...makeEffect(f.type), id: f.id })
                    select(0)
                  }}
                >
                  <Undo2 size={13} />
                </button>
                <button title={l(...ui55.common.uiCopy)} onClick={() => set({ fx: f })}>
                  <Copy size={13} />
                </button>
                <button
                  title={l(...ui55.common.uiDuplicate)}
                  onClick={() => save([...effects, { ...f, id: crypto.randomUUID() }])}
                >
                  <PencilLine size={13} />
                </button>
                <button
                  title={l(...ui55.common.uiRemove2)}
                  onClick={() => save(effects.filter((x) => x !== f))}
                >
                  <Trash2 size={13} />
                </button>
              </div>
              <Inspector
                {...editor}
                fail={fail}
                channel={c}
                solo={solo}
                toggle={() => isolate(!solo)}
                result={result}
                source={source}
                automate={
                  clip
                    ? undefined
                    : (key) => {
                        set({
                          ids: [c.id],
                          path: key === 'value' ? 'fx/' + f.id : effectPath(f.id, key),
                          tab: 'auto'
                        })
                        close()
                      }
                }
              />
            </fieldset>
            <EffectsMeter owner={id} id={f.id} sample={metric} />
            <small>
              {l(...ui55.fx.uiPreviewExport)} · {hz} Hz ·{' '}
              {['reduce', 'convolution'].includes(f.type) || f.truePeak
                ? l(...ui55.fx.uiHighCPU)
                : l(...ui55.fx.uiRealtimeDSP)}
            </small>
          </>
        )}
        <div className={css.monitor}>
          <Monitor />
        </div>
      </div>
    </div>
  )
}

function EffectsMeter({
  owner,
  id,
  sample
}: {
  owner: string
  id: string
  sample?: import('../../../shared/fx/engine').Monitor
}) {
  const l = useLabel()
  const watch = useAudio((s) => s.meters?.watch)
  const live = watch?.owner === owner && watch.id === id
  const metric = live ? watch.metric : sample
  if (!metric) return null
  const state = (
    { Open: '열림', Closed: '닫힘', Closing: '닫는 중', Hold: '유지' } as Record<string, string>
  )[metric.status]
  return (
    <div className={css.meters} data-fx-meter={live ? 'live' : 'selection'}>
      <small>
        {live ? l(...ui55.common.uiTimeline) : l(...ui55.fx.uiSelection)} · {l(metric.status, state ?? '')}{' '}
        {metric.events ? l(...ui55.fx.uiEvents) + ' ' + metric.events : ''}
      </small>
      {[db(metric.input), db(metric.output), metric.gr].map((v, i) => (
        <label key={i}>
          {['IN', 'OUT', 'GR'][i]}
          <meter
            min={0}
            max={i === 2 ? 40 : 72}
            value={Math.min(i === 2 ? 40 : 72, Math.max(0, i === 2 ? v : v + 72))}
          />
          {v.toFixed(1)} dB
        </label>
      ))}
    </div>
  )
}
