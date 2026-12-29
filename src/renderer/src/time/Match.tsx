import { ui55 } from '../i18n/labels'
import { active, contentLength, type Project, type TimelineClip } from '../../../shared/project'
import { styles, style } from '../../../shared/time/presets'
import { allocations, methods, type Match } from '../../../shared/time/model'
import type { Action } from '../../../shared/time/plan'
import { end, rate } from '../../../shared/transitions/timing'
import { useLabel } from '../components/engine/state'
import { program } from '../preview/transport'
import { Num, Check, Pick } from './Fields'
import css from './time.module.css'
export function Matching({
  p,
  a,
  clips,
  on
}: {
  p: Project
  a: Action
  clips: TimelineClip[]
  on: (v: Partial<Action>) => void
}) {
  const l = useLabel(),
    s = active(p),
    m = a.match!,
    fps = rate(p),
    update = (v: Partial<Match>) => on({ match: { ...m, ...v } })
  const sources = s.tracks.flatMap((t) => t.clips.filter((c) => c.type === 'audio'))
  const add = (label: string, start: number, end: number, id?: string) => ({ label, start, end, id })
  const { inFrame, outFrame } = program.get()
  const ranges = [
    ...sources.map((c) =>
      add(l(...ui55.common.uiAudio) + ' · ' + c.name + ' @ ' + c.startFrame, c.startFrame, end(c), c.id)
    ),
    ...(inFrame !== null && outFrame !== null ? [add('In / Out', inFrame, outFrame)] : []),
    ...s.markers.map((v, i) =>
      add(v.name, v.frame, v.frame + (v.durationFrames ?? (s.markers[i + 1]?.frame ?? v.frame) - v.frame))
    ),
    ...(s.captions?.tracks.flatMap((t) =>
      t.cues.map((c) => add(t.name + ' · ' + c.text.slice(0, 32), c.startFrame, c.endFrame))
    ) ?? []),
    add(
      l(...ui55.time.uiVideoRange),
      Math.min(...clips.map((c) => c.startFrame)),
      Math.max(...clips.map(end))
    ),
    add(l(...ui55.time.uiWholeSequence), 0, contentLength(s))
  ].filter((x) => x.end > x.start)
  return (
    <>
      <div className={css.grid}>
        <label>
          {l(...ui55.time.uiTargetRange)}
          <select
            aria-label={l(...ui55.time.uiTargetRange)}
            value={ranges.findIndex(
              (v) => v.start === a.position && v.end - v.start === a.frames && v.id === a.referenceAudioId
            )}
            onChange={(e) => {
              const v = ranges[+e.target.value]
              on({ referenceAudioId: v?.id, frames: v ? v.end - v.start : a.frames, position: v?.start })
            }}
          >
            <option value="-1">{l(...ui55.common.uiCustom2)}</option>
            {ranges.map((v, i) => (
              <option key={i} value={i}>
                {v.label} · {+((v.end - v.start) / fps).toFixed(3)} s
              </option>
            ))}
          </select>
        </label>
        <Num
          label={l(...ui55.common.uiTargetSeconds)}
          v={a.frames / fps}
          on={(v) => on({ frames: Math.round(v * fps), referenceAudioId: undefined })}
        />
        <label>
          {l(...ui55.common.uiContent)}
          <select value={m.style} onChange={(e) => on({ match: style(+e.target.value) })}>
            {styles.map((s, i) => (
              <option key={s} value={i}>
                {l(
                  s,
                  '다큐멘터리|경제 뉴스|교육|순위|산업 공정|스포츠 분석|시네마|여행|쇼츠|사용자 지정'.split(
                    '|'
                  )[i]
                )}
              </option>
            ))}
          </select>
        </label>
        <Pick
          label={l(...ui55.time.uiStrategy)}
          items={methods}
          v={m.strategy}
          en="Speed only|Trim only|Freeze extension|Loop extension|Images only|Balanced|Custom"
          ko="속도만|트림만|정지 연장|반복 연장|이미지만|균형|사용자 지정"
          on={(strategy) => update({ strategy })}
        />
        <Pick
          label={l(...ui55.time.uiAllocation)}
          items={allocations}
          v={m.allocation}
          ko="균등|원본 비례|중요도|기존 비율|최소 속도 변화|직접 가중치"
          on={(allocation) => update({ allocation })}
        />
        <Num label={l(...ui55.time.uiMinimumSpeed)} v={m.min} on={(min) => update({ min })} />
        <Num label={l(...ui55.time.uiMaximumSpeed)} v={m.max} on={(max) => update({ max })} />
        <Num
          label={l(...ui55.time.uiMinimumFrames)}
          v={m.minimum}
          on={(minimum) => update({ minimum })}
          step={1}
        />
        <Num
          label={l(...ui55.time.uiMaximumFrames)}
          v={m.maximum}
          on={(maximum) => update({ maximum })}
          step={1}
        />
      </div>
      {m.strategy === 'custom' && (
        <div className={css.line}>
          {l(...ui55.time.uiClickInPriorityOrder)}
          {(['image', 'speed', 'trim', 'hold', 'loop'] as const).map((k, i) => (
            <button
              key={k}
              aria-pressed={m.priority.includes(k)}
              onClick={() =>
                update({
                  priority: m.priority.includes(k) ? m.priority.filter((x) => x !== k) : [...m.priority, k]
                })
              }
            >
              {m.priority.includes(k) ? m.priority.indexOf(k) + 1 : ''}{' '}
              {l(k, ['이미지', '속도', '트림', '정지', '반복'][i])}
            </button>
          ))}
        </div>
      )}
      <details>
        <summary>{l(...ui55.time.uiIndividualLimitsAndWeights)}</summary>
        {clips.slice(0, 500).map((c) => {
          const r = a.rules?.[c.id],
            edit = (k: string, n: number | boolean) => on({ rules: { ...a.rules, [c.id]: { ...r, [k]: n } } })
          return (
            <section key={c.id}>
              <b>{c.name}</b>
              <div className={css.grid}>
                <Num label={l(...ui55.time.uiWeight)} v={r?.weight ?? 1} on={(n) => edit('weight', n)} />
                <Num label={l(...ui55.common.uiMin)} v={r?.min ?? m.minimum} on={(n) => edit('min', n)} />
                <Num label={l(...ui55.common.uiMax)} v={r?.max ?? m.maximum} on={(n) => edit('max', n)} />
                <Check label={l(...ui55.common.uiExclude)} v={r?.locked} on={(n) => edit('locked', n)} />
              </div>
            </section>
          )
        })}
      </details>
    </>
  )
}
