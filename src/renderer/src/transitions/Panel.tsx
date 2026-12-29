import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { Blend, X } from 'lucide-react'
import { active } from '../../../shared/project'
import {
  registry,
  standard,
  durationOptions,
  frames,
  settings,
  controls
} from '../../../shared/transitions/registry'
import { cuts, keyOf, rate, measure, replace } from '../../../shared/transitions/timing'
import { alignments, type Recipe, type Params } from '../../../shared/transitions/model'
import { useProjectStore } from '../stores/editor'
import { useT } from '../i18n'
import { useLabel } from '../components/engine/state'
import { Pick, Group, Value, Check } from '../camera/Controls'
import {
  apply,
  clear,
  choose,
  close,
  commit,
  draft,
  findCut,
  isolate,
  patch,
  selectCut,
  set,
  useFX
} from './state'
import { Batch } from './Batch'
import { Curve } from './Curve'
import s from '../camera/camera.module.css'
import f from './transition.module.css'
const fields: Record<keyof Params, [string, string, number?, number?, number?]> = {
  speed: ['Speed', '속도', 0.1, 4],
  intensity: ['Intensity', '강도'],
  reverse: ['Reverse', '반전'],
  angle: ['Direction °', '방향 °', -360, 360],
  distance: ['Distance', '거리'],
  feather: ['Feather', '경계 부드러움'],
  blur: ['Blur strength', '흐림 강도'],
  overscan: ['Overscan', '여유 영역'],
  x: ['Center X', '중심 X'],
  y: ['Center Y', '중심 Y'],
  border: ['Border', '테두리'],
  color: ['Color', '색상'],
  background: ['Background', '배경색'],
  invert: ['Invert', '마스크 반전'],
  size: ['Shape size', '모양 크기', 0.1, 5],
  rotation: ['Rotation °', '회전 °', -360, 360],
  zoom: ['Zoom', '확대', 0, 5],
  startScale: ['Start scale', '시작 배율', 0.1, 4],
  endScale: ['End scale', '끝 배율', 0.1, 4],
  focus: ['Use camera focus', '카메라 초점 사용'],
  radius: ['Radius', '반경', 0, 200],
  samples: ['Samples', '샘플', 2, 32, 1],
  quality: ['Preview', '미리보기'],
  exposure: ['Exposure', '노출', 0, 4],
  glow: ['Glow', '발광'],
  spread: ['Spread', '확산'],
  distortion: ['Distortion', '왜곡'],
  noise: ['Noise', '노이즈'],
  rgb: ['RGB offset', 'RGB 이동'],
  pixel: ['Pixel size', '픽셀 크기', 1, 512, 1],
  block: ['Block size', '블록 크기', 1, 512, 1],
  frequency: ['Frequency', '주파수', 0.1, 60],
  axis: ['Axis', '회전축'],
  perspective: ['Perspective', '원근'],
  fov: ['Field of view', '시야각', 10, 130],
  depth: ['Depth', '깊이'],
  shadow: ['Shadow', '그림자']
}
function Parameters({ r, on }: { r: Recipe; on: (change: Partial<Params>) => void }) {
  const l = useLabel(),
    o = r.parameters
  return (
    <>
      {(['intensity', 'speed', 'reverse', ...controls(r.presetId)] as (keyof Params)[])
        .filter(
          (k) =>
            !(
              k === 'reverse' &&
              [1, 2, 3, 4, 6, 8, 9, 10, 33, 37, 39, 40, 41, 42, 43, 48, 51, 53].includes(r.presetId)
            ) && !(k === 'intensity' && r.presetId === 1)
        )
        .map((k) => {
          const [en, ko, min, max, step] = fields[k],
            name = l(en, ko),
            v = o[k]
          const change = (value: number | string | boolean) => on({ [k]: value })
          if (k === 'quality')
            return (
              <Pick
                key={k}
                label={name}
                value={o.quality}
                options={['draft', 'full']}
                labels={l('Draft|Full', '저비용|고품질').split('|')}
                on={change}
              />
            )
          if (k === 'axis')
            return <Pick key={k} label={name} value={o.axis} options={['x', 'y']} on={change} />
          if (typeof v === 'boolean') return <Check key={k} label={name} value={v} on={change} />
          if (typeof v === 'number')
            return <Value key={k} label={name} n={v} min={min} max={max} step={step} change={change} />
          return (
            <label key={k} className={s.row}>
              {name}
              <input type="color" value={v} onChange={(e) => change(e.target.value)} />
            </label>
          )
        })}
    </>
  )
}
export function TransitionPanel() {
  const { project: p } = useProjectStore(),
    seq = active(p),
    { preview, key, requested, issue, compare, clipboard, batch, plan } = useFX()
  const l = useLabel(),
    tr = useT(),
    fps = rate(p),
    all = cuts(seq, true),
    [name, title] = useState('')
  const c = all.find((x) => x.key === key) ?? findCut(),
    k = c?.key
  const original = seq.transitions?.find((t) => keyOf(t) === k)
  const t = active(preview ?? p).transitions?.find((t) => keyOf(t) === k)
  const r = requested ?? (t ? settings(t) : undefined)
  const current = plan ? plan.generatedTransitions[0] : t
  const info = r && c ? measure(p, c, r) : undefined
  const off = c?.track.locked || !!original?.locked
  const fmt = (n: number) => (Number.isFinite(n) ? String(n) : '∞')
  const change = (v: Partial<Recipe>) => {
    if (c && r) draft(c, { ...r, ...v })
  }
  const remove = () => (original ? patch(original, null) : clear())
  const exclude = seq.excludedCuts ?? []
  const labelsList = registry.map((x) => l(x.name, x.ko))
  const prompt = (n: number) => {
    if (n === 0) remove()
    else change({ durationFrames: n })
  }
  return (
    <div data-fx="" className={s.root}>
      <div className={s.scroll}>
        <div className={f.title}>
          <Blend size={15} />
          <strong>{l(...ui55.common.uiTransitions)}</strong>
          <button
            onClick={() => {
              clear()
              set({ batch: !batch, key: k ?? '' })
            }}
          >
            {batch ? l(...ui55.common.uiInspector) : l(...ui55.common.uiAuto)}
          </button>
          <button title={l(...ui55.common.uiClose)} onClick={close}>
            <X size={14} />
          </button>
        </div>
        {!!seq.rejectedTransitions?.length && (
          <div className={s.body}>
            <p className={s.warn}>
              {tr('transitionInvalid')} · {seq.rejectedTransitions.length}
            </p>
            <button
              onClick={() =>
                commit({
                  ...p,
                  sequences: p.sequences.map((a) =>
                    a === seq ? { ...a, rejectedTransitions: undefined } : a
                  )
                })
              }
            >
              {l(...ui55.transitions.uiRemoveQuarantinedRecords)}
            </button>
          </div>
        )}
        {batch ? (
          <Batch key={p.id} />
        ) : !c ? (
          <p>{l(...ui55.transitions.uiAddAdjacentImagesOrVideosOn)}</p>
        ) : (
          <div className={s.body}>
            <Pick
              label={l(...ui55.transitions.uiCut)}
              value={c.key}
              options={all.map((c) => c.key)}
              labels={all.map(
                (c) => c.track.name + ' · ' + c.frame + ' f ' + (!c.out ? '↗' : !c.into ? '↘' : '↔')
              )}
              on={(v) => selectCut(all.find((a) => a.key === v)!)}
            />
            <p>
              {c.out?.name ?? '—'}　→　{c.into?.name ?? '—'}
            </p>
            <Check
              label={l(...ui55.transitions.uiExcludeFromAuto)}
              value={exclude.includes(c.key)}
              on={(v) => {
                if (!c.track.locked)
                  commit(
                    replace(
                      p,
                      seq.transitions ?? [],
                      v ? [...exclude, c.key] : exclude.filter((x) => x !== c.key)
                    )
                  )
              }}
            />
            {original && (
              <div className={s.actions}>
                <button
                  disabled={c.track.locked}
                  onClick={() => patch(original, { locked: !original.locked })}
                >
                  {original.locked ? l(...ui55.common.uiUnlock) : l(...ui55.common.uiLock)}
                </button>
                <button disabled={off} onClick={() => patch(original, { enabled: !original.enabled })}>
                  {original.enabled ? l(...ui55.common.uiDisable) : l(...ui55.common.uiEnable)}
                </button>
                <button disabled={off} onClick={remove}>
                  {l(...ui55.common.uiRemove2)}
                </button>
              </div>
            )}
            <fieldset disabled={off}>
              <Pick
                label={l(...ui55.transitions.uiTransition)}
                value={String(r?.presetId ?? 0)}
                options={['0', ...registry.map((x) => String(x.id))]}
                labels={[l(...ui55.transitions.uiInstantCut), ...labelsList]}
                on={(v) => {
                  if (+v) choose(+v)
                  else remove()
                }}
              />
              {!r && (
                <button onClick={() => choose(c.out ? (c.into ? 1 : 10) : 9)}>
                  {l(...ui55.transitions.uiAddTransition)}
                </button>
              )}
              {r && info && (
                <>
                  <div className={f.stats}>
                    <span>
                      {l(...ui55.transitions.uiHandles)}　{fmt(info.outgoing)} / {fmt(info.incoming)}
                    </span>
                    <span>
                      {l(...ui55.common.uiMax)} {info.max} f
                    </span>
                  </div>
                  <p>
                    {l(...ui55.transitions.uiNeedOutIn)}　{info.required.after} / {info.required.before}
                    　·　[{info.startFrame}, {info.endFrame})
                  </p>
                  {c.out && c.into && (
                    <Pick
                      label={l(...ui55.common.uiAlignment)}
                      value={r.alignment}
                      options={alignments}
                      labels={l(
                        'Center at cut|Start at cut|End at cut',
                        '컷 중앙|컷에서 시작|컷에서 종료'
                      ).split('|')}
                      on={(alignment) => change({ alignment })}
                    />
                  )}
                  <Pick
                    label={l(...ui55.common.uiDuration)}
                    value={String(durationOptions.findIndex((n) => frames(n, fps) === r.durationFrames))}
                    options={['-1', ...durationOptions.map((_, i) => String(i))]}
                    labels={[
                      l(...ui55.common.uiCustom2),
                      l(...ui55.transitions.uiInstant),
                      ...durationOptions.slice(1).map((v) => v + ' s')
                    ]}
                    on={(v) => {
                      if (+v >= 0) prompt(frames(durationOptions[+v], fps))
                    }}
                  />
                  <Value
                    label={l(...ui55.common.uiFrames)}
                    n={r.durationFrames}
                    step={1}
                    max={Math.max(info.max, Math.round(2 * fps))}
                    change={prompt}
                  />
                  <Value
                    label={l(...ui55.common.uiSeconds)}
                    n={r.durationFrames / fps}
                    range={false}
                    max={120}
                    step={0.001}
                    change={(v) => prompt(frames(v, fps))}
                  />
                  <Check
                    label={l(...ui55.transitions.uiHoldEdgeFrame)}
                    value={r.hold}
                    on={(hold) => change({ hold })}
                  />
                  {info.duration !== r.durationFrames && (
                    <div className={s.actions}>
                      <button disabled={!info.duration} onClick={() => prompt(info.duration)}>
                        {l(...ui55.transitions.uiShorten)} · {info.duration}
                      </button>
                      <button onClick={clear}>{l(...ui55.transitions.uiSkip)}</button>
                    </div>
                  )}
                  <Group title={l(...ui55.transitions.uiEffectSettings)} open>
                    <Parameters r={r} on={(v) => change({ parameters: { ...r.parameters, ...v } })} />
                    <Value
                      label={l(...ui55.common.uiSeed)}
                      n={r.seed}
                      range={false}
                      max={4294967295}
                      step={1}
                      change={(seed) => change({ seed })}
                    />
                  </Group>
                  {t && (
                    <Group title={l(...ui55.transitions.uiProgressCurve)}>
                      <Curve t={t} on={change} />
                    </Group>
                  )}
                  <div className={s.actions}>
                    <button onClick={() => change(standard(r.presetId, fps))}>
                      {l(...ui55.common.uiReset)}
                    </button>
                    <button onClick={() => set({ clipboard: r })}>{l(...ui55.common.uiCopy)}</button>
                    <button
                      disabled={!clipboard}
                      onClick={() => clipboard && choose(clipboard.presetId, clipboard)}
                    >
                      {l(...ui55.common.uiPaste)}
                    </button>
                  </div>
                  <input
                    placeholder={l(...ui55.common.uiCustomPresetName)}
                    value={name}
                    maxLength={150}
                    onChange={(e) => title(e.target.value)}
                  />
                  <button
                    disabled={!name.trim() || (p.transitionPresets?.length ?? 0) >= 100}
                    onClick={() => {
                      if (
                        commit({
                          ...p,
                          transitionPresets: [
                            ...(p.transitionPresets ?? []),
                            { name: name.trim(), recipe: settings(r) }
                          ]
                        })
                      ) {
                        title('')
                        if (preview) draft(c, r)
                      }
                    }}
                  >
                    {l(...ui55.common.uiSavePreset)}
                  </button>
                </>
              )}
            </fieldset>
          </div>
        )}
      </div>
      {issue && <p className={s.warn}>{tr(issue)}</p>}
      <div className={s.footer}>
        <button disabled={!current} onClick={() => current && isolate(current)}>
          {l(...ui55.common.uiPreview)}
        </button>
        <button disabled={!current} onClick={() => current && isolate(current, true)}>
          {l(...ui55.common.uiLoop)}
        </button>
        <button disabled={!preview} aria-pressed={compare} onClick={() => set({ compare: !compare })}>
          {compare ? l(...ui55.transitions.uiAfter) : l(...ui55.common.uiBefore)}
        </button>
        <button data-fx-cancel="" onClick={clear}>
          {l(...ui55.common.uiCancel)}
        </button>
        <button data-fx-apply="" className={s.primary} disabled={!preview} onClick={apply}>
          {l(...ui55.common.uiApply)}
        </button>
      </div>
    </div>
  )
}
