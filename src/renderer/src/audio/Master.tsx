import { ui55 } from '../i18n/labels'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Loudness } from '../../../shared/audio/ipc'
import { bounds, frameToSample, sampleToFrame } from '../../../shared/audio/clock'
import { contentLength, type Project } from '../../../shared/project'
import { boardFor } from '../../../shared/mixer/board'
import {
  masterDefaults,
  masteringNames,
  propose,
  constrained,
  type Mastering
} from '../../../shared/mixer/mastering'
import { program } from '../preview/transport'
import { useLabel } from '../components/engine/state'
import { get, set, useMixer } from '../mixer/session'
import { useProjectStore, useSelectionStore } from '../stores/editor'
import { inputs, send } from './playback'
import { sequence, useFocus } from './state'
import { MeterReport } from './MeterReport'

// Background thumbnail probes replace project objects without changing the edit.
function sourceKey(p: Project) {
  const s = p.sequences.find((x) => x.id === p.activeSequenceId)!
  const ids = new Set(
    s.tracks.filter((t) => t.kind === 'audio').flatMap((t) => t.clips.map((c) => c.assetId))
  )
  return JSON.stringify(
    p.mediaAssets
      .filter((m) => ids.has(m.id))
      .map((m) => [m.id, m.absolutePath, m.modifiedAt, m.bytes, m.streams])
  )
}
type Report = { key: string; start: number; reading: Loudness; dry: boolean; label: string }
export function Master() {
  const l = useLabel(),
    { p, seq, k, clip, tracks } = useFocus(),
    sel = useSelectionStore((s) => s.trackIds[0]),
    hz = k.sampleRate
  const [mode, scope] = useState('mix'),
    [chosen, choose] = useState(''),
    [report, show] = useState<Report>(),
    [busy, run] = useState(false),
    [error, fail] = useState('')
  const [index, preset] = useState(0),
    [target, goal] = useState<number>(-16),
    [limit, ceiling] = useState<number>(-1)
  const token = useRef(''),
    own = useRef<ReturnType<typeof boardFor> | null>(null),
    preview = useMixer((s) => s.preview)
  const board = useMemo(() => boardFor(seq), [seq])
  const current = seq.mastering,
    track = chosen || sel || tracks[0]?.id
  const locked = board.bypass || board.channels.some((c) => c.type === 'master' && c.locked)
  const rev = useProjectStore((s) => s.revision),
    session = useProjectStore((s) => s.history.sessionId)
  const key = useMemo(() => session + '/' + rev + '/' + seq.id + '/' + sourceKey(p), [session, rev, seq, p])
  const result = report?.key === key ? report : undefined
  const valid = () => {
    const now = useProjectStore.getState()
    return (
      now.history.sessionId === session &&
      now.revision === rev &&
      now.project.sequences.find((x) => x.id === now.project.activeSequenceId) === seq &&
      sourceKey(now.project) === sourceKey(p)
    )
  }
  let plan: Mastering | undefined
  if (result?.dry) {
    try {
      plan = propose(result.reading, index, target, limit)
    } catch {
      plan = undefined
    }
  }
  const scopes = {
    mix: l(...ui55.audio.uiProjectCurrentMix),
    track: l(...ui55.audio.uiTrackPostPan),
    clip: l(...ui55.audio.uiSelectedClipPostPan),
    range: l(...ui55.audio.uiWorkAreaOrInOut)
  }
  function release() {
    if (own.current && get().preview === own.current) {
      program.pause()
      set({ preview: null, revision: -1 })
    }
    own.current = null
  }
  function cancel() {
    const id = token.current
    token.current = ''
    if (id) void send({ op: 'cancel', token: id })
  }
  useEffect(() => {
    run(false)
    show(undefined)
    fail('')
    return () => {
      cancel()
      release()
    }
  }, [key, seq])
  const measure = async (dry: boolean) => {
    release()
    fail('')
    show(undefined)
    if (get().preview || get().plan || get().armed || get().clipPreview) {
      fail(l(...ui55.audio.uiFinishTheMixerPreviewFirst))
      return
    }
    const total = frameToSample(contentLength(seq), k.frameRate, hz)
    const invalid = l(...ui55.audio.uiSelectAnAudibleClipTrackOr)
    if (total <= 0) {
      fail(invalid)
      return
    }
    const source = inputs(p, 0, total)
    let start = 0,
      end = total,
      id: string | undefined,
      label = dry ? l(...ui55.audio.uiBeforeAutomaticGain) : scopes[mode as keyof typeof scopes]
    if (!dry) {
      if (mode === 'range') {
        const { work, inFrame, outFrame } = program.get()
        const a = work?.startFrame ?? inFrame,
          b = work?.endFrameExclusive ?? outFrame
        if (a === null || b === null) {
          fail(invalid)
          return
        }
        start = frameToSample(a, k.frameRate, hz)
        end = Math.min(total, frameToSample(b, k.frameRate, hz))
      } else if (mode === 'clip') {
        if (!clip) {
          fail(invalid)
          return
        }
        const b = bounds(clip, k)
        start = b.start
        end = b.end
        id = clip.trackId
        label += ' · ' + clip.name
        source.items = source.items.filter((i) => i.clip.id === clip.id)
      } else if (mode === 'track') {
        if (!tracks.some((t) => t.id === track)) {
          fail(invalid)
          return
        }
        id = track
        label += ' · ' + track
      }
    }
    if (start >= end || !source.items.length) {
      fail(invalid)
      return
    }
    const b = { ...(source.board ?? board) }
    if (dry) delete b.mastering
    const job = crypto.randomUUID()
    token.current = job
    run(true)
    const reply = await send(
      {
        op: 'loudness',
        token: job,
        start,
        count: end - start,
        settings: k,
        items: source.items,
        board: b,
        options: id ? { mixerTap: { ids: [id], stage: 'postPan' } } : undefined
      },
      dry ? 'master' : 'loudness'
    )
    if (token.current !== job) return
    token.current = ''
    run(false)
    if (!valid()) return
    if (reply.loud) show({ key, start, reading: reply.loud, dry, label })
    else if (!reply.cancelled) fail(l(...ui55.audio.uiAnalysisFailedCheckMediaAndMixer))
  }
  function audition(after: boolean) {
    if (
      !plan ||
      locked ||
      get().plan ||
      get().armed ||
      get().clipPreview ||
      (get().preview && get().preview !== own.current)
    )
      return
    release()
    program.pause()
    own.current = { ...board, mastering: after ? plan : undefined }
    set({ preview: own.current, revision: useProjectStore.getState().revision })
    program.play()
  }
  function commit(mastering?: Mastering) {
    if (
      locked ||
      !valid() ||
      get().plan ||
      get().armed ||
      get().clipPreview ||
      (get().preview && get().preview !== own.current)
    )
      return
    release()
    sequence({ ...seq, mastering })
  }
  const names = ['유튜브 표준', '내레이션 중심', '다큐멘터리', '팟캐스트', '유튜브 쇼츠', '사용자 지정']
  const custom = index === 5
  return (
    <>
      <h4>{l(...ui55.audio.uiLoudnessAnalysis)}</h4>
      <label>
        {l(...ui55.common.uiScope)}
        <select value={mode} onChange={(e) => scope(e.target.value)}>
          {Object.entries(scopes).map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
      </label>
      {mode === 'track' && (
        <label>
          {l(...ui55.common.uiTrack)}
          <select value={track} onChange={(e) => choose(e.target.value)}>
            {tracks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.id} · {t.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <button
        onClick={() => {
          if (busy) {
            cancel()
            run(false)
          } else void measure(false)
        }}
      >
        {busy ? l(...ui55.common.uiCancelAnalysis) : l(...ui55.common.uiMeasure)}
      </button>
      {error && (
        <p role="alert" className="master-warning">
          {error}
        </p>
      )}
      {result && (
        <>
          <h4>{result.label}</h4>
          <MeterReport
            data={result.reading}
            jump={(at) => program.seek(Math.round(sampleToFrame(result.start + at * hz, k.frameRate, hz)))}
          />
        </>
      )}
      <h4>{l(...ui55.audio.uiMasterAudio)}</h4>
      {current && (
        <p>
          {l(...ui55.common.uiApplied)} · {l(current.preset, names[masteringNames.indexOf(current.preset)])} ·{' '}
          {current.gain} dB{' '}
          <button disabled={busy || locked} onClick={() => commit()}>
            {l(...ui55.common.uiRemove)}
          </button>
        </p>
      )}
      <label>
        {l(...ui55.common.uiPreset)}
        <select
          value={index}
          onChange={(e) => {
            release()
            preset(+e.target.value)
          }}
        >
          {masteringNames.map((x, i) => (
            <option key={x} value={i}>
              {l(x, names[i])}
            </option>
          ))}
        </select>
      </label>
      <label>
        {l(...ui55.common.uiTarget)} LUFS
        <input
          type="number"
          disabled={!custom}
          min={-36}
          max={-8}
          value={custom ? target : masterDefaults[index][0]}
          onChange={(e) => {
            release()
            goal(e.target.valueAsNumber)
          }}
        />
      </label>
      <label>
        {l(...ui55.audio.uiCeiling)} dBTP
        <input
          type="number"
          disabled={!custom}
          min={-12}
          max={0}
          step={0.1}
          value={custom ? limit : masterDefaults[index][1]}
          onChange={(e) => {
            release()
            ceiling(e.target.valueAsNumber)
          }}
        />
      </label>
      <p>{l(...ui55.audio.uiMeasuresTheEntireMixBeforeAutomatic)}</p>
      {locked ? (
        <p className="master-warning">{l(...ui55.audio.uiUnlockTheMasterAndDisableBypass)}</p>
      ) : (
        <button data-testid="measure-master" disabled={busy} onClick={() => void measure(true)}>
          {busy ? l(...ui55.audio.uiMeasuring) : l(...ui55.audio.uiAnalyzeProposeGain)}
        </button>
      )}
      {result?.dry && !plan && (
        <p className="master-warning">{l(...ui55.audio.uiCheckTheTargetAndCeilingA)}</p>
      )}
      {plan && (
        <>
          <h4>
            {plan.gain > 0 ? '+' : ''}
            {plan.gain} dB　→ {(plan.integrated + plan.gain).toFixed(1)} LUFS
          </h4>
          <p>
            {l(...ui55.audio.uiEstimatedPeak)} · {(plan.truePeak + plan.gain).toFixed(1)} dBTP
          </p>
          {constrained(plan) && (
            <p className="master-warning">{l(...ui55.audio.uiGainIsLimitedToPreserveHeadroom)}</p>
          )}
          <div className="master-controls">
            <button
              aria-pressed={!!preview && own.current === preview && !preview.mastering}
              onClick={() => audition(false)}
            >
              {l(...ui55.audio.uiABefore)}
            </button>
            <button
              aria-pressed={!!preview && own.current === preview && !!preview.mastering}
              onClick={() => audition(true)}
            >
              {l(...ui55.audio.uiBPreview)}
            </button>
            <button
              onClick={() => {
                release()
                show(undefined)
              }}
            >
              {l(...ui55.audio.uiDiscard)}
            </button>
            <button
              data-testid="apply-master"
              className="master-apply"
              disabled={locked}
              onClick={() => commit(plan)}
            >
              {l(...ui55.audio.uiApproveApply)}
            </button>
          </div>
        </>
      )}
    </>
  )
}
