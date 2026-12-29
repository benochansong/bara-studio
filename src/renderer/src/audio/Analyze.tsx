import { format as format55 } from '../i18n/runtime'
import { ui55 } from '../i18n/labels'
import { useEffect, useRef, useState } from 'react'
import type { Reply } from '../../../shared/audio/ipc'
import type { Change } from '../../../shared/audio/plan'
import { previewAudioEditPlan } from '../../../shared/audio/plan'
import { bounds, convert, sourceAt, frameToSample } from '../../../shared/audio/clock'
import { channels, roleOf } from '../../../shared/audio/model'
import { silenceDefaults } from '../../../shared/audio/wave'
import { normalized, gainToDb } from '../../../shared/audio/dsp'
import { useProjectStore } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { desk, useFocus, attempt, apply, applyPlan, useDesk, current, warn } from './state'
import { useAudio, send, audition, stopScrub } from './playback'
import { Row, Num, Pick } from './controls'
import { program } from '../preview/transport'
const fmt = (v?: number | null) => (v === undefined || v === null || !Number.isFinite(v) ? '—' : v.toFixed(2))
export function Analyze() {
  const { clip: c, track: t, clipIds, sounds, k, p, asset } = useFocus(),
    l = useLabel(),
    d = useDesk(),
    plan = d.plan
  const [job, jobSet] = useState(''),
    [q, result] = useState<Reply>({}),
    token = useRef('')
  const [scope, choose] = useState('clips'),
    [op, what] = useState('mark'),
    [cfg, configure] = useState(silenceDefaults)
  const [method, how] = useState<'peak' | 'rms' | 'lufs'>('peak'),
    [target, aim] = useState(-3),
    [max, limit] = useState(12),
    [ceiling, tp] = useState(-1),
    [keep, retain] = useState(500),
    [level, set] = useState(0),
    [mapping, map] = useState<(typeof channels)[number]>('stereo')
  const hz = k.sampleRate
  const cancel = () => {
    if (token.current) void send({ op: 'cancel', token: token.current })
    token.current = ''
    jobSet('')
  }
  useEffect(() => {
    result({})
    return () => {
      cancel()
      stopScrub()
    }
  }, [c?.id, p.id])
  const selected = sounds.filter((v) =>
    scope === 'clips'
      ? clipIds.includes(v.id)
      : scope === 'track'
        ? v.trackId === t?.id
        : scope === 'role'
          ? roleOf(
              p.sequences.find((s) => s.id === p.activeSequenceId)!.tracks.find((x) => x.id === v.trackId)!
            ) === (t && roleOf(t))
          : scope === 'range'
            ? bounds(v, k).start < frameToSample(program.get().outFrame ?? 0, k.frameRate, hz) &&
              bounds(v, k).end > frameToSample(program.get().inFrame ?? 0, k.frameRate, hz)
            : true
  )
  const silence = ['mark', 'remove', 'shorten', 'natural'].includes(op)
  async function run(only = false) {
    const key = (token.current = crypto.randomUUID()),
      ops: Change[] = []
    const cache = new Map<string, Reply>()
    try {
      const list = only && c ? [c] : selected
      if (!list.length) throw Error('empty')
      for (const v of list) {
        if (token.current !== key) return
        jobSet(ops.length + 1 + ' / ' + list.length)
        const change: Change = { clipId: v.id }
        ops.push(change)
        if (only || op === 'normalize' || silence) {
          if (v.remap || (v.playbackRate ?? 1) !== 1) throw Error('range')
          const start = sourceAt(v, k),
            b = bounds(v, k),
            stream = v.streams?.a ?? -1
          const hash = JSON.stringify([v.assetId, start, b.length, stream])
          const data =
            cache.get(hash) ??
            (await send({
              op: 'analyse',
              token: key,
              id: v.assetId,
              stream,
              start,
              end: Math.min(start + b.length / hz, v.sourceSeconds?.end ?? Infinity),
              settings: cfg,
              loud: only || op === 'normalize'
            }))
          if (token.current !== key) return
          if (!data.peak) throw Error(data.error ?? 'processing')
          cache.set(hash, data)
          const m = p.mediaAssets.find((x) => x.id === v.assetId)?.metadata
          const rate = m?.audioStreams?.find((x) => x.index === stream)?.sample ?? m?.sampleRate ?? hz
          const ranges = (data.silences ?? []).map(([a, z]): [number, number] => [
            convert(a, rate, hz),
            Math.min(b.length, convert(z, rate, hz))
          ])
          if (c === v || only) result({ ...data, silences: ranges })
          if (only) continue
          if (silence)
            change.cut = {
              mode: op as 'mark' | 'remove' | 'shorten' | 'natural',
              ranges,
              keep: Math.round((keep * hz) / 1000)
            }
          else {
            const measured =
              method === 'peak'
                ? gainToDb(data.peak.peak)
                : method === 'rms'
                  ? gainToDb(data.peak.rms)
                  : (data.loud?.integrated ?? null)
            const db = normalized(method, measured, data.loud?.truePeak ?? null, target, max, ceiling)
            if (db === null) throw Error('silent')
            change.gainDb = db
            change.normalization = { method, target, maxGain: max, ceiling }
          }
        } else if (op === 'fade' || op === 'in' || op === 'out') {
          if (op !== 'out') change.fadeIn = Math.round((d.ms * hz) / 1000)
          if (op !== 'in') change.fadeOut = Math.round((d.ms * hz) / 1000)
          change.curve = d.curve
        } else if (op === 'cross')
          change.cross = {
            samples: Math.round((d.ms * hz) / 1000),
            align: d.align,
            curve: d.curve,
            incoming: d.after,
            outgoing: d.before,
            policy: d.policy
          }
        else if (op === 'gain' || op === 'resetGain') change.gainDb = op === 'gain' ? level : 0
        else if (op === 'mute' || op === 'unmute') change.mute = op === 'mute'
        else if (op === 'reset') change.reset = true
        else change.mode = mapping
      }
      if (current() !== p) throw Error('stale')
      if (!only) apply(ops, true)
    } catch (e) {
      warn(e)
    } finally {
      if (token.current === key) {
        jobSet('')
        token.current = ''
      }
    }
  }
  async function cache(action: 'clear' | 'info' | 'generate' | 'rebuild') {
    if (!c) return
    const key = (token.current = crypto.randomUUID())
    jobSet('…')
    const data = await send({ op: 'cache', action, token: key, id: c.assetId, stream: c.streams?.a ?? -1 })
    if (key !== token.current) return
    if (data.error) warn(data.error)
    result((prev) => ({ ...prev, cache: data.cache }))
    cancel()
    if (action === 'rebuild' || action === 'generate') useAudio.setState((v) => ({ version: v.version + 1 }))
  }
  return (
    <>
      {plan && (
        <div className="aud-review" data-audio-review>
          <h4>{l(...ui55.audio.uiReviewChanges)}</h4>
          <p>
            {l(...ui55.audio.uiSelectedAffectedExcluded)}　{plan.operations.length} /{' '}
            {plan.targetClipIds.length} / {plan.operations.length - plan.targetClipIds.length}
            <br />
            {l(...ui55.common.uiLocked)} {plan.locked} · Δ{' '}
            {fmt(plan.timingChanges.reduce((x, y) => x + y.samples, 0) / hz)} s
            <br />
            {l(...ui55.audio.uiVideoCaptions)}　{plan.affectedVideoClips.length} /{' '}
            {plan.affectedSubtitles.length}
            <br />
            {l(...ui55.audio.uiSilences)} {plan.silenceRanges.length}
            {plan.gainChanges.length > 0 && (
              <>
                　Δ {fmt(Math.min(...plan.gainChanges.map((v) => v.delta)))} …{' '}
                {fmt(Math.max(...plan.gainChanges.map((v) => v.delta)))} dB
              </>
            )}
          </p>
          {[...plan.warnings, ...plan.conflicts].map((x) => (
            <p key={x} className="aud-alert">
              {issue(x, l)}
            </p>
          ))}
          <Row>
            <button
              disabled={!plan.validationResult}
              onClick={() =>
                attempt(() => {
                  const preview = previewAudioEditPlan(p, useProjectStore.getState().revision, plan)
                  const start = c ? bounds(c, k).start : frameToSample(program.get().frame, k.frameRate, hz)
                  program.pause()
                  audition(preview, start, false, start + hz)
                })
              }
            >
              {l(...ui55.audio.uiListen1S)}
            </button>
            <button
              data-apply-audio
              className="primary"
              disabled={!plan.validationResult}
              onClick={() => attempt(applyPlan)}
            >
              {l(...ui55.common.uiApply)}
            </button>
            <button
              onClick={() => {
                stopScrub()
                desk({ plan: null })
              }}
            >
              {l(...ui55.common.uiCancel)}
            </button>
          </Row>
        </div>
      )}
      <h4>
        {l(...ui55.audio.uiNonDestructiveBatch)} · {selected.length}
      </h4>
      <Pick
        label={l(...ui55.common.uiScope)}
        list={['clips', 'track', 'role', 'range', 'all']}
        names={l(...ui55.audio.uiSelectedClipsTrackRoleInOut).split(',')}
        value={scope}
        on={choose}
      />
      <Pick
        label={l(...ui55.common.uiOperation)}
        list={[
          'mark',
          'remove',
          'shorten',
          'natural',
          'normalize',
          'gain',
          'resetGain',
          'fade',
          'in',
          'out',
          'cross',
          'reset',
          'mute',
          'unmute',
          'mapping'
        ]}
        names={l(...ui55.audio.uiMarkSilenceRemoveSilenceShortenTo).split(',')}
        value={op}
        on={what}
      />
      {op === 'mapping' && <Pick label={l(...ui55.audio.uiMap)} list={channels} value={mapping} on={map} />}
      {op === 'gain' && <Num label="dB" min={-60} max={24} value={level} on={set} />}
      {(op === 'cross' || op === 'fade' || op === 'in' || op === 'out') && (
        <Num
          label={l(...ui55.audio.uiDurationMs)}
          value={d.ms}
          min={0}
          max={60000}
          on={(ms) => desk({ ms })}
        />
      )}
      {silence && (
        <>
          {op === 'shorten' && <Num label={l(...ui55.audio.uiKeepMs)} value={keep} min={0} on={retain} />}
          <p>{l(...ui55.audio.uiCheckQuietSpeechAndLinkedCaptions)}</p>
          {(['threshold', 'minimum', 'padding', 'sound', 'attack', 'release', 'pre', 'post'] as const).map(
            (x, i) => (
              <Num
                key={x}
                label={l(...ui55.audio.uiThresholdDBFSMinimumMsPaddingMs).split(',')[i]}
                value={cfg[x]}
                min={i ? 0 : -120}
                max={i ? 3600000 : 0}
                on={(n) => configure({ ...cfg, [x]: n })}
              />
            )
          )}
          <Pick
            label={l(...ui55.audio.uiDetection)}
            list={['both', 'left', 'right', 'average'] as const}
            names={l(...ui55.audio.uiBothLeftRightAverage).split(',')}
            value={cfg.channel}
            on={(channel) => configure({ ...cfg, channel })}
          />
        </>
      )}
      {op === 'normalize' && (
        <>
          <Pick
            label={l(...ui55.audio.uiLinkedChannels)}
            list={['peak', 'rms', 'lufs'] as const}
            names={['Peak', 'RMS', 'Integrated LUFS']}
            value={method}
            on={(x) => {
              how(x)
              aim(x === 'lufs' ? -16 : x === 'rms' ? -20 : -3)
            }}
          />
          <Num label={l(...ui55.common.uiTarget)} value={target} min={-70} max={0} on={aim} />
          <Row>
            {[-1, -3, -6, -9, -12].map((v) => (
              <button key={v} onClick={() => aim(v)}>
                {v}
              </button>
            ))}
          </Row>
          <Num label="True peak dBTP" value={ceiling} min={-60} max={0} step={0.1} on={tp} />
          <Num label={l(...ui55.audio.uiMaxGain)} value={max} min={0} max={24} on={limit} />
        </>
      )}
      <Row>
        <button disabled={!c || !!job} onClick={() => void run(true)}>
          {l(...ui55.audio.uiAnalyzeOnly)}
        </button>
        <button className="primary" disabled={!!job} onClick={() => void run()}>
          {l(...ui55.common.uiPreviewChanges)}
        </button>
        {job && (
          <button onClick={cancel}>
            {l(...ui55.common.uiCancel)} {job}
          </button>
        )}
      </Row>
      {q.peak && (
        <p data-audio-stat>
          Peak {fmt(gainToDb(q.peak.peak))} dBFS · RMS {fmt(gainToDb(q.peak.rms))}
          <br />
          True peak {fmt(q.loud?.truePeak)} dBTP
          <br />
          LUFS　I {fmt(q.loud?.integrated)} · S {fmt(q.loud?.short)} · M {fmt(q.loud?.momentary)}
        </p>
      )}
      {q.silences?.slice(0, 100).map(([x, y]) => (
        <button
          key={x}
          onClick={() => desk({ range: [x, y], lo: Math.max(0, x - hz), width: y - x + 2 * hz })}
        >
          {fmt(x / hz)} – {fmt(y / hz)} s
        </button>
      ))}
      {asset && (
        <>
          <h4>{l(...ui55.audio.uiWaveformCache)}</h4>
          <Row>
            {(['info', 'generate', 'rebuild', 'clear'] as const).map((x, i) => (
              <button disabled={!!job} key={x} onClick={() => void cache(x)}>
                {l(...ui55.audio.uiSizeGenerateRegenerateClear).split(',')[i]}
              </button>
            ))}
          </Row>
          {q.cache && (
            <p>
              {format55().number(q.cache.bytes)} bytes · {fmt(q.cache.seconds)} s
            </p>
          )}
        </>
      )}
    </>
  )
}
export function issue(x: string, l: (a: string, b: string) => string) {
  return (
    (
      {
        locked: l(...ui55.audio.uiLockedClipsStayUnchanged),
        range: l(...ui55.audio.uiCheckTheSelectionSpeedOrAvailable),
        empty: l(...ui55.audio.uiSelectAudioFirst),
        missing: l(...ui55.audio.uiSourceChangedReselectClips),
        detach: l(...ui55.audio.uiDetachLinkedAudioOrRemoveThe),
        peak: l(...ui55.audio.uiGainMayCauseClippingCheckThe),
        review: l(...ui55.audio.uiReviewCaptionsManualAndLockedCues),
        stale: l(...ui55.audio.uiTheTimelineChangedGenerateANew),
        adjacent: l(...ui55.audio.uiSelectTheFirstOfTwoAdjacent),
        handles: l(...ui55.audio.uiNotEnoughSourceShortenOrAdjust),
        silent: l(...ui55.audio.uiTooQuietOrNoReliableLoudness),
        engine: l(...ui55.audio.uiCheckFFmpegAndFFprobe)
      } as Record<string, string>
    )[x] ?? l(...ui55.audio.uiCheckTheSourceRangeAndTrack) + ' · ' + x
  )
}
