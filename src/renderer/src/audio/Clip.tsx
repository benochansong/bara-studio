import { useT as useLocaleText } from '../i18n'
import { format as format55 } from '../i18n/runtime'
import { ui55 } from '../i18n/labels'
import { channels, fades, type Curve } from '../../../shared/audio/model'
import { move } from '../../../shared/audio/edit'
import { bounds } from '../../../shared/audio/clock'
import { clamp } from '../../../shared/audio/dsp'
import { useLabel } from '../components/engine/state'
import { linkSelection } from '../timeline/actions'
import { defaults } from '../../../shared/time/model'
import {
  useDesk,
  useFocus,
  action,
  attempt,
  cursor,
  desk,
  update,
  play,
  replace,
  fade,
  zero,
  warn,
  trackPatch
} from './state'

import { Pick, Row, Num, Toggle } from './controls'
import { roles, palette } from '../../../shared/audio/model'
import { run, patchTrack, openTimeline } from '../timeline/actions'
import { useSelectionStore, useTimelineStore } from '../stores/editor'
import { useAudio } from './playback'

const presets = [5, 10, 50, 100, 250, 500, 1000, 2000, 3000, 5000, 10000]
export function ClipPanel() {
  const uiText55 = useLocaleText()

  const { clip: c, k, asset } = useFocus(),
    l = useLabel(),
    d = useDesk()
  if (!c) return <p>{l(...ui55.audio.uiSelectAnAudioClip)}</p>
  const edit = c.audio.edit,
    hz = k.sampleRate,
    b = bounds(c, k),
    secs = b.length / hz
  const gain = (db: number) =>
    update(c, (v) => {
      v.audio.gainDb = clamp(db, -60, 24)
    })
  const pan = (n: number) =>
    update(c, (v) => {
      v.audio.pan = n
    })
  const curve = (p: Partial<Curve>) => desk({ curve: { ...d.curve, ...p } })
  const streams = asset?.metadata.audioStreams ?? []
  return (
    <>
      <h4>{c.name}</h4>
      <p>
        {asset?.metadata.codec}　{asset?.metadata.sampleRate} Hz　{asset?.metadata.channels} ch　
        {asset?.metadata.bitDepth ?? '—'} bit
        <br />
        {format55().number(b.length)} {l(...ui55.audio.uiProjectSamples)} · {secs.toFixed(4)} s
      </p>
      {streams.length > 0 && (
        <Pick
          label={l(...ui55.audio.uiStream)}
          list={streams.map((s) => String(s.index))}
          names={streams.map(
            (s) =>
              s.index +
              ' · ' +
              s.language +
              ' ' +
              s.codec +
              ' ' +
              s.layout +
              ' ' +
              s.channels +
              ' ch · ' +
              s.sample +
              ' Hz · ' +
              s.duration.toFixed(3) +
              ' s'
          )}
          value={String(c.streams?.a ?? streams[0].index)}
          on={(n) =>
            update(c, (v) => {
              v.streams = { v: v.streams?.v ?? -1, a: +n }
            })
          }
        />
      )}
      <Num
        label={l(...ui55.audio.uiClipGainDB)}
        id="audioGain"
        value={c.audio.gainDb}
        step={0.1}
        min={-60}
        max={24}
        on={gain}
      />
      <Row>
        <button
          aria-label={uiText55('aVolume')}
          onClick={() =>
            update(c, (v) => {
              v.audio.muted = !v.audio.muted
            })
          }
          aria-pressed={c.audio.muted}
        >
          −∞
        </button>
        {[-3, -1, 0, 1, 3].map((n) => (
          <button key={n} onClick={() => gain(n ? c.audio.gainDb + n : 0)}>
            {n > 0 ? '+' : ''}
            {n || '0 dB'}
          </button>
        ))}
      </Row>
      {c.audio.gainDb > 0 && <p className="aud-alert">{l(...ui55.audio.uiCheckPeaksAfterSummingTracks)}</p>}
      <Num label={l(...ui55.audio.uiPan)} min={-100} max={100} value={c.audio.pan} on={pan} />
      <Num
        label={l(...ui55.common.uiBalance)}
        min={-100}
        max={100}
        value={edit?.balance ?? 0}
        on={(balance) =>
          update(c, (v) => {
            v.audio.edit!.balance = balance
          })
        }
      />
      <Pick
        label={l(...ui55.common.uiChannels)}
        value={edit?.mode ?? 'stereo'}
        list={channels}
        names={l(...ui55.audio.uiStereoMonoLeftRightSwap).split(',')}
        on={(mode) =>
          update(c, (v) => {
            v.audio.edit!.mode = mode
          })
        }
      />
      <Toggle
        label={l(...ui55.audio.uiInvertPolarity)}
        value={!!edit?.invert}
        on={(x) =>
          update(c, (v) => {
            v.audio.edit!.invert = x
          })
        }
      />
      <h4>{l(...ui55.audio.uiFadesCrossfade)}</h4>
      <Pick
        label={l(...ui55.audio.uiCurveForNewEdits)}
        list={fades}
        names={l(...ui55.audio.uiLinearConstantPowerExponentialLogarithmicS).split(',')}
        value={d.curve.type}
        on={(type) => curve({ type })}
      />
      {d.curve.type === 'bezier' &&
        (['a', 'b'] as const).map((x) => (
          <Num
            key={x}
            label={'Bézier ' + x}
            value={d.curve[x] ?? (x === 'a' ? 0.25 : 0.75)}
            min={0}
            max={1}
            step={0.05}
            on={(n) => curve({ [x]: n })}
          />
        ))}
      <Toggle
        label={l(...ui55.audio.uiReverseCurve)}
        value={!!d.curve.reverse}
        on={(reverse) => curve({ reverse })}
      />
      <Num
        id="audioFade"
        label={l(...ui55.audio.uiDurationMs2)}
        min={0}
        max={600000}
        step={0.001}
        value={d.ms}
        on={(ms) => desk({ ms })}
      />
      <Row>
        {presets.map((ms) => (
          <button key={ms} aria-pressed={d.ms === ms} onClick={() => desk({ ms })}>
            {ms >= 1000 ? ms / 1000 + 's' : ms}
          </button>
        ))}
      </Row>
      <Row>
        {(['in', 'out'] as const).map((side) => (
          <button key={side} onClick={() => fade(c, side, Math.round((d.ms * hz) / 1000))}>
            {side === 'in' ? l(...ui55.common.uiFadeIn) : l(...ui55.common.uiFadeOut)}
          </button>
        ))}
      </Row>
      {(['in', 'out'] as const).map((side) => (
        <Num
          key={side}
          label={side === 'in' ? l(...ui55.audio.uiInSamples) : l(...ui55.audio.uiOutSamples)}
          value={Math.round((side === 'in' ? (c.audio.fadeIn ?? 0) : (c.audio.fadeOut ?? 0)) * hz)}
          min={0}
          max={b.length}
          on={(n) => fade(c, side, n)}
        />
      ))}
      <Pick
        label={l(...ui55.common.uiAlignment)}
        list={['start', 'center', 'end'] as const}
        names={l(...ui55.audio.uiStartCenterEnd).split(',')}
        value={d.align}
        on={(align) => desk({ align })}
      />
      <Pick
        label={l(...ui55.audio.uiShortHandles)}
        list={['cancel', 'skip', 'shorten', 'adjust'] as const}
        names={l(...ui55.audio.uiCancelSkipShortenAdjustAlignment).split(',')}
        value={d.policy}
        on={(policy) => desk({ policy })}
      />
      <Num
        label={l(...ui55.audio.uiOutgoingDB)}
        min={-60}
        max={24}
        value={d.before}
        on={(before) => desk({ before })}
      />
      <Num
        label={l(...ui55.audio.uiIncomingDB)}
        min={-60}
        max={24}
        value={d.after}
        on={(after) => desk({ after })}
      />
      {edit?.crossIn && (
        <button onClick={() => attempt(() => action(c, 'uncrossIn'))}>
          {l(...ui55.audio.uiRemovePreviousCrossfade)}
        </button>
      )}
      {edit?.crossOut ? (
        <button onClick={() => attempt(() => action(c, 'uncrossOut'))}>
          {l(...ui55.audio.uiRemoveNextCrossfade)}
        </button>
      ) : (
        <button className="primary" data-audio-cross onClick={() => attempt(() => action(c, 'cross'))}>
          {l(...ui55.audio.uiCrossfadeWithNext)}
        </button>
      )}
    </>
  )
}
export function Tools() {
  const { clip: c, k, tracks, track, clipIds } = useFocus(),
    l = useLabel(),
    d = useDesk()
  const tr = useTimelineStore((s) => s.targetAudio),
    sel = useSelectionStore((s) => s.trackIds)
  const t = track ?? tracks.find((t) => sel.includes(t.id) || t.id === tr) ?? tracks[0]

  const [a, z] = d.range
  const box = c && bounds(c, k)
  const wave = useAudio()
  return (
    <>
      {c && box && (
        <>
          <h4>{l(...ui55.audio.uiPrecisionSamples)}</h4>
          <Pick
            label={l(...ui55.common.uiSnap2)}
            list={['sample', 'ms', 'frame', 'free']}
            names={l(...ui55.audio.uiSampleMillisecondVideoFrameFree).split(',')}
            value={d.snap}
            on={(snap) => desk({ snap })}
          />
          <Num
            label={l(...ui55.audio.uiTimelineStart)}
            value={box.start}
            min={0}
            on={(x) => attempt(() => replace(c, [move(c, k, Math.round(x))]))}
          />
          <Num
            label={l(...ui55.audio.uiSelectionStart)}
            min={0}
            max={box.length - 1}
            value={a}
            on={(x) => desk({ range: [Math.round(x), Math.max(z, Math.round(x))] })}
          />
          <Num
            label={l(...ui55.audio.uiSelectionEnd)}
            min={a}
            max={box.length}
            value={z}
            on={(x) => desk({ range: [a, Math.round(x)] })}
          />
          <Row>
            <button onClick={() => play(c, 'to')}>{l(...ui55.audio.uiToCursor)}</button>
            <button onClick={() => play(c, 'from')}>{l(...ui55.audio.uiFromCursor)}</button>
          </Row>
          <Row>
            {[
              'split',
              'trim',
              'rippleTrim',
              'copy',
              'paste',
              'duplicate',
              'mute',
              'lift',
              'remove',
              'insert'
            ].map((kind, i) => (
              <button key={kind} data-audio-action={kind} onClick={() => attempt(() => action(c, kind))}>
                {l(...ui55.audio.uiSplitKeepSelectionRippleTrimCopy).split(',')[i]}
              </button>
            ))}
          </Row>
          <Num
            label={l(...ui55.audio.uiSelectionGainDB)}
            min={-120}
            max={24}
            value={d.deltaDb}
            on={(deltaDb) => desk({ deltaDb })}
          />
          <button disabled={a >= z} onClick={() => attempt(() => action(c, 'gainRange'))}>
            {l(...ui55.audio.uiApplyToEnvelope)}
          </button>
          <Num label={l(...ui55.audio.uiInsertMs)} min={1} value={d.ms} on={(ms) => desk({ ms })} />
          <Row>
            <button
              onClick={() =>
                update(
                  c,
                  (v) => {
                    v.audio.edit!.locked = !v.audio.edit!.locked
                  },
                  true
                )
              }
            >
              {c.audio.edit?.locked ? l(...ui55.audio.uiUnlockClip) : l(...ui55.audio.uiLockClip)}
            </button>
            <button onClick={() => linkSelection(c.linkedGroupId ? 'unlinkClips' : 'linkClips')}>
              {c.linkedGroupId ? l(...ui55.audio.uiDetachAudio) : l(...ui55.audio.uiLink)}
            </button>
            <button onClick={() => linkSelection('toggleLink')}>{l(...ui55.audio.uiGroupUngroup)}</button>
            <button onClick={() => attempt(() => replace(c, []))}>{l(...ui55.audio.uiDeleteClip)}</button>
          </Row>
          <p>
            {l(...ui55.audio.uiLinkedSelection)} · {clipIds.length}　Δ {c.audio.edit?.sync ?? 0}
          </p>
          <Row>
            <button
              onClick={() =>
                update(c, (v) => {
                  if ((v.playbackRate ?? 1) !== 1) throw Error('range')
                  v.remap = {
                    ...(v.remap ?? defaults(v.durationFrames)),
                    reverse: !v.remap?.reverse,
                    reverseAudio: true,
                    audio: 'varispeed'
                  }
                })
              }
            >
              {l(...ui55.common.uiReverse)}
            </button>
            <button
              onClick={() =>
                update(c, (v) => {
                  if ((v.playbackRate ?? 1) !== 1 || v.remap) throw Error('range')
                  v.remap = { ...defaults(v.durationFrames), mode: 'loop', end: 'loop', audio: 'varispeed' }
                  v.durationFrames *= 2
                })
              }
            >
              {l(...ui55.audio.uiLoopTwice)}
            </button>
          </Row>
          <h4>{l(...ui55.audio.uiZeroCrossing)}</h4>
          <Num
            label={l(...ui55.audio.uiSearchMs)}
            value={d.zeroMs}
            min={0.1}
            step={0.1}
            max={200}
            on={(zeroMs) => desk({ zeroMs })}
          />
          <Toggle
            label={l(...ui55.audio.uiSnapOnRelease)}
            value={d.autoZero}
            on={(autoZero) => desk({ autoZero })}
          />
          <Toggle
            label={l(...ui55.audio.ui3MsMicroFadeOnSplit)}
            value={d.micro}
            on={(micro) => desk({ micro })}
          />
          <Row>
            {[-1, 0, 1].map((dir) => (
              <button
                key={dir}
                onClick={() =>
                  void zero(c, cursor(c), dir)
                    .then((v) => desk({ range: [v, v] }))
                    .catch(warn)
                }
              >
                {l(...ui55.audio.uiPreviousNearestNext).split(',')[dir + 1]}
              </button>
            ))}
          </Row>
        </>
      )}
      <h4>{l(...ui55.audio.uiAudioTracks)}</h4>
      <button onClick={() => openTimeline('addTracks', '', 'audio')}>
        {l(...ui55.audio.uiAddAudioTrack)}
      </button>
      {t && (
        <>
          <label>
            {l(...ui55.common.uiName)}
            <input
              key={t.id + t.name}
              defaultValue={t.name}
              onBlur={(e) => {
                if (e.target.value !== t.name) patchTrack(t.id, { name: e.target.value })
              }}
            />
          </label>
          <Pick
            label={l(...ui55.common.uiRole)}
            value={t.role ?? 'custom'}
            list={roles}
            names={l(...ui55.audio.uiNarrationMusicSoundEffectsAmbientDialogue).split(',')}
            on={(x) => trackPatch(t, x)}
          />
          <label>
            {l(...ui55.common.uiColor)}
            <input
              type="color"
              value={t.color ?? palette[roles.indexOf(t.role ?? 'custom')]}
              onChange={(e) => patchTrack(t.id, { color: e.target.value })}
            />
          </label>
          <Toggle
            label={l(...ui55.common.uiEnabled)}
            value={t.enabled !== false}
            on={(enabled) => patchTrack(t.id, { enabled })}
          />
          <Num
            label={l(...ui55.audio.uiTrackGain)}
            min={-60}
            max={24}
            value={t.volume ?? 0}
            on={(volume) => patchTrack(t.id, { volume })}
          />
          <Num
            label={l(...ui55.audio.uiTrackPan)}
            min={-100}
            max={100}
            value={t.pan ?? 0}
            on={(pan) => patchTrack(t.id, { pan })}
          />
          <Row>
            {(['moveUp', 'moveDown', 'duplicateTrack', 'deleteTrack'] as const).map((type, i) => (
              <button key={type} onClick={() => run({ type, id: t.id })}>
                {l(...ui55.audio.uiUpDownDuplicateTrackDeleteTrack).split(',')[i]}
              </button>
            ))}
          </Row>
        </>
      )}
      <h4>{l(...ui55.audio.uiWaveformDisplay)}</h4>
      <Num
        label={l(...ui55.audio.uiVisualScale)}
        value={wave.scale}
        min={0.1}
        max={100}
        step={0.2}
        on={(scale) => useAudio.setState({ scale })}
      />
      {(['visible', 'split', 'rms', 'post', 'scrub'] as const).map((x, i) => (
        <Toggle
          key={x}
          label={l(...ui55.audio.uiShowInTimelineSplitChannelsRMS).split(',')[i]}
          value={wave[x]}
          on={(v) => useAudio.setState({ [x]: v })}
        />
      ))}
      <Num
        label={l(...ui55.audio.uiScrubMs)}
        value={wave.scrubMs}
        min={10}
        max={500}
        on={(scrubMs) => useAudio.setState({ scrubMs })}
      />
      <Num
        label={l(...ui55.audio.uiScrubLevel)}
        value={wave.scrubVolume}
        min={0}
        max={1}
        step={0.05}
        on={(scrubVolume) => useAudio.setState({ scrubVolume })}
      />
      <Pick
        label={l(...ui55.common.uiListen)}
        list={['all', 'voice', 'track']}
        names={l(...ui55.audio.uiAllNarrationSelectedTrack).split(',')}
        value={wave.filter}
        on={(filter) => useAudio.setState({ filter })}
      />
    </>
  )
}
