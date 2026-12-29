import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { WandSparkles, Layers3 } from 'lucide-react'
import { active } from '../../../shared/project'
import { defaults, styles, type Auto } from '../../../shared/camera/model'
import { planSteps, targets, scopes, type Scope } from '../../../shared/camera/plan'
import { names } from '../../../shared/camera/presets'
import { useProjectStore, useSelectionStore } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { useLibrary } from '../features/media'
import { clear, proposePlan, useCamera, setCamera, state, saveSettings } from './state'
import { Group, Pick, Check, Value, Strength, Ease } from './Controls'
import s from './camera.module.css'
export function Batch() {
  const l = useLabel(),
    { project: p, offline, revision } = useProjectStore(),
    { clipIds, trackIds, clipId } = useSelectionStore(),
    seq = active(p)
  const [scope, setScope] = useState<Scope>(clipIds.length > 1 ? 'selected' : 'images'),
    [track, setTrack] = useState('')
  const [a, set] = useState<Auto>(() => ({ ...(p.autoMotion ?? defaults), policy: 'preserve' }))
  const { plan, progress, draft } = useCamera()
  const change = (x: Partial<Auto>) => {
    if (plan) clear()
    set({ ...a, ...x })
  }
  const tr =
    track ||
    trackIds[0] ||
    seq.tracks.find((t) => t.clips.some((c) => c.id === clipId))?.id ||
    seq.tracks[0]?.id ||
    ''
  const ids = targets(p, scope, scope === 'clip' && clipId ? [clipId] : clipIds, tr)
  const name = (i: number) => (i < 0 ? l(...ui55.camera.uiStill) : l(names[i][0], names[i][1]))
  async function run(settings: Auto) {
    clear()
    setCamera({ progress: 0 })
    try {
      const steps = planSteps(p, revision, ids, settings, offline)
      for (;;) {
        const step = steps.next()
        if (step.done) {
          useLibrary.setState({ source: false })
          proposePlan(step.value)
          break
        }
        setCamera({ progress: step.value })
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
        if (state().progress < 0 || useProjectStore.getState().revision !== revision) return
      }
    } catch {
      clear()
      setCamera({ issue: 'cameraInvalid' })
    }
  }
  const counts = new Map<number, number>()
  plan?.generatedMotions.forEach(({ motion: m }) => counts.set(m.preset, (counts.get(m.preset) ?? 0) + 1))
  return (
    <Group title={l(...ui55.camera.uiAutoMotion)} icon={<WandSparkles size={14} />}>
      <fieldset disabled={!!draft || progress >= 0}>
        <Pick
          label={l(...ui55.common.uiScope)}
          options={scopes}
          value={scope}
          labels={l(
            'Selected clip|Selected clips|Selected track|All image clips|Entire sequence',
            '현재 클립|선택 클립 전체|선택 트랙|모든 이미지|전체 시퀀스'
          ).split('|')}
          on={(v) => {
            setScope(v)
            clear()
          }}
        />
        {scope === 'track' && (
          <Pick
            label={l(...ui55.common.uiTrack)}
            options={seq.tracks.map((t) => t.id)}
            labels={seq.tracks.map((t) => t.name)}
            value={tr}
            on={(x) => {
              setTrack(x)
              clear()
            }}
          />
        )}
        <Pick
          label={l(...ui55.common.uiStyle)}
          options={styles}
          value={a.style}
          labels={l(
            'Documentary|Educational|Economic News|Ranking Video|Cinematic|Emotional|Dynamic|Minimal|Random|Custom',
            '다큐멘터리|교육|경제 뉴스|순위 영상|시네마틱|감성적|역동적|최소|무작위|사용자 지정'
          ).split('|')}
          on={(style) => change({ style })}
        />
        <Strength value={a.intensity} on={(intensity) => change({ intensity })} />
        <Value
          label={l(...ui55.camera.uiRandomSeed)}
          range={false}
          n={a.seed}
          max={4294967295}
          step={1}
          change={(seed) => change({ seed })}
        />
        <Check
          label={l(...ui55.common.uiAvoidRepetition)}
          value={a.avoid}
          on={(avoid) => change({ avoid })}
        />
        <Pick
          label={l(...ui55.camera.uiExisting)}
          options={['preserve', 'empty', 'merge', 'replace'] as const}
          value={a.policy}
          labels={l(
            'Preserve existing|Only empty clips|Merge compatible|Replace camera',
            '기존 모션 보호|빈 클립만|호환 채널 병합|카메라 교체'
          ).split('|')}
          on={(policy) => change({ policy })}
        />
        {a.policy === 'replace' && (
          <p className={s.warn}>{l(...ui55.camera.uiReplacesCameraPathsBaseTransformAnd)}</p>
        )}
        {a.style === 'custom' && (
          <>
            <Value label={l(...ui55.camera.uiStillRatio)} n={a.still} change={(still) => change({ still })} />
            <Value
              label={l(...ui55.common.uiSpeed)}
              n={a.speed}
              min={0.1}
              max={4}
              change={(speed) => change({ speed })}
            />
            <Value
              label={l(...ui55.camera.uiRollLimit)}
              n={a.roll}
              max={90}
              change={(roll) => change({ roll })}
            />
            <Ease value={a.easing} on={(easing) => change({ easing })} />
            <Group title={l(...ui55.camera.uiPresetPool) + ' · ' + a.pool.length}>
              {names.map((_, i) => (
                <Check
                  key={i}
                  label={name(i)}
                  value={a.pool.includes(i)}
                  on={(v) => change({ pool: v ? [...a.pool, i] : a.pool.filter((j) => j !== i) })}
                />
              ))}
            </Group>
            <button onClick={() => saveSettings({ autoMotion: a })}>
              {l(...ui55.camera.uiSaveCustomSettings)}
            </button>
          </>
        )}
        <div className={s.actions}>
          <button className={s.primary} disabled={!ids.length} data-generate="" onClick={() => run(a)}>
            {plan ? l(...ui55.common.uiRegenerate) : l(...ui55.common.uiGenerate)} · {ids.length}
          </button>
          <button
            disabled={!ids.length}
            onClick={() => {
              const b = { ...a, seed: crypto.getRandomValues(new Uint32Array(1))[0] }
              set(b)
              void run(b)
            }}
          >
            {l(...ui55.common.uiShuffle)}
          </button>
        </div>
      </fieldset>
      {draft && <p>{l(...ui55.camera.uiApplyOrCancelTheClipDraft)}</p>}
      {progress >= 0 && <progress value={progress} max="1" />}
      {plan && (
        <div data-batch="" className={s.report}>
          <b>
            <Layers3 size={13} /> {l(...ui55.camera.uiBatchMotion)}
          </b>
          {l('Total|Eligible|Excluded|Existing motion|Keyframes', '전체|적용 가능|제외|기존 모션|키프레임')
            .split('|')
            .map((t, i) => (
              <div key={t} className={s.row}>
                {t}
                <strong>
                  {
                    [
                      plan.targetClipIds.length,
                      plan.generatedMotions.length,
                      plan.conflicts.length,
                      plan.existing,
                      plan.generatedKeyframes
                    ][i]
                  }
                </strong>
              </div>
            ))}
          {!!plan.conflicts.length && (
            <p className={s.warn}>{l(...ui55.camera.uiSkippedProtectedMissingOrIncompatibleClips)}</p>
          )}
          {plan.warnings.includes('alpha') && (
            <p className={s.warn}>{l(...ui55.camera.uiCheckTransparentEdges)}</p>
          )}
          {plan.warnings.includes('low') && (
            <p className={s.warn}>{l(...ui55.camera.uiLowResolutionLimitedZoom)}</p>
          )}
          <hr />
          {[...counts].map(([i, n]) => (
            <div className={s.row} key={i}>
              {name(i)}
              <span>{n}</span>
            </div>
          ))}
        </div>
      )}
    </Group>
  )
}
