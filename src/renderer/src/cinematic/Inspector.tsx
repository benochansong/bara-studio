import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { evaluateCameraAtFrame } from '../../../shared/camera/optics'
import { Num, Pick, Issues } from './Controls'
import {
  categories,
  compositions,
  continuity,
  depthDefaults,
  emotions,
  modes,
  reframes,
  type CameraSubject,
  type Depth
} from '../../../shared/cinematic/schema'
import { profile, routes, styles } from '../../../shared/cinematic/catalog'
import { grayMap, mapPixels } from '../../../shared/cinematic/depth'
import { open, proxy } from './media'
import type { Session } from './session'
function Subjects({ s }: { s: Session }) {
  const uiText55 = useLocaleText()

  const { subjects, l, dir, k, change, r } = s
  const [mode, choose] = useState<'Both' | 'Forward' | 'Backward'>('Both')
  return (
    <details open>
      <summary>
        {l(...ui55.cinematic.uiSubjects)} · {subjects.length}
      </summary>
      <div className="cc-bar">
        <button onClick={s.analyze}>{l(...ui55.cinematic.uiDetect)}</button>
        <button onClick={() => s.viewAs('Subject')}>{l(...ui55.cinematic.uiDrawOnSource)}</button>
      </div>
      <p>{l(...ui55.cinematic.uiLocalContrastRegionsAssignCategoriesManually)}</p>
      {subjects.map((x, i) => {
        function set(p: Partial<CameraSubject>) {
          change(
            {},
            subjects.map((y) => (x === y ? { ...y, ...p } : y))
          )
        }
        return (
          <div className="cc-box" key={x.id}>
            <div className="cc-bar">
              <button
                aria-pressed={dir?.target === x.id}
                onClick={() =>
                  change(
                    {},
                    [x, ...subjects.filter((y) => y !== x)].map((y, j) =>
                      y.locked ? y : { ...y, selected: !j }
                    )
                  )
                }
              >
                #{i + 1} · {Math.round(x.confidence * 100)}%
              </button>
              <button aria-pressed={x.locked} onClick={() => set({ locked: !x.locked })}>
                {l(...ui55.common.uiLock)}
              </button>
              {x.samples.length > 0 && (
                <button
                  disabled={x.locked}
                  aria-pressed={s.correct === x.id}
                  onClick={() => {
                    s.correctAt(s.correct === x.id ? '' : x.id)
                    s.viewAs('Subject')
                  }}
                >
                  {l(...ui55.cinematic.uiCorrect)}
                </button>
              )}
              <button
                aria-label={uiText55('aRemove')}
                disabled={x.locked}
                onClick={() =>
                  change(
                    {},
                    subjects.filter((y) => x !== y)
                  )
                }
              >
                ×
              </button>
            </div>
            <fieldset disabled={x.locked}>
              <Pick
                label={l(...ui55.common.uiType)}
                list={categories}
                ko="관심 영역|사람|얼굴|동물|차량|건물|기계|제품|풍경|문자|그래픽|사용자"
                on={(category) => set({ category })}
                value={x.category}
              />
              <Num
                label={l(...ui55.common.uiPriority)}
                min={0}
                max={100}
                value={x.priority}
                on={(priority) => set({ priority })}
              />
            </fieldset>
            <p>
              {Math.round(x.box.x * 100)}%, {Math.round(x.box.y * 100)}% · {x.samples.length}{' '}
              {l(...ui55.cinematic.uiSamples)}
            </p>
          </div>
        )
      })}
      {r.c.type === 'video' && (
        <>
          <Pick
            label={l(...ui55.cinematic.uiTrack)}
            list={['Both', 'Forward', 'Backward'] as const}
            ko="양방향|정방향|역방향"
            value={mode}
            on={choose}
          />
          <button disabled={!subjects.some((x) => !x.locked)} onClick={() => s.follow(mode)}>
            {l(...ui55.cinematic.uiTrackRegionsFromThisFrame)}
          </button>
          {(['strength', 'smooth', 'response', 'dead', 'ahead', 'recovery', 'speed'] as const).map((x, i) => (
            <Num
              key={x}
              label={l(
                [
                  'Strength',
                  'Smoothing',
                  'Response',
                  'Dead zone',
                  'Look ahead (s)',
                  'Recovery (s)',
                  'Max speed'
                ][i],
                [
                  '추적 강도',
                  '평활화',
                  '반응 속도',
                  '무반응 범위',
                  '예측 시간(초)',
                  '복구 시간(초)',
                  '최대 속도'
                ][i]
              )}
              min={x === 'speed' ? 0.01 : 0}
              max={x === 'recovery' ? 10 : x === 'speed' ? 5 : 1}
              step={0.01}
              value={k.tracking[x]}
              on={(v) => change({ tracking: { ...k.tracking, [x]: v } })}
            />
          ))}
        </>
      )}
    </details>
  )
}
function DepthPanel({ s }: { s: Session }) {
  const { r, a, dir, subjects, l, viewAs } = s,
    d = dir?.depth
  function update(p: Partial<Depth>) {
    s.change({}, subjects, dir?.route ?? 10, s.size, { ...(d ?? depthDefaults), ...p })
  }
  const [id, asset] = useState('')
  async function load() {
    const m = a.p.mediaAssets.find((m) => m.id === id)!
    const control = new AbortController()
    try {
      const img = await open(m, control.signal)
      if (
        !(img instanceof HTMLImageElement) ||
        Math.abs(img.naturalWidth / img.naturalHeight - r.src.width / r.src.height) > 0.02
      )
        throw Error('depth')
      update({ kind: 'Map', asset: id, data: mapPixels(proxy(img, 512)), zones: [] })
    } finally {
      control.abort()
    }
  }
  return (
    <details>
      <summary>{l(...ui55.cinematic.uiDepthParallax)}</summary>
      <p>{l(...ui55.cinematic.uiNoDepthModelWhiteIsNear)}</p>
      {r.c.type !== 'image' ? (
        <p>{l(...ui55.cinematic.uiStillImagesOnly)}</p>
      ) : (
        <>
          <button disabled title={l(...ui55.cinematic.uiNoConfiguredProvider)}>
            {l(...ui55.cinematic.uiGenerateAIDepth)}
          </button>
          <select value={id} onChange={(e) => asset(e.target.value)}>
            <option value="">{l(...ui55.cinematic.uiMapFromMedia)}</option>
            {a.p.mediaAssets
              .filter((m) => m.type === 'image' && m.id !== r.m?.id)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
          <div className="cc-bar">
            <button disabled={!id} onClick={() => s.safe(load)}>
              {l(...ui55.common.uiImport)}
            </button>
            <button
              disabled={!subjects.length}
              onClick={() =>
                update({
                  kind: 'Mask',
                  asset: undefined,
                  data: undefined,
                  zones: subjects.map((x, i) => ({ box: x.box, value: i === 0 ? 1 : 0.5 }))
                })
              }
            >
              {l(...ui55.cinematic.uiUseRegions)}
            </button>
          </div>
          {d && (
            <>
              {d.zones.map((z, i) => (
                <Num
                  key={i}
                  label={l(...ui55.cinematic.uiLayer) + (i + 1)}
                  value={z.value}
                  min={0}
                  max={1}
                  step={0.1}
                  on={(value) => update({ zones: d.zones.map((q) => (q === z ? { ...q, value } : q)) })}
                />
              ))}
              <div className="cc-bar">
                <button onClick={() => viewAs('Depth')}>{l(...ui55.cinematic.uiShowMap)}</button>
                <button aria-pressed={d.invert} onClick={() => update({ invert: !d.invert })}>
                  {l(...ui55.common.uiInvert)}
                </button>
                <button
                  onClick={() =>
                    s.safe(async () => {
                      const res = await window.studio?.colorFile({ op: 'saveDepth', grid: grayMap(d) })
                      if (res?.error) throw Error('depth')
                      if (res?.saved) s.tell(l(...ui55.cinematic.uiMapSaved))
                    })
                  }
                >
                  {l(...ui55.cinematic.uiExportPNG)}
                </button>
              </div>
              {(['strength', 'blur', 'near', 'far', 'x', 'y', 'z', 'limit'] as const).map((x, i) => (
                <Num
                  key={x}
                  label={l(
                    ['Strength', 'Feather', 'Near', 'Far', 'Travel X', 'Travel Y', 'Dolly Z', 'Limit'][i],
                    ['강도', '경계 완화', '근경', '원경', '이동 X', '이동 Y', '깊이 Z', '이동 한도'][i]
                  )}
                  min={0}
                  max={x === 'blur' ? 6 : 1}
                  step={x === 'blur' ? 1 : 0.02}
                  value={d[x]}
                  on={(v) => update({ [x]: v })}
                />
              ))}
              {d.speeds.map((v, i) => (
                <Num
                  key={i}
                  label={l(
                    ['Far speed', 'Mid speed', 'Near speed'][i],
                    ['배경 속도', '중경 속도', '전경 속도'][i]
                  )}
                  min={0}
                  max={1}
                  step={0.05}
                  value={v}
                  on={(x) => {
                    const speeds: Depth['speeds'] = [...d.speeds]
                    speeds[i] = x
                    update({ speeds })
                  }}
                />
              ))}
              <button
                onClick={() => {
                  s.edit((c) => delete c.direction!.depth)
                  viewAs('Camera')
                }}
              >
                {l(...ui55.common.uiResetDepth)}
              </button>
            </>
          )}
        </>
      )}
    </details>
  )
}
function Reframe({ s }: { s: Session }) {
  const { l, k } = s,
    [format, set] = useState({ width: 1080, height: 1920 }),
    [mode, choose] = useState(k.reframe)
  return (
    <details>
      <summary>{l(...ui55.cinematic.uiAutoReframe)}</summary>
      <div className="cc-bar">
        {[
          [1920, 1080],
          [1080, 1920],
          [1080, 1080],
          [1080, 1350],
          [2520, 1080],
          [1440, 1080],
          [2560, 1440],
          [3840, 2160]
        ].map(([width, height], i) => (
          <button
            key={i}
            aria-pressed={width === format.width && height === format.height}
            onClick={() => set({ width, height })}
          >
            {['16:9', '9:16', '1:1', '4:5', '21:9', '4:3', 'QHD', '4K'][i]}
          </button>
        ))}
      </div>
      <Num
        label={l(...ui55.common.uiWidth)}
        value={format.width}
        min={0}
        max={8192}
        on={(width) => set({ ...format, width })}
      />
      <Num
        label={l(...ui55.common.uiHeight)}
        value={format.height}
        min={0}
        max={8192}
        on={(height) => set({ ...format, height })}
      />
      <Pick
        label={l(...ui55.cinematic.uiFraming)}
        list={reframes}
        ko="중앙|피사체|얼굴 우선|그룹|전체 맞춤|배경 흐림|직접 지정"
        value={mode}
        on={choose}
      />
      <button data-testid="cc-reframe" onClick={() => s.reframe(format, mode)}>
        {l(...ui55.cinematic.uiAutoReframe)}
      </button>
      <p>{l(...ui55.cinematic.uiADifferentSizeCreatesANew)}</p>
    </details>
  )
}
export function Inspector({ s }: { s: Session }) {
  const { k, change, locked, dir, l, cam } = s
  return (
    <aside className="cc-right">
      <h3>
        {l(...ui55.common.uiInspector)}{' '}
        <span>
          {s.size.width} × {s.size.height}
        </span>
      </h3>
      {dir && (
        <div className="cc-advice">
          <strong>{l(routes[dir.route].en, routes[dir.route].ko)}</strong>
          <p>
            {l(...ui55.cinematic.uiFor)}
            {l(
              k.emotion,
              '중립|평온|희망|슬픔|긴장|놀람|영감|향수|결단|호기심|해소'.split('|')[
                emotions.indexOf(k.emotion)
              ]
            )}{' '}
            · {(cam!.duration / s.a.fps).toFixed(2)}s ·{' '}
            {Math.round(evaluateCameraAtFrame(cam!, 0, s.a.fps).zoom * 100)} →{' '}
            {Math.round(evaluateCameraAtFrame(cam!, cam!.duration - 1, s.a.fps).zoom * 100)}%
          </p>
          <p>
            {dir.method === 'Tracking'
              ? l(...ui55.cinematic.uiFocusFollowsSourceTimeMeasurementsReview)
              : dir.route === 0
                ? l(...ui55.cinematic.uiHoldTheShotToGiveThe)
                : s.r.analysis?.dense
                  ? l(...ui55.cinematic.uiADenseExplanationCallsForRestrained)
                  : s.r.cues.length
                    ? l(...ui55.cinematic.uiAllowRoomBelowTheSubjectFor)
                    : s.r.transitions.length
                      ? l(...ui55.cinematic.uiAllowTheTransitionToSettleBefore)
                      : l(...ui55.cinematic.uiReviewTheSubjectAndAdjustThe)}
          </p>
          {cam!.maxZoom < routes[dir.route].range[1] && (
            <p>
              {l(...ui55.cinematic.uiZoomLimit)} · {(cam!.maxZoom * 100).toFixed(1)}%
            </p>
          )}
        </div>
      )}
      {cam && (
        <button disabled={!!s.job} onClick={() => s.edit((c) => (c.locked = !c.locked), true)}>
          {cam.locked ? l(...ui55.cinematic.uiUnlockPath) : l(...ui55.cinematic.uiLockPath)}
        </button>
      )}
      <fieldset disabled={locked}>
        <Pick
          label={l(...ui55.common.uiMode)}
          list={modes}
          ko="수동|제안|보조|반자동|완전 자동|사용자 지정"
          value={k.mode}
          on={(mode) => change({ mode })}
        />
        <label>
          {l(...ui55.common.uiStyle)}
          <select value={k.style} onChange={(e) => change(profile(+e.target.value, k))}>
            {styles.map((v, i) => (
              <option value={i} key={i}>
                {l(v.en, v.ko)}
              </option>
            ))}
          </select>
        </label>
        <Pick
          label={l(...ui55.cinematic.uiEmotion)}
          list={emotions}
          ko="중립|평온|희망|슬픔|긴장|놀람|영감|향수|결단|호기심|해소"
          value={k.emotion}
          on={(emotion) => change({ emotion })}
        />
        <Pick
          label={l(...ui55.cinematic.uiComposition)}
          list={compositions}
          ko="중앙|삼분할|황금비|대칭|왼쪽|오른쪽|머리 여백|진행 여백|여백|그룹|인물|풍경|다큐멘터리|인터뷰|제품|자막 보호"
          value={k.composition}
          on={(composition) => change({ composition })}
        />
        <Pick
          label={l(...ui55.cinematic.uiGaze)}
          list={['Left', 'Right', 'Front'] as const}
          ko="왼쪽|오른쪽|정면"
          value={k.gaze}
          on={(gaze) => change({ gaze })}
        />
        <Num
          label={l(...ui55.common.uiIntensity)}
          value={k.intensity}
          min={0}
          max={100}
          on={(intensity) => change({ intensity })}
        />
        <input
          type="range"
          min={0}
          max={100}
          value={k.intensity}
          onPointerDown={() => (s.drag.current = s.plans)}
          onPointerUp={s.end}
          onChange={(e) => change({ intensity: +e.target.value })}
        />
        <Num
          label={l(...ui55.common.uiSpeed)}
          value={k.speed}
          min={0.1}
          max={4}
          step={0.1}
          on={(speed) => change({ speed })}
        />
        <Subjects s={s} />
        <Reframe s={s} />
        <DepthPanel s={s} />
        <details>
          <summary>{l(...ui55.cinematic.uiTimingContinuity)}</summary>
          <Pick
            label={l(...ui55.common.uiConnect)}
            list={continuity}
            ko="끔|방향 유지|모션 일치|위치 일치|확대 방향|교대|고정 삽입|부드럽게|초기화"
            value={k.continuity}
            on={(continuity) => change({ continuity })}
          />
          {(
            [
              'staticRatio',
              'maxZoom',
              'damping',
              'holdIn',
              'holdOut',
              'delay',
              'maxAcceleration',
              'seed'
            ] as const
          ).map((v, i) => (
            <Num
              key={v}
              label={l(
                [
                  'Static ratio',
                  'Max zoom',
                  'Damping',
                  'Hold in (f)',
                  'Hold out (f)',
                  'Delay (f)',
                  'Acceleration limit',
                  'Seed'
                ][i],
                ['고정 비율', '최대 확대', '감쇠', '시작 정지', '끝 정지', '지연', '가속 한도', '시드'][i]
              )}
              min={v === 'maxZoom' || v === 'maxAcceleration' ? 1 : 0}
              max={[1, 4, 1, s.last, s.last, s.last, 100, 4294967295][i]}
              step={i <= 2 ? 0.05 : 1}
              value={k[v]}
              on={(x) => change({ [v]: x })}
            />
          ))}
          {(['x1', 'y1', 'x2', 'y2'] as const).map((v) => (
            <Num
              key={v}
              label={l(...ui55.cinematic.uiBezier) + v}
              min={0}
              max={1}
              step={0.05}
              value={k.custom[v]}
              on={(x) =>
                s.dir
                  ? s.edit((c) => {
                      c.direction!.settings.custom[v] = x
                      for (const p of c.poses) if (!p.locked) p.ease = 'Bezier'
                    })
                  : change({ custom: { ...k.custom, [v]: x } })
              }
            />
          ))}
        </details>
      </fieldset>
      <Issues s={s} />
    </aside>
  )
}
