import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { useLabel } from '../components/engine/state'
import type { AudioAutomationPlan as Plan, Issue } from '../../../shared/duck/model'
import { context, commit } from './state'
import { useProjectStore, useSelectionStore } from '../stores/editor'
import { match } from '../../../shared/duck/plan'
import { send } from '../audio/playback'
import { bounds } from '../../../shared/audio/clock'
import { move, trim } from '../../../shared/audio/edit'
import { isSound } from '../../../shared/audio/model'
import { isSpeech } from '../../../shared/duck/detect'
const names: Record<string, [string, string]> = {
  absent: ['Missing input · check clips', '입력 없음 · 클립 확인'],
  mismatch: ['Silent cue · verify timing', '무음 자막 · 시간 확인'],
  peak: ['True peak · lower gain', '트루 피크 · 이득 낮추기'],
  clip: ['Clipping · reduce gain', '클리핑 · 이득 낮추기'],
  stereo: ['Stereo imbalance · check pan', '좌우 불균형 · 팬 확인'],
  missing: ['No voice · check source', '발화 없음 · 소스 확인'],
  deep: ['Deep reduction · lower cap', '과도한 감소 · 상한 조절'],
  jump: ['Level jump · add fade', '급격한 변화 · 페이드 확인'],
  weak: ['Weak voice · level', '작은 음성 · 균일화'],
  silence: ['Long silence · review', '긴 무음 · 확인'],
  boost: ['High boost · reduce', '큰 증폭 · 낮추기'],
  pumping: ['Pumping risk · increase hold', '펌핑 위험 · 유지 늘리기'],
  collision: ['Peak collision · trim', '피크 충돌 · 이득 조절'],
  voices: ['Voices · review timing', '다중 음성 · 시점 확인'],
  beds: ['Music layers · check overlap', '다중 배경음악 · 겹침 확인'],
  music: ['Music · check depth', '음악 · 감소량 확인'],
  ambient: ['Ambient · check depth', '환경음 · 감소량 확인'],
  effects: ['Effects · check timing', '효과음 · 타이밍 확인']
}
export function Report({
  p,
  jump,
  set,
  fail
}: {
  p: Plan
  jump: (n: number) => void
  set: (p: Plan) => void
  fail: (e: unknown) => void
}) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    project = useProjectStore((s) => s.project),
    selection = useSelectionStore((s) => s.clipIds)
  const [scope, pick] = useState('MASTER'),
    [ref, save] = useState<number>(),
    [result, display] = useState(''),
    [page, show] = useState(0)
  const rows = [...p.warnings, ...p.conflicts],
    offset = Math.min(page, Math.max(0, rows.length - 1))
  const label = (x: Issue) => l(...(names[x.kind] ?? [x.kind, x.kind]))
  function effect(short: boolean) {
    const { items, settings, seq } = context(project),
      ch = items.find((x) => selection.includes(x.clip.id))
    if (
      !ch ||
      !isSound(ch.clip) ||
      !p.config.roles.some((r) => r.kind === 'effects' && r.id === ch.track.id && !r.protect)
    )
      throw Error('selection')
    const c = ch.clip,
      t = seq.tracks.find((x) => x.id === c.trackId)!
    if (t.locked || c.linkedGroupId || c.audio.edit?.locked) throw Error('locked')
    const b = bounds(c, settings),
      v = short
        ? trim(c, settings, 0, Math.round(0.8 * b.length))
        : move(c, settings, b.start + Math.round(0.2 * p.hz))
    const span = bounds(v, settings)
    if (
      t.clips
        .filter(isSound)
        .some(
          (a) =>
            a !== c &&
            a.id !== c.id &&
            bounds(a, settings).start < span.end &&
            bounds(a, settings).end > span.start
        )
    )
      throw Error('collision')
    commit({
      ...seq,
      tracks: seq.tracks.map((x) =>
        x === t ? { ...t, clips: t.clips.map((a) => (a.id === c.id ? v : a)) } : x
      )
    })
  }
  async function loud(action: string) {
    const { items, settings, board, length } = context(project)
    const use = scope === 'clips' ? items.filter((x) => selection.includes(x.clip.id)) : items
    if (!use.length) throw Error('empty')
    const r = await send({
      op: 'loudness',
      items: use,
      settings,
      board,
      token: crypto.randomUUID(),
      start: 0,
      count: length,
      options: scope === 'MASTER' || scope === 'clips' ? {} : { mixerTap: { ids: [scope], stage: 'postPan' } }
    })
    if (r.loud?.integrated == null) throw Error('silent')
    const i = r.loud.integrated,
      tp = r.loud.truePeak ?? -180
    if (action === 'ref') save(i)
    const { gain, limited } = match({ ...p.config, target: ref ?? p.config.target }, { i, tp })
    display(
      i + ' LUFS · ' + tp + ' dBTP · ' + gain.toFixed(1) + ' dB ' + (limited ? l(...ui55.duck.uiLimited) : '')
    )
    if (action !== 'match') return
    const next =
      scope === 'clips'
        ? use.flatMap(({ clip, track }) => {
            if (!isSound(clip)) return []
            const b = bounds(clip, settings)
            return [
              {
                id: track.id,
                clipId: clip.id,
                startSample: b.start,
                endSample: b.end,
                gain,
                fade: Math.round(p.hz * 0.005)
              }
            ]
          })
        : [{ id: scope, startSample: 0, endSample: length, fade: 0, gain }]
    set({
      ...p,
      loudnessResults: [],
      mixerAdjustments: [
        ...p.mixerAdjustments.filter(
          (a) =>
            !next.some(
              (b) =>
                a.id === b.id &&
                a.clipId === ('clipId' in b ? b.clipId : undefined) &&
                a.startSample === b.startSample &&
                a.endSample === b.endSample
            )
        ),
        ...next
      ]
    })
  }
  return (
    <>
      <p>
        {l(...ui55.duck.uiSpeech)} {p.voiceRegions.filter(isSpeech).length} ·{' '}
        {(
          p.voiceRegions.filter(isSpeech).reduce((n, r) => n + r.endSample - r.startSample, 0) / p.hz
        ).toFixed(1)}{' '}
        s · {l(...ui55.duck.uiPoints)} {p.generatedEnvelopes.reduce((n, a) => n + a.points.length, 0)}
      </p>
      {p.generatedEnvelopes.map((e) => (
        <small key={e.id}>
          {e.targetTrackId} −{e.appliedReductionDb.toFixed(1)} dB　
        </small>
      ))}
      {p.loudnessResults.map((a, i) => (
        <p key={i}>
          I {a.i} · S {a.s} · M {a.m} LUFS
          <br />
          LRA {a.lra} · {a.peak.toFixed(1)} dBFS · {a.tp} dBTP
          <br />
          {a.gain.toFixed(1)} dB {a.limited && l(...ui55.duck.uiGainLimited)}
        </p>
      ))}
      <details>
        <summary>{l(...ui55.duck.uiMatchBySource)}</summary>
        <select value={scope} onChange={(e) => pick(e.target.value)}>
          <option>MASTER</option>
          <option value="clips">{l(...ui55.duck.uiSelectedClips)}</option>
          {p.config.roles
            .filter((r) => r.id !== '@estimate')
            .map((a) => (
              <option key={a.id}>{a.id}</option>
            ))}
        </select>
        <button onClick={() => void loud('analyze').catch(fail)}>{l(...ui55.common.uiMeasure)}</button>
        <button onClick={() => void loud('ref').catch(fail)}>
          {l(...ui55.common.uiReference)} {ref}
        </button>
        <button onClick={() => void loud('match').catch(fail)}>{l(...ui55.duck.uiMatch)}</button>
        <small>{result}</small>
      </details>
      <details>
        <summary>{l(...ui55.duck.uiSelectedEffect)}</summary>
        {[true, false].map((s) => (
          <button
            key={String(s)}
            onClick={() => {
              try {
                effect(s)
              } catch (e) {
                fail(e)
              }
            }}
          >
            {s ? l(...ui55.duck.uiTrim20) : l(...ui55.duck.uiShift200Ms)}
          </button>
        ))}
      </details>
      <details>
        <summary>{l(...ui55.common.uiSignalAnalysis)}</summary>
        {p.analysisResults.map((a) => (
          <p key={a.id}>
            {a.id} · RMS {a.rms.toFixed(1)} dB
            <br />
            {a.peakAt != null && (
              <button onClick={() => jump(a.peakAt!)}>
                {l(...ui55.duck.uiPeak)} {a.peak.toFixed(1)} dB · {(a.peakAt / p.hz).toFixed(3)} s
              </button>
            )}
            <br />
            {l(...ui55.duck.uiNoiseBand)} {a.floor.toFixed(1)} / {a.band.toFixed(1)} dB
          </p>
        ))}
      </details>
      <h4>
        {l(...ui55.duck.uiQualityOverlaps)} · {rows.length}
      </h4>
      <button
        aria-label={uiText55('aPrevious')}
        disabled={!offset}
        onClick={() => show(Math.max(0, offset - 25))}
      >
        ‹
      </button>{' '}
      {offset + Number(!!rows.length)}–{Math.min(rows.length, offset + 25)}{' '}
      <button
        aria-label={uiText55('aNext')}
        disabled={offset + 25 >= rows.length}
        onClick={() => show(offset + 25)}
      >
        ›
      </button>
      {rows.slice(offset, offset + 25).map((x, i) => (
        <button data-issue={x.severity} key={i} onClick={() => jump(x.peakAt ?? x.startSample)}>
          {label(x)}
          <br />
          {x.a} {x.b} · {(x.startSample / p.hz).toFixed(1)}–{(x.endSample / p.hz).toFixed(1)} s ·{' '}
          {x.value.toFixed(1)} dB {x.band != null ? ' / ' + x.band.toFixed(1) : ''}
        </button>
      ))}
    </>
  )
}
