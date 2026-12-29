import { useT as useLocaleText } from '../i18n'
import { format as format55 } from '../i18n/runtime'
import { ui55 } from '../i18n/labels'
import { autoKeys, effectPath } from '../../../shared/fx/model'
import { envelope } from '../../../shared/audio/dsp'
import { useEffect, useState, useRef } from 'react'
import { active, contentLength, sequenceSettings } from '../../../shared/project'
import { frameToSample } from '../../../shared/audio/clock'
import { interpolations } from '../../../shared/audio/model'
import { limits, modes, stages, type Dot, type Snapshot, type Stage } from '../../../shared/mixer/schema'
import { dot, putLane, valueOf, simplify } from '../../../shared/mixer/automation'
import {
  labels,
  koLabels,
  preset,
  policies,
  saveSnapshot,
  restore,
  type Policy
} from '../../../shared/mixer/plan'
import { useProjectStore } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { program } from '../preview/transport'
import { useAudio, inputs, send } from '../audio/playback'
import { base, commit, arm, safe, patch, review, adjust } from './actions'
import { get, set, useMixer, neutral } from './session'
import { db, NumberField, Param, type Props } from './Strip'
import css from './Mixer.module.css'
export function MonitorTools({ b, c }: Props) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    p = useProjectStore((s) => s.project),
    revision = useProjectStore((s) => s.revision)
  const { stage, monitor: m, loud, reportRevision, range, decay, hold, deviceError } = useMixer()
  const [devices, list] = useState<MediaDeviceInfo[]>([]),
    [job, run] = useState('')
  const level = useAudio((s) => s.meters?.channels?.[c.id])
  const start = useAudio((s) => s.startMs),
    underruns = useAudio((s) => s.underruns),
    rate = useAudio((s) => s.deviceRate)
  const update = (v: Partial<typeof m>) => set({ monitor: { ...m, ...v } })
  const has = typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype
  useEffect(() => {
    const refresh = () =>
      void navigator.mediaDevices
        ?.enumerateDevices()
        .then((d) => list(d.filter((x) => x.kind === 'audiooutput' && x.deviceId)))
        .catch(() => set({ deviceError: true }))
    refresh()
    navigator.mediaDevices?.addEventListener('devicechange', refresh)
    return () => navigator.mediaDevices?.removeEventListener('devicechange', refresh)
  }, [])
  const tokenRef = useRef('')
  useEffect(
    () => () => {
      if (tokenRef.current) void send({ op: 'cancel', token: tokenRef.current })
    },
    []
  )
  const analyze = async () => {
    if (job) {
      await send({ op: 'cancel', token: job })
      return
    }
    const settings = sequenceSettings(p),
      count = frameToSample(contentLength(active(p)), settings.frameRate, settings.sampleRate)
    if (count <= 0) {
      set({ error: 'analysis' })
      return
    }
    const token = crypto.randomUUID()
    tokenRef.current = token
    run(token)
    const result = await send({
      op: 'loudness',
      token,
      start: 0,
      count,
      settings,
      items: inputs(p, 0, count).items,
      board: b
    })
    tokenRef.current = ''
    run('')
    if (result.loud)
      set({ loud: result.loud, reportSequence: active(p).id, reportRevision: revision, error: '' })
    else if (!result.cancelled) set({ error: 'analysis' })
  }
  const sig = (v?: number | null) => (v == null ? '—' : v.toFixed(2))
  return (
    <>
      <strong>
        {l(...ui55.mixer.uiMonitorOnly)} · {m.volume}%
      </strong>
      <input
        type="range"
        aria-label={l(...ui55.mixer.uiMonitorVolume)}
        value={m.volume}
        onChange={(e) => update({ volume: +e.target.value })}
      />
      <div>
        <button aria-pressed={m.mute} onClick={() => update({ mute: !m.mute })}>
          M
        </button>
        <button aria-pressed={m.dim} onClick={() => update({ dim: !m.dim })}>
          DIM −18
        </button>
        <button aria-label={uiText55('aReset')} onClick={() => set({ monitor: neutral, deviceError: false })}>
          ↺
        </button>
      </div>
      <div>
        {['stereo', 'mono', 'left', 'right'].map((mode, i) => (
          <button key={mode} aria-pressed={m.mode === mode} onClick={() => update({ mode })}>
            {l(['Stereo', 'Mono', 'L', 'R'][i], ['스테레오', '모노', 'L', 'R'][i])}
          </button>
        ))}
      </div>
      <select disabled={!has} value={m.sink} onChange={(e) => update({ sink: e.target.value })}>
        <option value="">{l(...ui55.mixer.uiSystemDefault)}</option>
        {devices.map((d, i) => (
          <option key={d.deviceId} value={d.deviceId}>
            {d.label || l(...ui55.mixer.uiOutput) + (i + 1)}
          </option>
        ))}
      </select>
      {deviceError && <small>{l(...ui55.mixer.uiDeviceUnavailableResetOutput)}</small>}
      <small>
        {rate} Hz · {start.toFixed(0)} ms · {l(...ui55.mixer.uiUnderruns)} {underruns}
      </small>
      <strong>
        {l(...ui55.mixer.uiLiveSignal)} · {c.name}
      </strong>
      <select value={stage} onChange={(e) => set({ stage: e.target.value as Stage })}>
        {stages.slice(0, 7).map((x, i) => (
          <option key={x} value={x}>
            {l(x, '입력 전,입력 후,효과 전,효과 후,페이더 전,페이더 후,팬 후'.split(',')[i])}
          </option>
        ))}
      </select>
      <small>{l(...ui55.mixer.uiMasterAlwaysShowsOutput)}</small>
      <div>
        Peak L/R　{db(level?.left ?? 0)} / {db(level?.right ?? 0)}
      </div>
      <div>
        RMS L/R　{db(level?.rmsL ?? 0)} / {db(level?.rmsR ?? 0)}
      </div>
      <label>
        {l(...ui55.mixer.uiCorrelation)} {sig(level?.correlation)}{' '}
        {level?.correlation != null && <meter min="-1" max="1" value={level.correlation} />}
      </label>
      <small>
        {l(...ui55.mixer.uiSide)} {sig(level?.width)} · Mono {sig(level?.monoLoss)} dB{' '}
        {(level?.monoLoss ?? 0) < -6 ? '⚠' : ''}
      </small>
      {(['range', 'hold', 'decay'] as const).map((k, i) => (
        <label key={k}>
          {l(['Range dB', 'Hold s', 'Decay dB/s'][i], ['범위 dB', '유지 초', '감쇠 dB/s'][i])}
          <NumberField
            label={k}
            min={[12, 0, 6][i]}
            max={[96, 60, 90][i]}
            value={[range, hold, decay][i]}
            on={(v) => set({ [k]: v })}
          />
        </label>
      ))}
      <hr />
      <strong>{l(...ui55.mixer.uiOfflineEntireMaster)}</strong>
      <label>
        {l(...ui55.mixer.uiTargetLUFS)}
        <NumberField
          label="LUFS"
          min={-60}
          max={0}
          value={b.target}
          on={(target) => commit({ ...b, target })}
        />
      </label>
      <div>
        {[-14, -16, -18, -20, -23].map((target) => (
          <button key={target} onClick={() => commit({ ...b, target })}>
            {target}
          </button>
        ))}
      </div>
      <button disabled={!!get().plan} onClick={() => void analyze()}>
        {job ? l(...ui55.common.uiCancelAnalysis) : l(...ui55.mixer.uiAnalyzeMaster)}
      </button>
      {loud && get().reportSequence === active(p).id && reportRevision === revision && (
        <>
          <div>Integrated　{sig(loud.integrated)} LUFS</div>
          <div>
            S / M　{sig(loud.short)} / {sig(loud.momentary)}
          </div>
          <div>
            LRA　{sig(loud.range)} LU · RMS {db(loud.rms ?? 0)}
          </div>
          <div>True peak　{sig(loud.truePeak)} dBTP</div>
          <div>Sample peak　{db(loud.peak ?? 0)} dBFS</div>
          {loud.integrated != null && <small>Δ {(loud.integrated - b.target).toFixed(1)} LU</small>}
          {(loud.truePeak ?? -120) >= 0 && (
            <button
              onClick={() => {
                const x = b.channels.find((c) => c.type === 'master')!
                patch(x, { inputGainDb: Math.max(-60, x.inputGainDb - loud.truePeak! - 1) })
              }}
            >
              ⚠ {l(...ui55.mixer.uiTrimMasterBy)} {(loud.truePeak! + 1).toFixed(1)} dB
            </button>
          )}
        </>
      )}
    </>
  )
}
export function Plans({ b: shown }: Props) {
  const l = useLabel(),
    ids = useMixer((s) => s.ids),
    [index, pick] = useState(6),
    [scope, where] = useState('all'),
    [policy, how] = useState<Policy>('faders')
  const b = get().plan ? base() : shown
  return (
    <>
      <strong>{l(...ui55.mixer.uiMixerPresets)} · 30</strong>
      <select value={index} onChange={(e) => pick(+e.target.value)}>
        {labels.map((v, i) => (
          <option key={v} value={i}>
            {i + 1} · {l(v, koLabels[i])}
          </option>
        ))}
      </select>
      <select value={scope} onChange={(e) => where(e.target.value)}>
        {['all', 'selected', 'tracks', 'bus'].map((v, i) => (
          <option key={v} value={v}>
            {l(
              ['Entire mixer', 'Selected', 'Selected tracks', 'Selected buses'][i],
              ['전체 믹서', '선택 채널', '선택 트랙', '선택 버스'][i]
            )}
          </option>
        ))}
        {b.groups.map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
      </select>
      <select value={policy} onChange={(e) => how(e.target.value as Policy)}>
        {policies.map((v, i) => (
          <option key={v} value={v}>
            {l(
              [
                'Preserve custom',
                'Replace settings',
                'Faders only',
                'Routing only',
                'Effects only',
                'Complete'
              ][i],
              ['기존 수정 유지', '선택 설정 교체', '페이더만', '경로만', '효과만', '전체 적용'][i]
            )}
          </option>
        ))}
      </select>
      <button
        onClick={() =>
          safe(() => {
            const targets =
              b.groups.find((g) => g.id === scope)?.members ??
              b.channels
                .filter(
                  (c) =>
                    scope === 'all' ||
                    (ids.includes(c.id) &&
                      (scope === 'selected' ||
                        (scope === 'tracks'
                          ? c.type === 'track'
                          : c.type !== 'track' && c.type !== 'master')))
                )
                .map((c) => c.id)
            if (!targets.length) throw Error('missing')
            review(preset(b, index, targets, policy), labels[index])
          })
        }
      >
        {l(...ui55.mixer.uiPreviewPreset)}
      </button>
      <small>{l(...ui55.mixer.uiStartingLevelsByRoleMeasureLUFS)}</small>
    </>
  )
}
export function Snapshots({ b }: Props) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    shots = useProjectStore((s) => active(s.project).mixer?.snapshots ?? empty)
  const [name, edit] = useState('Mix ' + (shots.length + 1)),
    [desc, describe] = useState(''),
    [include, check] = useState(true)
  const add = (s: Snapshot) => commit(b, [...shots, s])
  return (
    <>
      <input
        aria-label={l(...ui55.mixer.uiSnapshotName)}
        value={name}
        onChange={(e) => edit(e.target.value)}
      />
      <input
        placeholder={l(...ui55.common.uiDescription)}
        value={desc}
        onChange={(e) => describe(e.target.value)}
      />
      <label>
        <input type="checkbox" checked={include} onChange={() => check(!include)} />
        {l(...ui55.mixer.uiIncludeAutomation)}
      </label>
      <div>
        <button onClick={() => safe(() => add(saveSnapshot(b, name, include, desc)))}>
          {l(...ui55.mixer.uiSaveSnapshot)}
        </button>
        <button
          onClick={() =>
            void send({ op: 'snapshot' }).then((r) => {
              if (r.snapshot) add({ ...r.snapshot, id: crypto.randomUUID() })
              else if (r.error) set({ error: r.error })
            })
          }
        >
          {l(...ui55.common.uiImport)}
        </button>
      </div>
      {shots.map((s) => (
        <fieldset key={s.id}>
          <input
            defaultValue={s.name}
            onBlur={(e) => {
              const name = e.target.value
              if (name !== s.name)
                commit(
                  b,
                  shots.map((x) => (x === s ? { ...s, name } : x))
                )
            }}
          />
          <small>
            {s.description} {format55().dateTime(s.createdAt)}
          </small>
          <button onClick={() => safe(() => review(restore(base(), s), s.name))}>
            {l(...ui55.mixer.uiComparePreview)}
          </button>
          <div>
            <button
              aria-label={uiText55('aAdd')}
              onClick={() => add({ ...s, id: crypto.randomUUID(), name: s.name + ' 2' })}
            >
              ＋
            </button>
            <button
              onClick={() =>
                void send({ op: 'snapshot', value: s }).then((r) => {
                  if (r.error) set({ error: r.error })
                })
              }
            >
              {l(...ui55.common.uiExport)}
            </button>
            <button
              aria-label={uiText55('aRemove')}
              onClick={() =>
                commit(
                  b,
                  shots.filter((x) => x !== s)
                )
              }
            >
              ×
            </button>
          </div>
        </fieldset>
      ))}
    </>
  )
}
const empty: Snapshot[] = []
export function Lane({ c }: Props) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    p = useProjectStore((s) => s.project),
    settings = sequenceSettings(p),
    state = useMixer(),
    { armed, path } = state
  const paths = [
    'fader',
    'input',
    'pan',
    'balance',
    'width',
    'mute',
    ...c.sends.map((s) => 'send/' + s.id),
    ...c.inserts.flatMap((f) =>
      autoKeys(f).length ? autoKeys(f).map((k) => effectPath(f.id, k)) : ['fx/' + f.id]
    ),
    'duck'
  ]
  const key = paths.includes(path) ? path : 'fader'
  const lane = c.lanes.find((x) => x.path === key),
    points = lane?.points ?? [],
    hz = lane?.hz ?? settings.sampleRate
  const max = Math.max(1, frameToSample(contentLength(active(p)), settings.frameRate, hz))
  const frame = program.use((s) => s.frame),
    cursor = frameToSample(frame, settings.frameRate, hz)
  const [lo, hi] = limits(key, c),
    [id, select] = useState(''),
    [from, start] = useState(0),
    [to, end] = useState(max),
    [copy, save] = useState<Dot[]>([]),
    [draw, pencil] = useState(false)
  const [ghost, show] = useState<Dot[]>()
  const work = useRef<Dot[]>([]),
    selected = points.find((x) => x.id === id)
  const write = (data: Dot[]) => patch(c, putLane(c, key, hz, data))
  const update = (x: Partial<Dot>) => write(points.map((v) => (v === selected ? { ...v, ...x } : v)))
  const inside = (x: Dot) => x.sample >= from && x.sample <= to
  const read = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const n = Math.max(0, Math.min(max, Math.round(((e.clientX - r.left) * max) / r.width)))
    const v = Math.max(lo, Math.min(hi, hi - ((e.clientY - r.top) * (hi - lo)) / r.height))
    const d = dot(n, Math.round(v * 100) / 100)
    if (draw) work.current.push(d)
    else work.current = [{ ...(work.current[0] ?? d), sample: d.sample, valueDb: d.valueDb }]
    show([...work.current])
  }
  const plot = ghost
    ? [...points.filter((v) => v.id !== ghost[0].id), ...ghost].sort((a, b) => a.sample - b.sample)
    : points
  const x = (n: number) => (n * 260) / max,
    y = (v: number) => (120 * (hi - v)) / (hi - lo)
  return (
    <>
      <select
        disabled={armed}
        value={c.mode}
        onChange={(e) => patch(c, { mode: e.target.value as typeof c.mode })}
      >
        {modes.map((v, i) => (
          <option key={v} value={v}>
            {l(v, ['끔', '읽기', '쓰기', '터치', '래치'][i])}
          </option>
        ))}
      </select>
      <select
        disabled={armed}
        value={key}
        onChange={(e) => {
          set({ path: e.target.value })
          select('')
        }}
      >
        {paths.map((x, i) => (
          <option key={x} value={x}>
            {x === 'duck'
              ? l(...ui55.mixer.uiDuckingGain)
              : i < 6
                ? l(x, ['페이더', '입력', '팬', '밸런스', '폭', '음소거'][i])
                : i < 6 + c.sends.length
                  ? l(...ui55.mixer.uiSend2) + (c.sends[i - 6].slot + 1)
                  : 'FX ' +
                    c.inserts.find((f) => x === 'fx/' + f.id || x.startsWith('fx/' + f.id + ':'))?.type +
                    ' ' +
                    (x.split(':')[1] ?? '')}
          </option>
        ))}
      </select>
      <button
        aria-pressed={armed}
        disabled={!['write', 'touch', 'latch'].includes(c.mode)}
        onClick={() => arm(c, key)}
      >
        ● {armed ? l(...ui55.mixer.uiFinishTake) : l(...ui55.mixer.uiArmRecording)}
      </button>
      {key !== 'duck' && <Param c={c} path={key} label={l(...ui55.common.uiValue)} />}
      <input
        type="range"
        min={lo}
        max={hi}
        step={key === 'mute' ? 1 : 0.1}
        defaultValue={valueOf(c, key)}
        key={key}
        onChange={(e) => adjust(c, key, +e.target.value, false)}
        onPointerUp={(e) => adjust(c, key, +e.currentTarget.value, true)}
        onKeyUp={(e) => adjust(c, key, +e.currentTarget.value, true)}
      />
      <small>
        {l(...ui55.mixer.uiSequenceSamples)} · {cursor} / {max}
      </small>
      <svg
        className={css.lane}
        viewBox="0 0 260 120"
        preserveAspectRatio="none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          const target = points.find((x) => x.id === (e.target as SVGElement).dataset.point)
          work.current = target && !draw ? [target] : []
          if (target && !draw) select(target.id)
          else {
            read(e)
            select(work.current[0].id)
          }
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) read(e)
        }}
        onPointerUp={() => {
          if (ghost) write(plot)
          show(undefined)
        }}
        onPointerCancel={() => show(undefined)}
      >
        <rect width="260" height="120" fill="#10151d" />
        <polyline
          fill="none"
          stroke="#55db9a"
          strokeWidth="1.6"
          points={Array.from(
            { length: 521 },
            (_, i) => i / 2 + ',' + y(plot.length ? envelope(plot, (max * i) / 520) : valueOf(c, key))
          ).join(' ')}
        />
        {plot.slice(0, 2500).map((p) => (
          <circle
            key={p.id}
            data-point={p.id}
            cx={x(p.sample)}
            cy={y(p.valueDb)}
            r={p.id === id ? 5 : 3}
            fill={p.id === id ? 'white' : '#55db9a'}
          />
        ))}
        <path d={'M' + x(cursor) + ' 0v120'} stroke="#4285ff" />
      </svg>
      <div>
        <button aria-pressed={draw} onClick={() => pencil(!draw)}>
          {l(...ui55.mixer.uiDraw)}
        </button>
        <button
          aria-label={uiText55('aAdd')}
          onClick={() => {
            const d = dot(cursor, valueOf(c, key))
            write([...points, d])
            select(d.id)
          }}
        >
          ＋
        </button>
        <button
          aria-label={uiText55('aRemove')}
          disabled={!selected}
          onClick={() => write(points.filter((v) => v !== selected))}
        >
          −
        </button>
        <button aria-label={uiText55('aReset')} onClick={() => write([])}>
          ↺
        </button>
      </div>
      {selected && (
        <>
          <NumberField
            value={selected.sample}
            label={l(...ui55.common.uiSample)}
            min={0}
            max={max}
            on={(v) => update({ sample: Math.round(v) })}
          />
          <NumberField
            value={selected.valueDb}
            label={l(...ui55.mixer.uiPoint)}
            min={lo}
            max={hi}
            on={(valueDb) => update({ valueDb })}
          />
          <select value={selected.mode} onChange={(e) => update({ mode: e.target.value as Dot['mode'] })}>
            {interpolations.map((m, i) => (
              <option value={m} key={m}>
                {l(m, ['선형', '유지', '부드럽게', '가속', '감속', '베지어'][i])}
              </option>
            ))}
          </select>
          {selected.mode === 'bezier' &&
            (['handleIn', 'handleOut'] as const).map((k) => (
              <label key={k}>
                {k}
                <NumberField
                  value={selected[k] ?? 0.5}
                  min={0}
                  max={1}
                  label={k}
                  on={(v) => update({ [k]: v })}
                />
              </label>
            ))}
        </>
      )}
      <label>
        IN
        <NumberField label="IN" value={from} min={0} max={to} on={(v) => start(Math.floor(v))} />
      </label>
      <label>
        OUT
        <NumberField label="OUT" value={to} min={from} max={max} on={(v) => end(Math.floor(v))} />
      </label>
      <div>
        <button onClick={() => save(points.filter(inside).map((x) => ({ ...x, sample: x.sample - from })))}>
          {l(...ui55.common.uiCopy)}
        </button>
        <button
          disabled={!copy.length}
          onClick={() =>
            write([
              ...points,
              ...copy
                .map((v) => ({ ...v, id: crypto.randomUUID(), sample: cursor + v.sample }))
                .filter((v) => v.sample <= max)
            ])
          }
        >
          {l(...ui55.common.uiPaste)}
        </button>
        <button onClick={() => write(points.filter((x) => !inside(x)))}>{l(...ui55.common.uiClear)}</button>
      </div>
      <button onClick={() => write(simplify(points).map((x) => (inside(x) ? { ...x, mode: 'smooth' } : x)))}>
        {l(...ui55.mixer.uiSimplifySmooth)}
      </button>
    </>
  )
}
