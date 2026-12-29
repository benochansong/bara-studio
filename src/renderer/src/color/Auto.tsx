import { ui55 } from '../i18n/labels'
import { useState, useEffect } from 'react'
import { useLabel } from '../components/engine/state'
import { matchModes, styles, koStyles, targets, type Match } from '../../../shared/color/auto'
import { policies, methods, type Request } from '../../../shared/color/plan'
import { preset, korean, names } from '../../../shared/color/presets'
import { freshGrade } from '../../../shared/color/model'
import { generate } from './batch'
import { set, useColor, accept, cancel, attempt, type Target } from './state'
import { Slider, Pick, title } from './Fields'
export function Auto({ v }: { v: Target }) {
  const l = useLabel(),
    ko = l('e', 'k') === 'k',
    { busy, plan, matchRef } = useColor(),
    [method, choose] = useState<Request['method']>('auto'),
    [policy, keep] = useState<Request['policy']>('preserve'),
    [style, look] = useState(1),
    [strength, power] = useState(0.8),
    [mode, select] = useState<Match>('combined'),
    [scope, where] = useState('selection'),
    [bars, skip] = useState(true),
    [custom, change] = useState(targets(14)),
    [pid, which] = useState(2),
    [lut, selectLut] = useState('')
  useEffect(() => {
    if (matchRef) {
      choose('reference')
      set({ matchRef: false })
    }
  }, [matchRef])
  const { ref, c, ids, all, lib } = v
  const targetsList = all.filter(
    (x) =>
      scope === 'all' ||
      (scope === 'track' && x.t === v.t) ||
      (scope === 'selection' && (ids.length ? ids.includes(x.c.id) : x.c === c)) ||
      (scope === 'current' && x.c === c)
  )
  const run = () => {
    const g = freshGrade('temp')
    g.lut.id = lut || lib.luts[0]?.id || ''
    if (method === 'lut' && !g.lut.id) throw Error('missingLut')
    return generate(
      {
        method,
        style,
        strength,
        mode,
        ids: targetsList.map((x) => x.c.id),
        policy,
        ref: method === 'reference' ? ref?.stats : undefined,
        referenceAssetId: method === 'reference' ? ref?.id : method === 'selected' ? c?.id : undefined,
        stack: method === 'preset' ? [preset(pid, 'temp')] : method === 'lut' ? [g] : c?.grades,
        custom: style === 14 ? custom : undefined
      },
      bars
    )
  }
  if (busy)
    return (
      <>
        <progress value={busy} />
        <button onClick={cancel}>{l(...ui55.common.uiCancel)}</button>
      </>
    )
  if (plan)
    return (
      <>
        <strong>
          {l(...ui55.color.uiColorPlan)} · {plan.targetClipIds.length}
        </strong>
        <p>
          {l(...ui55.color.uiReadySkippedExisting)}　{plan.generatedGrades.length} /{' '}
          {plan.preservedGrades.length} / {plan.existing}
        </p>
        <p>
          {l(...ui55.color.uiReviewFailed)}　{plan.warnings.length} / {plan.conflicts.length} · ◆{' '}
          {plan.generatedKeyframes}
        </p>
        <p>
          {plan.method === 'reference' ? ref?.name : plan.method} · {plan.policy} ·{' '}
          {Math.round(100 * plan.strength)}%
        </p>
        <button disabled={!plan.validationResult} onClick={accept}>
          {l(...ui55.color.uiApplyPlan)}
        </button>
        <button onClick={cancel}>{l(...ui55.common.uiCancel)}</button>
        <details open>
          <summary>EV · {l(...ui55.color.uiEstimate)}</summary>
          {[...plan.conflicts, ...plan.generatedGrades.map((x) => x.id)].map((id) => {
            const g = plan.generatedGrades.find((x) => x.id === id)?.stack[0]
            return (
              <p key={id}>
                {plan.warnings.includes(id) ? '⚠ ' : ''}
                {all.find((x) => x.c.id === id)?.c.name} · {g ? g.basic.exposure.toFixed(2) + ' EV' : '×'}
              </p>
            )
          })}
        </details>
      </>
    )
  return (
    <>
      <Pick
        name={l(...ui55.color.uiMethod)}
        values={methods}
        value={method}
        on={(m) => {
          choose(m)
          select('combined')
        }}
        labels={
          ko
            ? [
                '자동 보정',
                '기준 이미지 일치',
                '그룹 평균',
                '선택 클립에 일치',
                '동일 보정 복사',
                '프리셋',
                'LUT'
              ]
            : [
                'Auto color',
                'Match reference',
                'Group average',
                'Match current clip',
                'Same grade',
                'Preset',
                'LUT'
              ]
        }
      />
      <Pick
        name={l(...ui55.color.uiTargets)}
        values={['current', 'selection', 'track', 'all']}
        labels={ko ? ['현재', '선택', '트랙', '전체'] : ['Current', 'Selection', 'Track', 'All']}
        value={scope}
        on={where}
      />
      <p>
        {l(...ui55.color.uiTargetsExisting)}　{targetsList.length} /{' '}
        {targetsList.filter((x) => x.c.grades?.length).length}
      </p>
      <Pick
        name={l(...ui55.color.uiExisting)}
        values={policies}
        value={policy}
        on={keep}
        labels={
          ko
            ? ['기존 보정 보호', '기존 보정 교체', '보정 추가', '미보정만', '자동 보정만 교체']
            : ['Preserve existing', 'Replace existing', 'Append', 'Unedited only', 'Replace auto only']
        }
      />
      {method === 'reference' && (
        <button onClick={() => set({ page: 'refs' })}>
          {ref?.name ?? l(...ui55.color.uiChooseReference)}
        </button>
      )}
      {method === 'preset' && (
        <Pick
          name="Preset"
          value={String(pid)}
          values={names.map((_, i) => String(i + 1))}
          on={(a) => which(+a)}
          labels={ko ? korean : names}
        />
      )}
      {method === 'lut' && (
        <Pick
          name="LUT"
          value={lut}
          values={lib.luts.map((x) => x.id)}
          labels={lib.luts.map((x) => x.name)}
          on={selectLut}
        />
      )}
      {!['same', 'preset', 'lut'].includes(method) && (
        <>
          <Pick
            name={l(...ui55.color.uiMatch)}
            value={mode}
            values={
              method === 'auto' ? matchModes.filter((k) => k !== 'statistics' && k !== 'tonal') : matchModes
            }
            on={select}
            labels={
              ko
                ? [
                    '종합',
                    '노출',
                    '대비',
                    '화이트 밸런스',
                    '채도',
                    ...(method === 'auto' ? [] : ['색상 통계', '톤 분포']),
                    '그림자',
                    '하이라이트',
                    '검정',
                    '흰색'
                  ]
                : matchModes
                    .filter((k) => method !== 'auto' || !['statistics', 'tonal'].includes(k))
                    .map((k) => title(k, l))
            }
          />
          <Pick
            name={l(...ui55.common.uiStyle)}
            values={styles}
            labels={ko ? koStyles : styles}
            value={styles[style]}
            on={(k) => look(styles.indexOf(k))}
          />
          {style === 14 &&
            Object.entries(custom).map(([k, value]) => (
              <Slider
                key={k}
                live={false}
                path={k}
                value={value}
                min={k === 'temperature' ? -100 : 0}
                max={k === 'temperature' ? 100 : k === 'limit' ? 5 : 1}
                reset={Reflect.get(targets(14), k)}
                on={(a) => change({ ...custom, [k]: a })}
              />
            ))}
          <button aria-pressed={bars} onClick={() => skip(!bars)}>
            {l(...ui55.color.uiSkipNearBlack)}
          </button>
        </>
      )}
      <Slider live={false} path="strength" min={0} max={1} value={strength} reset={0.8} on={power} />
      {[0.2, 0.5, 0.8, 1].map((v, i) => (
        <button key={i} onClick={() => power(v)}>
          {(ko ? ['최소', '약', '보통', '강'] : ['Minimal', 'Subtle', 'Normal', 'Strong'])[i]}
        </button>
      ))}
      <p>
        <button disabled={!targetsList.length} onClick={() => attempt(run)}>
          {l(...ui55.color.uiAnalyzePreview)}
        </button>
      </p>
    </>
  )
}
