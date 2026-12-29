import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { active } from '../../../shared/project'
import { styles, type Auto } from '../../../shared/transitions/model'
import { generate, profile, targets, scopes } from '../../../shared/transitions/plan'
import { labels } from '../../../shared/transitions/registry'
import { useProjectStore, useSelectionStore } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { Pick, Group, Value, Check } from '../camera/Controls'
import { clear, commit, get, previewBatch, problem, set, store, useFX } from './state'
import { CurveMenu } from './Curve'
import s from '../camera/camera.module.css'
export function Batch() {
  const { project: p, revision, offline } = useProjectStore(),
    { clipIds, trackIds } = useSelectionStore(),
    { plan, progress, key } = useFX(),
    l = useLabel()
  const tracks = active(p).tracks.filter((t) => t.kind === 'video')
  const [scope, select] = useState<(typeof scopes)[number]>(clipIds.length > 1 ? 'selected' : 'sequence')
  const [tr, pick] = useState(trackIds[0] ?? tracks.find((t) => t.clips.length)?.id ?? '')
  const [a, change] = useState<Auto>(() => ({ ...(p.autoTransition ?? profile()), policy: 'preserve' }))
  const points = targets(p, scope, clipIds, tr, key)
  const update = (v: Partial<Auto>) => {
    clear()
    change({ ...a, ...v })
  }
  const [preset, choose] = useState('1')
  const names = labels.map((pair) => l(pair[0], pair[1]))
  const one = +preset - 1
  async function run(options: Auto) {
    clear()
    set({ progress: 0 })
    try {
      const steps = generate(p, revision, points, options, offline)
      for (;;) {
        const step = steps.next()
        if (step.done) {
          previewBatch(step.value)
          return
        }
        set({ progress: step.value })
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
        if (get().progress < 0 || store().revision !== revision) return
      }
    } catch {
      set({ progress: -1 })
      problem()
    }
  }
  const counts = new Map<number, number>()
  for (const t of plan?.generatedTransitions ?? []) counts.set(t.presetId, (counts.get(t.presetId) ?? 0) + 1)
  const previous =
    active(p).transitions?.filter((t) =>
      points.some((c) => c.out?.id === t.outgoingClipId && c.into?.id === t.incomingClipId)
    ).length ?? 0
  return (
    <div className={s.body}>
      <fieldset disabled={progress >= 0}>
        <Pick
          label={l(...ui55.common.uiScope)}
          value={scope}
          options={scopes}
          labels={l(
            'Selected cut|Selected clips|Selected track|Visible video tracks|Entire sequence',
            '선택 컷|선택 클립|선택 트랙|표시된 비디오 트랙|전체 시퀀스'
          ).split('|')}
          on={(v) => {
            clear()
            select(v)
          }}
        />
        {scope === 'track' && (
          <Pick
            label={l(...ui55.common.uiTrack)}
            options={tracks.map((t) => t.id)}
            labels={tracks.map((t) => t.name)}
            value={tr}
            on={(v) => {
              clear()
              pick(v)
            }}
          />
        )}
        <Pick
          label={l(...ui55.common.uiStyle)}
          value={a.style}
          options={styles}
          labels={l(
            'Documentary|Educational|Economic News|Ranking Video|Cinematic|Emotional|Dynamic|Shorts|Minimal|Custom',
            '다큐멘터리|교육|경제 뉴스|순위 영상|시네마틱|감성적|역동적|쇼츠|최소|사용자 지정'
          ).split('|')}
          on={(style) => update({ ...profile(style, a.seed), policy: a.policy })}
        />
        <Value
          label={l(...ui55.transitions.uiApplyRatio)}
          n={a.ratio}
          change={(ratio) => update({ ratio })}
        />
        <Value
          label={l(...ui55.common.uiIntensity)}
          n={a.intensity}
          change={(intensity) => update({ intensity })}
        />
        <Value
          label={l(...ui55.transitions.uiMinSeconds)}
          n={a.min}
          min={0.01}
          max={a.max}
          change={(min) => update({ min })}
        />
        <Value
          label={l(...ui55.common.uiMaxSeconds)}
          n={a.max}
          min={a.min}
          max={10}
          change={(max) => update({ max })}
        />
        <Value
          label={l(...ui55.common.uiSeed)}
          n={a.seed}
          step={1}
          max={4294967295}
          range={false}
          change={(seed) => update({ seed })}
        />
        <Check
          label={l(...ui55.transitions.uiMatchCameraMotion)}
          value={a.aware}
          on={(aware) => update({ aware })}
        />
        <Check
          label={l(...ui55.common.uiAvoidRepetition)}
          value={a.avoid}
          on={(avoid) => update({ avoid })}
        />
        <Pick
          label={l(...ui55.transitions.uiExisting)}
          options={['preserve', 'empty', 'auto', 'replace']}
          value={a.policy}
          labels={l(
            'Preserve existing|Empty cuts only|Replace auto only|Replace existing',
            '기존 보호|빈 컷만|자동 생성만 교체|기존 교체'
          ).split('|')}
          on={(policy) => update({ policy })}
        />
        {['auto', 'replace'].includes(a.policy) && (
          <p className={s.warn}>{l(...ui55.transitions.uiPlainCutsRemovePriorEffectsWithin)}</p>
        )}
        <Group title={l(...ui55.transitions.uiPresetWeights)}>
          <CurveMenu value={a.easing} on={(easing) => update({ easing })} />
          <Pick
            label={l(...ui55.common.uiPreset)}
            options={names.map((_, i) => String(i + 1))}
            blocked={['9', '10', '46']}
            value={preset}
            on={choose}
            labels={names}
          />
          <Value
            label={l(...ui55.common.uiWeight)}
            n={a.weights[one]}
            max={100}
            step={1}
            change={(v) => update({ weights: a.weights.map((n, i) => (i === one ? v : n)) })}
          />
          {a.weights.map(
            (n, i) =>
              n > 0 && (
                <div className={s.row} key={i}>
                  {names[i]}
                  <strong>{n}</strong>
                </div>
              )
          )}
          <button onClick={() => commit({ ...p, autoTransition: a })}>
            {l(...ui55.common.uiSaveSettings)}
          </button>
        </Group>
        <div className={s.actions}>
          <button
            data-auto-generate=""
            className={s.primary}
            disabled={!points.length}
            onClick={() => run(a)}
          >
            {plan ? l(...ui55.common.uiRegenerate) : l(...ui55.common.uiGenerate)} · {points.length}
          </button>
          <button
            disabled={!points.length}
            onClick={() => {
              const next = { ...a, seed: crypto.getRandomValues(new Uint32Array(1))[0] }
              change(next)
              void run(next)
            }}
          >
            {l(...ui55.common.uiShuffle)}
          </button>
        </div>
      </fieldset>
      {progress >= 0 && <progress value={progress} max="1" />}
      {plan && (
        <div className={s.report} data-fx-stats="">
          {l(
            'Clips|Cuts|Eligible|Plain cuts|New|Existing|Excluded|Shortened or skipped|Protected',
            '클립|컷|적용 가능|일반 컷|신규|기존|제외|단축 또는 생략|보호'
          )
            .split('|')
            .map((label, i) => (
              <div key={label} className={s.row}>
                {label}
                <strong>
                  {
                    [
                      plan.targetClipIds.length,
                      points.length,
                      points.length - plan.excludedCuts.length,
                      plan.plain.length,
                      plan.generatedTransitions.length,
                      previous,
                      plan.excludedCuts.length,
                      plan.warnings.length,
                      plan.conflicts.length
                    ][i]
                  }
                </strong>
              </div>
            ))}
          <hr />
          {[...counts].map(([id, n]) => (
            <div className={s.row} key={id}>
              {names[id - 1]}
              <span>{n}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
