import { ui55 } from '../i18n/labels'
import { useMemo, useState } from 'react'
import { active, sequenceSettings, type TimelineClip as Clip } from '../../../shared/project'
import {
  applyTimeRemapPlan,
  createTimeRemapPlan,
  cancelTimeRemapPlan,
  type Action
} from '../../../shared/time/plan'
import { range, clipTime, evaluate, calculateRequiredSourceRange, cycle } from '../../../shared/time/mapping'
import {
  timeModes,
  audioModes,
  policies,
  sampling,
  qualities,
  type Mapping
} from '../../../shared/time/model'
import { names, ko, rates, preset, holds, style, imageSequence } from '../../../shared/time/presets'
import { key } from '../../../shared/time/curves'
import { migrate } from '../../../shared/time/controller'
import { rate, end } from '../../../shared/transitions/timing'
import { useLabel } from '../components/engine/state'
import { useProjectStore as store, useSelectionStore, openDialog, publish } from '../stores/editor'
import { program } from '../preview/transport'
import { focusTimeline } from '../timeline/actions'
import { Num, Pick, Check } from './Fields'
import { Preview } from './Preview'
import { Graph } from './Graph'
import { Matching } from './Match'
import css from './time.module.css'
const reasons: Record<string, [string, string]> = {
  choosePreset: ['Choose a speed preset.', '속도 프리셋을 선택하세요.'],
  clipOverlap: [
    'Clips overlap. Enable ripple or shorten the selection.',
    '클립 겹침 · 리플 이동을 켜거나 길이를 줄이세요.'
  ],
  transitionRange: [
    'Transition handles are too short or the cut moved apart.',
    '전환 여유 프레임이 부족하거나 컷이 떨어졌습니다.'
  ],
  locked: ['A linked item is locked.', '연결된 항목이 잠겨 있습니다.'],
  subtitleRange: ['Subtitle needs manual timing.', '자막 시간을 직접 조정하세요.'],
  linkedConflict: [
    'Check linked clip duration, offset and track locks.',
    '연결 클립의 길이, 위치와 잠금을 확인하세요.'
  ],
  speedLimit: [
    'Check the speed (0.01–100×), keys and curve handles.',
    '배속(0.01~100배), 키와 핸들을 확인하세요.'
  ],
  timeRange: [
    'Source limit reached. Adjust length, speed or end policy.',
    '원본 길이 초과 · 길이, 배속 또는 종료 정책을 조정하세요.'
  ],
  loopRange: ['Crossfade must fit within half the loop.', '교차 페이드가 반복 길이의 절반을 초과합니다.'],
  noTargets: [
    'No editable clips. Check scope, locks and protection.',
    '편집 대상 없음 · 범위와 잠금 및 보호 설정을 확인하세요.'
  ],
  oneTrack: [
    'Select consecutive visuals on a single track.',
    '같은 트랙의 연속된 영상이나 이미지를 선택하세요.'
  ],
  durationLimit: ['Target outside the allowed durations.', '허용 길이로 목표를 맞출 수 없습니다.'],
  protected: ['Skipped manual speed settings', '기존 속도 편집 보호'],
  extreme: ['Extreme speeds may degrade audio', '극단적인 배속에서 음질 저하 가능'],
  repeat: ['Repeated frames or interpolation needed', '프레임 반복 또는 보간 필요'],
  firstOccurrence: ['First occurrence only · review spoken timing', '첫 등장에만 표시 · 발화 시간 검토 필요'],
  overlap: ['Subtitle overlap', '자막 겹침']
}
export function TimeDesk() {
  const p = store((s) => s.project),
    sel = useSelectionStore(),
    l = useLabel()
  const clips = active(p).tracks.flatMap((t) => t.clips)
  const c = clips.find((c) => c.id === sel.clipId) ?? clips.find((c) => sel.clipIds.includes(c.id))
  return c && c.type !== 'text' ? <Desk key={c.id} c={c} /> : <p>{l(...ui55.time.uiSelectAClipFirst)}</p>
}
function Desk({ c }: { c: Clip }) {
  const l = useLabel(),
    { project: p, revision } = store(),
    s = active(p),
    r = rate(p),
    fr = sequenceSettings(p).frameRate
  const selected = useSelectionStore((x) => x.clipIds)
  const [scope, scopeSet] = useState<'one' | 'selection' | 'track' | 'all' | 'range' | 'sequence'>('one')
  const [numeric, sort] = useState(true),
    [preview, show] = useState(false),
    [cursor, seek] = useState(Math.max(0, Math.min(c.durationFrames - 1, program.get().frame - c.startFrame)))
  const [saveName, name] = useState(''),
    [message, msg] = useState('')
  const [state, set] = useState<Action>(() => ({
    ids: [c.id],
    action: c.type === 'image' ? 'images' : 'set',
    frames: c.durationFrames,
    settings: migrate(c, r),
    transition: 'cancel',
    subtitles: 'keep'
  }))
  const update = (patch: Partial<Action>) => set((v) => ({ ...v, ...patch }))
  const clips = useMemo(() => {
    const { inFrame, outFrame } = program.get()
    const list = s.tracks.flatMap((t) => t.clips).filter((x) => x.type !== 'text')
    let chosen = list.filter((x) =>
      scope === 'one'
        ? x.id === c.id
        : scope === 'selection'
          ? selected.includes(x.id)
          : scope === 'track'
            ? x.trackId === c.trackId
            : scope === 'all'
              ? x.type === 'video'
              : scope === 'range'
                ? inFrame !== null && outFrame !== null && x.startFrame >= inFrame && end(x) <= outFrame
                : true
    )
    if (state.action === 'match' || state.action === 'images')
      chosen = chosen.filter((x) => (state.action === 'images' ? x.type === 'image' : x.type !== 'audio'))
    if (state.action === 'images')
      chosen.sort((a, b) =>
        numeric
          ? a.name.localeCompare(b.name, 'en', { numeric: true })
          : selected.indexOf(a.id) - selected.indexOf(b.id)
      )
    return chosen
  }, [s, scope, c, selected, state.action, numeric])
  const a = useMemo(() => ({ ...state, ids: clips.map((v) => v.id) }), [state, clips])
  const plan = useMemo(() => createTimeRemapPlan(p, revision, a), [p, revision, a])
  const m = a.settings,
    n = a.frames,
    b = range(c, r),
    len = b.end - b.start,
    options = m.interpolation
  const match = a.action === 'match',
    images = a.action === 'images',
    curve = m.mode === 'time' || m.mode === 'speed'
  const change = (v: Partial<Mapping>, extra: Partial<Action> = {}) =>
    update({ settings: { ...m, ...v }, ...extra })
  const sample = (v: Partial<typeof options>) => change({ interpolation: { ...options, ...v } })
  const after = plan.edits.find((x) => x.before.id === c.id)?.after ?? plan.edits[0]?.after
  const now = after ?? c,
    pos = Math.max(0, Math.min(cursor, now.durationFrames - 1)),
    src = range(now, r)
  const e = now.remap
    ? evaluate(now.remap, src, pos)
    : { time: clipTime(now, r, pos), speed: now.playbackRate ?? 1 }
  const required = now.remap ? calculateRequiredSourceRange(now.remap, src, now.durationFrames) : undefined
  const hold = Math.max(
    0,
    Math.min(len - 1e-7, clipTime(c, r, Math.min(c.durationFrames - 1, pos)) - b.start)
  )
  const warn = (k: string) => l(...(reasons[k] ?? ['Invalid range or settings', '잘못된 범위 또는 설정']))
  function mode(mode: Mapping['mode']) {
    const d = c.durationFrames
    const keys =
      mode === 'time'
        ? [key(0, 0), key(d, len)]
        : mode === 'speed'
          ? [key(0, 0.5, 'ease-in-out'), key(Math.max(1, d), 1.5)]
          : []
    change(
      {
        mode,
        keys,
        offset: 0,
        preset: undefined,
        anchor: mode === 'freeze' ? hold : 0,
        inserts: undefined,
        reverse: false,
        rate: 1,
        policy: 'source'
      },
      {
        action: 'set',
        frames: mode === 'freeze' ? Math.round(2 * r) : d,
        repeats: mode === 'loop' || mode === 'ping' ? 2 : undefined
      }
    )
  }
  function action(action: Action['action']) {
    if (action === 'match' || action === 'images') scopeSet(selected.length > 2 ? 'selection' : 'track')
    update({
      action,
      match: action === 'match' ? (p.timing?.match ?? style()) : undefined,
      protect: action === 'match' || scope !== 'one',
      repeats: undefined,
      referenceAudioId: undefined,
      position: undefined,
      inPoint: undefined,
      outPoint: undefined
    })
  }
  function selectPreset(id: number) {
    if (!id) return
    const v = preset(id, b, c.durationFrames)
    update({
      action: scope === 'one' ? 'set' : 'preset',
      frames: v.frames,
      settings: v.mapping,
      repeats: undefined,
      match: undefined
    })
  }
  function save() {
    const latest = store.getState()
    if (!plan.validationResult || latest.project !== p || latest.revision !== revision) {
      msg(l(...ui55.time.uiReviewChangedProject))
      return
    }
    const next = applyTimeRemapPlan(plan, p, revision)
    if (saveName.trim())
      next.timing = {
        ...next.timing,
        presets: [...(next.timing?.presets ?? []), { name: saveName.trim(), mapping: m }]
      }
    if (publish(next, { type: 'project', label: 'timeEdit' })) {
      openDialog(null)
      focusTimeline()
    }
  }
  const result = imageSequence(
    clips.map((v) => v.name),
    numeric
  )
  const sum = (after: boolean) =>
    plan.edits.reduce(
      (z, x) =>
        z +
        (x.before.type === 'audio' && c.type !== 'audio' ? 0 : (after ? x.after : x.before).durationFrames),
      0
    )
  return (
    <div className={css.desk} data-time="">
      <div className={css.head}>
        <strong>{c.name}</strong>
        <Pick
          label={l(...ui55.common.uiScope)}
          items={['one', 'selection', 'track', 'all', 'range', 'sequence'] as const}
          en="This clip|Selection|Track|All videos|In / Out|Sequence"
          ko="현재 클립|선택 항목|트랙|모든 동영상|인·아웃|시퀀스"
          v={scope}
          on={(v) => {
            scopeSet(v)
            update({ protect: v !== 'one' })
          }}
        />
        <Pick
          label={l(...ui55.time.uiAction)}
          items={['set', 'preset', 'match', 'reverse', 'reset', 'interpolation', 'audio', 'images'] as const}
          en="Speed and duration|Preset per clip|Auto duration match|Reverse|Reset|Interpolation only|Audio only|Image sequence"
          ko="속도 및 길이|클립별 프리셋|길이 자동 맞춤|역재생|초기화|보간만|오디오만|이미지 시퀀스"
          v={a.action}
          on={action}
        />
        <button onClick={() => action('match')}>{l(...ui55.time.uiMatchNarration)}</button>
      </div>
      <div className={css.left}>
        {match ? (
          <Matching p={p} clips={clips} a={a} on={update} />
        ) : images ? (
          <>
            <Check label={l(...ui55.time.uiNaturalFilenameOrder)} v={numeric} on={sort} />
            <Num
              label={l(...ui55.time.uiFramesPerImage)}
              v={n}
              on={(frames) => update({ frames })}
              step={1}
            />
            <p>
              {clips.length} × {n} f · {+((clips.length * n) / r).toFixed(3)} s　/　{r} fps
            </p>
            {!!result.missing.length && (
              <p className="warn">
                {l(...ui55.time.uiGaps)} {result.missing.join(', ')}
              </p>
            )}
            {!!result.duplicates.length && (
              <p className="warn">
                {l(...ui55.common.uiDuplicates)} {result.duplicates.join(', ')}
              </p>
            )}
          </>
        ) : (
          <>
            {(a.action === 'set' || a.action === 'preset') && (
              <>
                <div className={css.line}>
                  <select
                    aria-label={l(...ui55.time.uiSpeedPreset)}
                    value={m.preset ?? 0}
                    onChange={(e) => selectPreset(+e.target.value)}
                  >
                    <option value={0}>{l(...ui55.time.ui40SpeedPresets)}</option>
                    {names.map((x, i) => (
                      <option key={x} value={i + 1}>
                        {i + 1} · {l(x, ko[i])}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={l(...ui55.time.uiMyPresets)}
                    value=""
                    onChange={(e) => {
                      const custom = p.timing?.presets[+e.target.value]
                      if (custom)
                        update({
                          action: 'set',
                          settings: custom.mapping,
                          frames: custom.mapping.keys.at(-1)?.frame ?? n
                        })
                    }}
                  >
                    <option value="">{l(...ui55.time.uiMyPresets)}</option>
                    {p.timing?.presets.map((v, i) => (
                      <option key={i} value={i}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label={l(...ui55.common.uiSavePreset)}
                    maxLength={80}
                    placeholder={l(...ui55.time.uiSaveAsPreset)}
                    value={saveName}
                    onChange={(e) => name(e.target.value)}
                  />
                </div>
                {a.action === 'set' && (
                  <>
                    <div className={css.line}>
                      {timeModes.map((v, i) => (
                        <button key={v} aria-pressed={m.mode === v} onClick={() => mode(v)}>
                          {l(
                            [
                              'Constant',
                              'Speed ramp',
                              'Time curve',
                              'Freeze',
                              'Loop',
                              'Ping pong',
                              'Time lapse'
                            ][i],
                            ['고정', '속도 램프', '시간 커브', '정지', '반복', '왕복', '타임랩스'][i]
                          )}
                        </button>
                      ))}
                    </div>
                    <div className={css.grid}>
                      {!curve && m.mode !== 'freeze' && (
                        <>
                          <Num
                            label={l(...ui55.time.uiPlaybackSpeed)}
                            v={m.rate}
                            min={0.01}
                            max={100}
                            on={(rate) =>
                              change({ rate, policy: m.policy === 'target' ? 'source' : m.policy })
                            }
                          />
                          <Num
                            label={l(...ui55.time.uiSpeed)}
                            v={m.rate * 100}
                            on={(v) =>
                              change({ rate: v / 100, policy: m.policy === 'target' ? 'source' : m.policy })
                            }
                          />
                          <input
                            aria-label={l(...ui55.time.uiSpeedSlider)}
                            type="range"
                            min="-2"
                            max="2"
                            step=".001"
                            value={Math.log10(Math.max(0.01, m.rate))}
                            onChange={(e) =>
                              change({ rate: +(10 ** +e.target.value).toFixed(4), policy: 'source' })
                            }
                          />
                          <Pick
                            label={l(...ui55.time.uiDurationPolicy)}
                            v={m.policy}
                            items={policies}
                            en="Keep source|Keep timeline|Ripple|Fit to gap|Fit duration"
                            ko="원본 유지|타임라인 유지|리플|공백 맞춤|길이 맞춤"
                            on={(policy) => change({ policy })}
                          />
                        </>
                      )}
                      <Num
                        label={l(...ui55.common.uiDurationFrames)}
                        v={after?.durationFrames ?? n}
                        step={1}
                        on={(frames) => change({ policy: 'target' }, { frames, repeats: undefined })}
                      />
                      <Num
                        label={l(...ui55.common.uiDurationS)}
                        v={(after?.durationFrames ?? n) / r}
                        on={(v) =>
                          change({ policy: 'target' }, { frames: Math.round(v * r), repeats: undefined })
                        }
                      />
                      <Check
                        label={l(...ui55.common.uiReverse)}
                        v={m.reverse}
                        on={(reverse) => change({ reverse })}
                      />
                      <Pick
                        label={l(...ui55.time.uiSourceEnds)}
                        v={m.end}
                        items={['cancel', 'reduce', 'shorten', 'hold', 'loop'] as const}
                        ko="취소|속도 줄이기|길이 단축|끝 정지|반복"
                        on={(end) => change({ end })}
                      />
                    </div>
                    {curve ? (
                      <>
                        <Graph m={m} b={b} on={change} cursor={pos} />
                        {m.mode === 'speed' && (
                          <Num
                            label={l(...ui55.time.uiStartFromInS)}
                            v={m.anchor}
                            on={(anchor) => change({ anchor })}
                          />
                        )}
                      </>
                    ) : m.mode === 'freeze' ? (
                      <>
                        <Num
                          label={l(...ui55.time.uiFrameFromIn)}
                          v={m.anchor * b.sr}
                          on={(v) => change({ anchor: v / b.sr })}
                          step={1}
                        />
                        <div className={css.line}>
                          {[0, hold, Math.max(0, len - 1 / b.sr)].map((v, i) => (
                            <button key={i} onClick={() => change({ anchor: v })}>
                              {l(['First', 'Playhead', 'Last'][i], ['처음', '재생 헤드', '마지막'][i])}
                            </button>
                          ))}
                          {[0.5, 1, 2, 3, 5, 10].map((v) => (
                            <button key={v} onClick={() => update({ frames: Math.round(v * r) })}>
                              {v}s
                            </button>
                          ))}
                        </div>
                        <div className={css.line}>
                          {[false, true].map((replace, i) => (
                            <button
                              key={i}
                              disabled={replace && cursor + n > c.durationFrames}
                              onClick={() =>
                                update({
                                  settings: holds(migrate(c, r), cursor, n, m.anchor, replace),
                                  frames: c.durationFrames + (replace ? 0 : n),
                                  ripple: !replace
                                })
                              }
                            >
                              {l(
                                replace ? 'Replace range' : 'Insert hold',
                                replace ? '정지로 대체' : '정지 삽입'
                              )}
                            </button>
                          ))}
                          <button onClick={() => openDialog('hold')}>
                            {l(...ui55.time.uiIndependentStill)}
                          </button>
                          <button onClick={() => openDialog('snapshot')}>
                            {l(...ui55.time.uiExportMonitorFrame)}
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className={css.line}>
                          {rates.map((v) => (
                            <button key={v} onClick={() => change({ rate: v, policy: 'source' })}>
                              {+(v * 100).toFixed(2)}%
                            </button>
                          ))}
                        </div>
                        {(m.mode === 'loop' || m.mode === 'ping') && (
                          <div className={css.grid}>
                            <Num
                              label={l(...ui55.time.uiRepeats)}
                              v={a.repeats ?? Math.ceil(n / Math.max(1, cycle(m, b).period))}
                              on={(repeats) => update({ repeats })}
                              step={1}
                            />
                            {m.mode === 'ping' ? (
                              <>
                                <Num
                                  label={l(...ui55.time.uiReturnSpeed)}
                                  v={m.back}
                                  on={(back) => change({ back })}
                                />
                                <Num
                                  label={l(...ui55.time.uiTurnHoldF)}
                                  v={m.hold}
                                  on={(hold) => change({ hold })}
                                  step={1}
                                />
                                <Num
                                  label={l(...ui55.time.uiTurnEasing)}
                                  v={m.turn}
                                  on={(turn) => change({ turn })}
                                />
                              </>
                            ) : (
                              <Num
                                label={l(...ui55.time.uiCrossfadeF)}
                                v={m.crossfade}
                                on={(crossfade) => change({ crossfade })}
                                step={1}
                              />
                            )}
                          </div>
                        )}
                        {m.mode === 'lapse' && (
                          <div className={css.grid}>
                            <Pick
                              label={l(...ui55.time.uiIntervalStyle)}
                              items={['1', '60', '12', '20', '25', '8', '10']}
                              en="Custom|Construction|City traffic|Sunset|Clouds|Industrial|Landscape"
                              ko="직접 입력|건설|교통|일몰|구름|산업|풍경"
                              v={String(m.rate)}
                              on={(v) => change({ rate: +v })}
                            />
                            <Num
                              label={l(...ui55.time.uiSourceFrameInterval)}
                              v={(m.rate * b.sr) / r}
                              on={(v) => change({ rate: (v * r) / b.sr })}
                            />
                            <Num
                              label={l(...ui55.time.uiCaptureIntervalS)}
                              v={m.captureInterval ?? 0}
                              on={(v) => change({ captureInterval: v || undefined })}
                            />
                          </div>
                        )}
                      </>
                    )}
                    <details>
                      <summary>{l(...ui55.time.uiRestrictSourceRange)}</summary>
                      <div className={css.grid}>
                        <Num label="In · s" v={a.inPoint ?? b.start} on={(inPoint) => update({ inPoint })} />
                        <Num
                          label="Out · s"
                          v={a.outPoint ?? b.end}
                          on={(outPoint) => update({ outPoint })}
                        />
                      </div>
                    </details>
                  </>
                )}
              </>
            )}
            <details open={a.action === 'interpolation'}>
              <summary>{l(...ui55.time.uiFrameInterpolationMotionBlur)}</summary>
              <div className={css.grid}>
                <Pick
                  label={l(...ui55.time.uiSampling)}
                  items={sampling}
                  en="Sampling|Nearest|Frame blending|Motion compensated|Optical flow"
                  ko="표본|가장 가까운 프레임|프레임 혼합|모션 보상|광학 흐름"
                  v={options.method}
                  on={(method) => sample({ method })}
                />
                <Pick
                  label={l(...ui55.common.uiQuality)}
                  items={qualities}
                  ko="초안|표준|고급|최대"
                  v={options.quality}
                  on={(quality) => sample({ quality })}
                />
                <Num
                  label={l(...ui55.common.uiStrength)}
                  v={options.strength}
                  on={(strength) => sample({ strength })}
                />
                <Num
                  label={l(...ui55.time.uiMaxGapS)}
                  v={options.interval}
                  on={(interval) => sample({ interval })}
                />
                <Check label={l(...ui55.time.uiProtectCuts)} v={options.cut} on={(cut) => sample({ cut })} />
                <Pick
                  label={l(...ui55.time.uiFallback)}
                  items={['sample', 'blend'] as const}
                  v={options.fallback}
                  ko="표본|혼합"
                  on={(fallback) => sample({ fallback })}
                />
                <Num
                  label={l(...ui55.time.uiTemporalSamples)}
                  v={options.samples}
                  step={1}
                  on={(samples) => sample({ samples })}
                />
                <Num
                  label={l(...ui55.time.uiFlickerReduction)}
                  v={options.flicker}
                  on={(flicker) => sample({ flicker })}
                />
              </div>
              <small>{l(...ui55.time.uiInterpolationEstimatesMotionCheckGhostingAnd)}</small>
            </details>
          </>
        )}
        <details open={a.action === 'audio'}>
          <summary>{l(...ui55.time.uiLinkedAudioKeyframesCaptions)}</summary>
          <div className={css.grid}>
            <Pick
              label={l(...ui55.common.uiAudio)}
              items={audioModes}
              en="Maintain pitch|Change pitch|Mute|Keep original|Detach"
              ko="음정 유지|음정 변경|음소거|원본 유지|분리"
              v={m.audio}
              on={(audio) => change({ audio })}
            />
            <Check
              label={l(...ui55.time.uiReverseAudio)}
              v={m.reverseAudio}
              on={(reverseAudio) => change({ reverseAudio })}
            />
            <Pick
              label={l(...ui55.common.uiAnimation)}
              items={['timeline', 'source'] as const}
              v={m.animation}
              ko="타임라인|원본"
              on={(animation) => change({ animation })}
            />
            <Pick
              label={l(...ui55.common.uiCamera)}
              items={['inherit', 'timeline', 'source', 'fit', 'reverse'] as const}
              v={m.camera}
              ko="기본|타임라인|원본|길이 맞춤|역방향"
              on={(camera) => change({ camera })}
            />
            <Pick
              label={l(...ui55.common.uiCaptions)}
              items={['keep', 'video', 'narration', 'selected', 'manual'] as const}
              ko="유지|연결 영상|내레이션|선택 구간|수동"
              v={a.subtitles ?? 'keep'}
              on={(subtitles) => update({ subtitles })}
            />
          </div>
        </details>
      </div>
      <div className={css.right}>
        <h3>{l(...ui55.time.uiTimingPreview)}</h3>
        <strong>
          {sum(false)} → {sum(true)} f　·　{+(sum(true) / r).toFixed(3)} s
        </strong>
        <p>
          {l(...ui55.common.uiSource)}　{+len.toFixed(4)} s　·　{+b.sr.toFixed(3)} fps → {+r.toFixed(3)} fps
        </p>
        <p>
          {l(...ui55.common.uiPosition)}　{pos} f → {+e.time.toFixed(5)} s　·　{+e.speed.toFixed(3)}×
        </p>
        {required && (
          <small>
            {l(...ui55.time.uiRequired)}　{+required.min.toFixed(4)} – {+required.max.toFixed(4)} s
          </small>
        )}
        <input
          aria-label={l(...ui55.common.uiPreviewFrame)}
          type="range"
          min={0}
          max={now.durationFrames - 1}
          value={pos}
          onChange={(e) => seek(+e.target.value)}
        />
        {after?.remap && (
          <>
            <button aria-pressed={preview} onClick={() => show(!preview)}>
              {l(...ui55.time.uiPreviewSourceTiming3S)}
            </button>
            {preview && <Preview c={after} n={pos} rate={fr} />}
          </>
        )}
        <Check
          label={l(...ui55.time.uiRippleFollowingClips)}
          v={a.ripple || m.policy === 'ripple'}
          on={(ripple) => change({ policy: m.policy === 'ripple' ? 'source' : m.policy }, { ripple })}
        />
        <Check
          label={l(...ui55.time.uiProtectManualEdits)}
          v={a.protect}
          on={(protect) => update({ protect })}
        />
        <Pick
          label={l(...ui55.common.uiTransitions)}
          items={['cancel', 'shorten', 'hold', 'start', 'end', 'remove'] as const}
          ko="취소|단축|끝 정지|시작 정렬|끝 정렬|제거"
          v={a.transition ?? 'cancel'}
          on={(transition) => update({ transition })}
        />
        <p>
          {clips.length} {l(...ui55.time.uiTargets)} · {plan.locked} {l(...ui55.time.uiLocked)} ·{' '}
          {plan.affectedAudio.length} {l(...ui55.time.uiAudio)} · {plan.affectedSubtitles.length}{' '}
          {l(...ui55.time.uiCues)}
        </p>
        {[...new Set(plan.warnings)].map((w) => (
          <small key={w}>{warn(w)}</small>
        ))}
        {plan.conflicts.map((w) => (
          <p role="alert" key={w}>
            {warn(w)} {plan.shortage ? plan.shortage + ' f' : ''}
          </p>
        ))}
        <div className={css.list}>
          {plan.edits.map(({ before: x, after: y }) => (
            <div key={x.id}>
              <span>{x.name}</span>
              <code>
                {x.startFrame}+{x.durationFrames} → {y.startFrame}+{y.durationFrames}
              </code>
            </div>
          ))}
        </div>
      </div>
      <div className={css.foot}>
        <button onClick={() => action('reset')}>{l(...ui55.time.uiResetSpeed)}</button>
        <span>{message}</span>
        <button
          onClick={() => {
            cancelTimeRemapPlan(plan)
            openDialog(null)
          }}
        >
          {l(...ui55.common.uiCancel)}
        </button>
        <button className="primary" disabled={!plan.validationResult} onClick={save}>
          {l(...ui55.common.uiApply)}
        </button>
      </div>
    </div>
  )
}
