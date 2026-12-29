import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { current, type Segment, type Draft, type Take } from '../../../shared/tts/model'
import { type Reply, rates, type formats } from '../../../shared/tts/ipc'
import { timing, changed } from '../../../shared/tts/script'
import {
  createNarrationPlan,
  previewNarrationPlan,
  applyNarrationPlan,
  type NarrationPlan,
  type Placement
} from '../../../shared/tts/plan'
import { active, type Project, projectSchema } from '../../../shared/project'
import { useLabel } from '../components/engine/state'
import { program } from '../preview/transport'
import { publish, useWorkspaceStore } from '../stores/editor'
import { project, send } from './jobs'
export type Run = (f: () => Promise<void>) => void
export function Output({
  p,
  d,
  run,
  lib,
  s,
  msg,
  last
}: {
  p: Project
  d: Draft
  run: Run
  lib: Reply
  s?: Segment
  msg: (s: string) => void
  last?: Take
}) {
  const l = useLabel(),
    seq = active(p),
    frame = program.use((x) => x.frame)
  const [format, fmt] = useState<keyof typeof formats>('wav'),
    [rate, hz] = useState(48000),
    [scope, setScope] = useState(0),
    [raw, original] = useState(false),
    [opts, set] = useState<Placement>({
      origin: 0,
      strategy: seq.tracks.some((t) => t.id === 'A1' && (t.clips.length || t.locked)) ? 'new' : 'A1',
      captions: 'original',
      duck: false
    }),
    [plan, review] = useState<NarrationPlan>()
  const ready = !d.pendingSplit && d.segments.length && d.segments.every((x) => !changed(d, x))
  const exp = async () => {
    const segments = d.segments.filter(
      (x) =>
        !scope ||
        (scope === 1 && x === s) ||
        (scope === 2 && x.paragraph === s?.paragraph) ||
        (scope === 3 && x.chapter === s?.chapter) ||
        (scope === 4 && x.speaker === s?.speaker)
    )
    const items =
      scope === 5 && last
        ? [{ id: last.asset, before: 0 }]
        : timing({ ...d, segments }, raw).map((a, i) => ({
            id: raw ? current(segments[i])!.raw : current(segments[i])!.asset,
            before: a.gap
          }))
    const r = await send({ op: 'export', rate, format, items })
    if (r.path) msg(r.path)
  }
  return (
    <>
      <h3>{l(...ui55.tts.uiAudioExport)}</h3>
      <div className="v-line">
        <select value={format} onChange={(e) => fmt(e.target.value as keyof typeof formats)}>
          {lib.formats?.map((f) => (
            <option key={f} value={f}>
              {f === 'wav' ? 'WAV 24' : f.toUpperCase()}
            </option>
          ))}
        </select>
        <select value={rate} onChange={(e) => hz(+e.target.value)}>
          {rates.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </div>
      <select value={scope} onChange={(e) => setScope(+e.target.value)}>
        {[
          l(...ui55.common.uiAll),
          l(...ui55.common.uiSentence),
          l(...ui55.common.uiParagraph),
          l(...ui55.common.uiChapter),
          l(...ui55.common.uiSpeaker2),
          l(...ui55.tts.uiPreview)
        ].map((x, i) => (
          <option key={i} disabled={i === 5 && !last} value={i}>
            {x}
          </option>
        ))}
      </select>
      <label>
        <input
          type="checkbox"
          checked={raw}
          disabled={scope === 5}
          onChange={(e) => original(e.target.checked)}
        />
        {l(...ui55.tts.uiBeforeEffects)}
      </label>
      <button data-testid="tts-export" disabled={scope === 5 ? !last : !s} onClick={() => run(exp)}>
        {l(...ui55.tts.uiExportAudio)}
      </button>
      <h3>{l(...ui55.common.uiTimeline)}</h3>
      <select
        value={opts.strategy}
        onChange={(e) => {
          set({ ...opts, strategy: e.target.value as Placement['strategy'] })
          review(undefined)
        }}
      >
        {(['A1', 'new', 'speakers', 'gap', 'replace', 'preserve'] as const).map((x, i) => (
          <option value={x} key={x} disabled={i >= 4 && !d.placed}>
            {
              [
                'A1',
                l(...ui55.common.uiNewTrack),
                l(...ui55.tts.uiSpeakerTracks),
                l(...ui55.tts.uiFirstGapOnA1),
                l(...ui55.tts.uiReplaceGeneratedRipple),
                l(...ui55.tts.uiReplacePreserveLength)
              ][i]
            }
          </option>
        ))}
      </select>
      <select
        value={opts.origin}
        onChange={(e) => {
          set({ ...opts, origin: +e.target.value })
          review(undefined)
        }}
      >
        <option value="0">{l(...ui55.tts.uiStart)}</option>
        <option value={frame}>
          {l(...ui55.common.uiPlayhead)} · {frame}
        </option>
        {seq.workArea && <option value={seq.workArea.startFrame}>{l(...ui55.tts.uiWorkArea)}</option>}
        {seq.markers.map((x) => (
          <option key={x.id} value={x.frame}>
            {x.name}
          </option>
        ))}
        {d.placed && <option value={d.placed.origin}>{l(...ui55.tts.uiPrevious)}</option>}
      </select>
      <select
        value={opts.captions}
        onChange={(e) => {
          set({ ...opts, captions: e.target.value as Placement['captions'] })
          review(undefined)
        }}
      >
        <option value="original">{l(...ui55.tts.uiCaptionsOriginal)}</option>
        <option value="spoken">{l(...ui55.tts.uiCaptionsSpoken)}</option>
        <option value="off">{l(...ui55.tts.uiNoCaptions)}</option>
      </select>
      <label>
        <input
          type="checkbox"
          checked={opts.duck}
          onChange={(e) => {
            set({ ...opts, duck: e.target.checked })
            review(undefined)
          }}
        />
        {seq.autoMix ? l(...ui55.tts.uiRebuildAutoMix) : l(...ui55.tts.uiDuckMusic)}
      </label>
      <label>
        <input
          type="checkbox"
          checked={!!opts.fit}
          onChange={(e) => {
            set({ ...opts, fit: e.target.checked })
            review(undefined)
          }}
        />
        {l(...ui55.tts.uiRetimeV1StillsOnePerLine)}
      </label>
      <button
        disabled={!ready}
        data-testid="tts-plan"
        onClick={() =>
          run(async () => {
            const q = createNarrationPlan(p, d, opts),
              v = previewNarrationPlan(p, q)
            if (v.error || !v.project) throw Error(v.error)
            review(q)
          })
        }
      >
        {l(...ui55.tts.uiPreviewPlacement)}
      </button>
      {plan && plan.draft === d && (
        <div className="v-card">
          <small>
            {plan.timing.length} · {plan.seconds.toFixed(3)} s · {opts.origin} f
          </small>
          <button
            className="v-blue"
            data-testid="tts-apply"
            onClick={() =>
              run(async () => {
                const next = projectSchema.parse(applyNarrationPlan(project(), plan))
                program.pause()
                if (
                  !publish({ ...next, updatedAt: new Date().toISOString() }, { type: 'edit', label: 'audio' })
                )
                  throw Error('save')
                review(undefined)
                useWorkspaceStore.setState({ space: 'audio' })
              })
            }
          >
            {l(...ui55.tts.uiAddToTimeline)}
          </button>
          <button onClick={() => review(undefined)}>{l(...ui55.common.uiCancel)}</button>
        </div>
      )}
    </>
  )
}
