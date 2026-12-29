import { ui55 } from '../i18n/labels'
import { useEffect, useMemo, useState } from 'react'
import { AudioLines, X, Sparkles, Headphones } from 'lucide-react'
import { active, sequenceSettings } from '../../../shared/project'
import { frameToSample, sampleToFrame } from '../../../shared/audio/clock'
import { boardFor } from '../../../shared/mixer/board'
import {
  config,
  revision,
  mediaRevision,
  type Timestamps,
  type AudioAutomationPlan as Plan
} from '../../../shared/duck/model'
import { applyAudioAutomationPlan } from '../../../shared/duck/plan'
import { initialRoles, names, preset, productionName, productionDuck } from '../../../shared/duck/presets'
import { live, type ReductionMeter } from '../../../shared/duck/runtime'
import { useProjectStore } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { program } from '../preview/transport'
import { send, useAudio } from '../audio/playback'
import { run, Compare, close, commit } from './state'
import { Controls, presetNames } from './Controls'
import { Curve } from './Curve'
import { Report } from './Report'
import css from './Panel.module.css'
export function Panel() {
  const project = useProjectStore((s) => s.project),
    seq = active(project),
    l = useLabel(),
    k = sequenceSettings(project)
  const roles = useMemo(() => initialRoles(boardFor(seq)), [seq])
  const initial = () =>
    seq.autoMix?.config ?? seq.autoProfiles?.find((a) => a.primary)?.config ?? productionDuck(roles)
  const [c, configure] = useState(initial),
    [advanced, expand] = useState(false),
    [draft, set] = useState<Plan>(),
    [dirty, mark] = useState(false)
  const [token] = useState(() => crypto.randomUUID()),
    [compare] = useState(() => new Compare()),
    [busy, wait] = useState(false),
    [progress, percent] = useState(0),
    [error, message] = useState('')
  const [time, move] = useState(-1),
    [meters, show] = useState<ReductionMeter[]>([]),
    [after, change] = useState(true),
    [equal, match] = useState(false),
    [mode, solo] = useState('full'),
    [track, choose] = useState(''),
    [imported, stamp] = useState<Timestamps>([])
  const frame = program.use((s) => s.frame),
    normal = useAudio((s) => s.meters?.duck),
    p = draft ?? seq.autoMix
  const focus = p?.targetTrackIds.includes(track) ? track : (p?.targetTrackIds[0] ?? '')
  const n = time < 0 ? frameToSample(frame, k.frameRate, k.sampleRate) : time
  const current = useMemo(() => revision(seq), [seq]),
    stale =
      p && (p.sourceRevision !== current || (!!p.mediaRevision && p.mediaRevision !== mediaRevision(project)))
  const jump = (x: number) => program.seek(Math.round(sampleToFrame(x, k.frameRate, k.sampleRate)))
  const meter = (time < 0 ? normal : meters)?.find((m) => m.id === focus)
  const fail = (e: unknown) => {
    const s = e instanceof Error ? e.message : String(e)
    message(
      s === 'source'
        ? l(...ui55.duck.uiChooseAVoiceOrUseSubtitle)
        : s === 'stale' || s === 'staleAutoMix'
          ? l(...ui55.duck.uiTimelineChangedAnalyzeAgain)
          : s === 'duplicate' || s === 'cycle'
            ? l(...ui55.duck.uiCheckBusDuplicationOrRoutingCycle)
            : l(...ui55.duck.uiCheckSourcesRoutesAndParameterRanges) + ' · ' + s.slice(0, 80)
    )
  }
  function stop() {
    compare.stop()
    move(-1)
    show([])
  }
  useEffect(() => {
    const off = window.studio?.onDuck((d) => {
      if (d.token === token) percent(d.progress)
    })
    return () => {
      off?.()
      void send({ op: 'cancel', token })
      compare.stop()
    }
  }, [])
  useEffect(() => {
    if (!draft && !dirty) configure(initial())
  }, [seq.autoMix])
  function update(next: Partial<typeof c>) {
    stop()
    configure({ ...c, ...next })
    mark(true)
    message('')
  }
  function reset() {
    stop()
    set(undefined)
    mark(false)
    configure(initial())
    message('')
  }
  async function analyze(convert = false, range?: [number, number], fresh = false) {
    stop()
    program.pause()
    message('')
    percent(0)
    wait(true)
    try {
      const cfg = config.parse({ ...c, roles: roles.map((r) => c.roles.find((x) => x.id === r.id) ?? r) })
      const next = await run(project, cfg, fresh ? undefined : p, imported, token, convert, range)
      set(next)
      mark(false)
      configure(next.config)
    } catch (e) {
      fail(e)
    } finally {
      wait(false)
    }
  }
  async function play() {
    if (!p) return
    if (time >= 0) {
      stop()
      return
    }
    message('')
    wait(true)
    percent(0)
    change(true)
    try {
      await compare.play(
        project,
        p,
        mode,
        token,
        focus,
        (n, m) => {
          move(n)
          show(m)
        },
        stop
      )
      compare.switch(true, equal)
    } catch (e) {
      stop()
      fail(e)
    } finally {
      wait(false)
    }
  }
  const apply = (next: Plan | undefined) => {
    try {
      stop()
      commit(next ? applyAudioAutomationPlan(next, seq) : { ...seq, autoMix: undefined })
      set(undefined)
      mark(false)
      message('')
    } catch (e) {
      fail(e)
    }
  }
  return (
    <section className={css.panel} data-testid="duck-panel">
      <header>
        <AudioLines size={18} />
        <strong>{l(...ui55.common.uiAutoMix)}</strong>
        <select
          disabled={busy}
          value={c.id}
          onChange={(a) =>
            update({
              ...(a.target.value === productionName
                ? productionDuck(c.roles)
                : preset(c.roles, names.indexOf(a.target.value))),
              overrides: c.overrides
            })
          }
        >
          <option value={productionName}>{l(productionName, '제작용 내레이션')}</option>
          {names.map((v, i) => (
            <option key={v} value={v}>
              {l(v, presetNames[i])}
            </option>
          ))}
        </select>
        <button onClick={() => expand(!advanced)} aria-pressed={advanced}>
          {advanced ? l(...ui55.common.uiBasic) : l(...ui55.common.uiAdvanced)}
        </button>
        <button data-primary="" data-testid="auto-analyze" disabled={busy} onClick={() => void analyze()}>
          <Sparkles size={14} />
          {l(...ui55.duck.uiAnalyzeMix)}
        </button>
        {busy ? (
          <>
            <progress value={progress} max={100} />
            <button
              onClick={() => {
                stop()
                void send({ op: 'cancel', token })
                wait(false)
              }}
            >
              {l(...ui55.common.uiCancel)}
            </button>
          </>
        ) : (
          <>
            <button data-testid="auto-apply" disabled={!draft || stale || dirty} onClick={() => apply(draft)}>
              {l(...ui55.common.uiApply)}
            </button>
            <button onClick={reset}>{l(...ui55.duck.uiDiscardDraft)}</button>
            {seq.autoMix && (
              <>
                <button
                  onClick={() => {
                    reset()
                    commit({
                      ...seq,
                      autoMix: {
                        ...seq.autoMix!,
                        config: { ...seq.autoMix!.config, enabled: !seq.autoMix!.config.enabled }
                      }
                    })
                  }}
                >
                  {seq.autoMix.config.enabled ? l(...ui55.common.uiBypass) : l(...ui55.common.uiEnable)}
                </button>
                <button onClick={() => apply(undefined)}>{l(...ui55.duck.uiRemoveAutomation)}</button>
              </>
            )}
          </>
        )}
        <button aria-label={l(...ui55.duck.uiCloseAutoMix)} onClick={close}>
          <X size={16} />
        </button>
      </header>
      {(error || stale || dirty) && (
        <aside role="status">
          {error ||
            (stale
              ? l(...ui55.duck.uiTimelineChangedReanalyzeBeforeExport)
              : l(...ui55.duck.uiSettingsChangedAnalyzeToRefreshThe))}
        </aside>
      )}
      <div className={css.body}>
        <div>
          <Controls seq={seq} c={c} advanced={advanced} change={update} fail={fail} />
          {advanced && (
            <>
              <button
                onClick={async () => {
                  const v = await send({ op: 'timestamps' })
                  if (v.timestamps) {
                    stamp(v.timestamps)
                    update({ detectionMode: 'timestamps' })
                  }
                  if (v.error) fail(v.error)
                }}
              >
                {l(...ui55.duck.uiImportTimestamps)}
              </button>
              <button onClick={() => void analyze(false, undefined, true)} disabled={busy}>
                {l(...ui55.duck.uiResetReanalyze)}
              </button>
            </>
          )}
        </div>
        <div>
          {!p ? (
            <div className={css.empty}>
              <AudioLines size={45} />
              <h3>{l(...ui55.duck.uiAnalyzeTheTimeline)}</h3>
              {l(...ui55.duck.uiCheckTheVoiceAndBackgroundTracks)}
            </div>
          ) : (
            <>
              <div data-line="">
                <b>
                  {draft
                    ? l(...ui55.common.uiDraft)
                    : p.config.enabled
                      ? l(...ui55.common.uiApplied)
                      : l(...ui55.duck.uiBypassed)}
                </b>
                <select
                  value={mode}
                  onChange={(a) => {
                    stop()
                    solo(a.target.value)
                  }}
                >
                  {['full', 'duck', 'voice', 'music', 'ambient', 'effects', 'listen'].map((v, i) => (
                    <option value={v} key={v}>
                      {l(
                        [
                          'Full mix',
                          'Ducking only',
                          'Voice',
                          'Music',
                          'Ambient',
                          'Effects',
                          'Sidechain listen'
                        ][i],
                        ['전체', '더킹만', '음성', '음악', '환경음', '효과음', '검출 신호'][i]
                      )}
                    </option>
                  ))}
                </select>
                <button
                  data-testid="auto-preview"
                  disabled={busy || dirty || stale}
                  onClick={() => void play()}
                >
                  <Headphones size={14} />
                  {time >= 0 ? l(...ui55.common.uiStop2) : l(...ui55.duck.uiPreview10s)}
                </button>
                {[false, true].map((v) => (
                  <button
                    key={String(v)}
                    aria-pressed={after === v}
                    disabled={time < 0}
                    onClick={() => {
                      change(v)
                      compare.switch(v, equal)
                    }}
                  >
                    {v ? l(...ui55.duck.uiBAuto) : l(...ui55.duck.uiAOriginal)}
                  </button>
                ))}
                <label>
                  <input
                    type="checkbox"
                    checked={equal}
                    onChange={() => {
                      match(!equal)
                      compare.switch(after, !equal)
                    }}
                  />
                  {l(...ui55.duck.uiMatchRMS)}
                </label>
              </div>
              <Curve
                p={p}
                set={(v) => {
                  stop()
                  set(v)
                }}
                n={n}
                jump={jump}
                focus={focus}
                choose={choose}
                scan={(range) => void analyze(false, range)}
              />
              {advanced && (
                <div data-line="">
                  {live(p) && (
                    <button disabled={busy} onClick={() => void analyze(true)}>
                      {l(...ui55.duck.uiPrintSidechainToPoints)}
                    </button>
                  )}
                  <button
                    disabled={
                      live(p) ||
                      p.config.selective !== 'full' ||
                      !!p.generatedEnvelopes.find((e) => !e.enabled && p.config.automationPolicy === 'manual')
                    }
                    onClick={() => {
                      const v = { ...p.config, automationPolicy: 'manual' as const }
                      configure(v)
                      set({
                        ...p,
                        config: v,
                        generatedEnvelopes: p.generatedEnvelopes.map((a) => ({
                          ...a,
                          points: a.points.map((x) => ({ ...x, manual: true }))
                        }))
                      })
                    }}
                  >
                    {l(...ui55.duck.uiConvertToMixerLaneOnApply)}
                  </button>
                  <button
                    disabled={live(p)}
                    onClick={() => update({ automationPolicy: 'regenerate', mode: 'offline' })}
                  >
                    {l(...ui55.duck.uiRegenerateOnAnalysis)}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
        <div>
          <strong>
            {l(...ui55.duck.uiGainReduction)} · {focus}
          </strong>
          <h2>{meter && after ? '−' + meter.current.toFixed(1) : '—'} dB</h2>
          <div className={css.meter}>
            <i style={{ width: Math.min(100, (100 * (after ? (meter?.current ?? 0) : 0)) / 36) + '%' }} />
          </div>
          <small>0　3　6　9　12　18　24　36</small>
          {meter && after && (
            <p>
              {l(...ui55.duck.uiInOutKey)} {meter.input.toFixed(1)} / {meter.output.toFixed(1)} /{' '}
              {meter.side.toFixed(1)} dB
              <br />
              {l(...ui55.duck.uiMaxMeanRecovery)} {meter.max.toFixed(1)} / {meter.average.toFixed(1)} /{' '}
              {Math.round(meter.recovery * 100)}%
            </p>
          )}
          {p && <Report p={p} set={set} jump={jump} fail={fail} />}
        </div>
      </div>
    </section>
  )
}
