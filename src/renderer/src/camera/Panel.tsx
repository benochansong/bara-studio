import { ui55 } from '../i18n/labels'
import { GraphicLink } from '../graphics/Workspace'
import { CameraLink } from '../cinematic/Workspace'
import { useState } from 'react'
import { Camera as Icon, Play, Check as Apply } from 'lucide-react'
import { createCamera, type Camera } from '../../../shared/camera/model'
import { names, typeRoutes, resizeMotion } from '../../../shared/camera/presets'
import { active, sequenceSettings } from '../../../shared/project'
import { bakeCamera } from '../../../shared/camera/bake'
import { commit, current } from '../animation/state'
import { useProjectStore, useSelectionStore } from '../stores/editor'
import type { Visual } from '../transform/state'
import { useLabel } from '../components/engine/state'
import { useT } from '../i18n'
import { fps } from '../features/time'
import { applyCamera, useCamera, settingsFor, previewClip, clear, setCamera, propose, choose } from './state'
import { Check, Value, Group, Strength, enough } from './Controls'
import { Batch } from './Batch'
import { Scene } from './Scene'
import { Library, reuse } from './Library'
import { Keys, Lens, Advanced } from './Details'
import s from './camera.module.css'
function Edit({ v }: { v: Visual }) {
  const { draft, clipboard } = useCamera(),
    c = draft ?? settingsFor(v.clip),
    l = useLabel(),
    p = useProjectStore((x) => x.project)
  const rate = fps(sequenceSettings(p).frameRate),
    [confirm, set] = useState(false)
  const enabled = !!(draft ?? v.clip.camera)?.enabled
  const asset = p.mediaAssets.find((a) => a.id === v.clip.assetId)
  const setMotion = (change: Partial<Camera>) => propose({ ...c, enabled, ...change })
  const canBake =
    enabled &&
    !c.direction?.depth &&
    c.direction?.settings.reframe !== 'Blur' &&
    !c.layers.length &&
    !c.blur.enabled &&
    v.clip.durationFrames <= 10000
  return (
    <>
      <Group title={l(...ui55.camera.uiCameraMotion)} icon={<Icon size={15} />} open>
        <div className={s.row}>
          <strong title={v.clip.name}>{v.clip.name}</strong>
          <span>{v.clip.durationFrames} f</span>
        </div>
        <Check
          label={l(...ui55.camera.uiEnableCameraMotion)}
          value={enabled}
          on={(enabled) => setMotion({ enabled })}
        />
        <label className={s.row}>
          {l(...ui55.camera.uiMotionType)}
          <select
            aria-label={l(...ui55.camera.uiMotionType)}
            value={c.preset}
            onChange={(e) => choose(v.clip, +e.target.value, c.intensity)}
          >
            {typeRoutes.map((i, k) => (
              <option key={k} value={i} disabled={i >= 30 && !enough(c)}>
                {
                  l(
                    'Static|Ken Burns|Pan left|Pan right|Pan up|Pan down|Push in|Pull out|Dolly left|Dolly right|Tilt up (2D)|Tilt down (2D)|Diagonal|Drift|Roll|Arc|Focus tracking',
                    '고정|켄 번즈|왼쪽|오른쪽|위로|아래로|전진|후진|달리 왼쪽|달리 오른쪽|틸트 위 (2D)|틸트 아래 (2D)|대각선|부유|회전|원호|초점 추적'
                  ).split('|')[k]
                }
              </option>
            ))}
            {names.map(
              ([a, b], i) =>
                !typeRoutes.includes(i) && (
                  <option value={i} key={i} disabled={i >= 30 && !enough(c)}>
                    {l(a, b)}
                  </option>
                )
            )}
          </select>
        </label>
        {!enough(c) && <p>{l(...ui55.camera.ui2dOnlyAddLayersForDepth)}</p>}
        <Strength
          value={c.intensity}
          on={(intensity) => choose(v.clip, c.preset < 0 ? 0 : c.preset, intensity)}
        />
        <Value
          label={l(...ui55.camera.uiDurationF)}
          n={c.duration}
          min={1}
          max={Math.max(c.duration, v.clip.durationFrames)}
          step={1}
          change={(n) => {
            try {
              propose(resizeMotion(c, n))
            } catch {
              setCamera({ issue: 'cameraInvalid' })
            }
          }}
        />
        <Check
          label={l(...ui55.common.uiReverseDirection)}
          value={c.reverse}
          on={(reverse) => setMotion({ reverse, enabled: true })}
        />
        {(v.src.width < v.frame.width || v.src.height < v.frame.height) && (
          <p className={s.warn}>{l(...ui55.camera.uiLowResolutionZoomMaySoftenDetail)}</p>
        )}
        {asset?.metadata.hasAlpha && <p className={s.warn}>{l(...ui55.camera.uiCheckTransparentEdges)}</p>}
      </Group>
      <Keys c={c} v={v} rate={rate} />
      <Lens c={c} />
      <Scene c={c} v={v} rate={rate} />
      <Library c={c} v={v} />
      <Group title={l(...ui55.camera.uiCameraTools)}>
        <Check
          label={l(...ui55.camera.uiLockMotionForBatch)}
          value={c.locked}
          on={(locked) => setMotion({ locked })}
        />
        <Check
          label={l(...ui55.camera.uiExcludeClip)}
          value={c.excluded}
          on={(excluded) => setMotion({ excluded })}
        />
        <div className={s.actions}>
          <button onClick={() => setCamera({ clipboard: structuredClone(c) })}>
            {l(...ui55.camera.uiCopyMotion)}
          </button>
          <button
            disabled={!clipboard || (clipboard.preset >= 30 && !enough(c))}
            onClick={() => clipboard && reuse(c, v, clipboard)}
          >
            {l(...ui55.common.uiPaste)}
          </button>
        </div>
        <button disabled={!canBake} onClick={() => set(!confirm)}>
          {l(...ui55.camera.uiConvertToKeyframes)}
        </button>
        {!canBake && <p>{l(...ui55.camera.uiRequiresEnabledSinglePlaneMotionBlur)}</p>}
        {canBake && confirm && (
          <>
            <p className={s.warn}>{l(...ui55.camera.uiReplacePositionScaleRotationAndAnchor)}</p>
            <button
              onClick={() => {
                if (
                  !commit(
                    [v],
                    () => new Map([[v.id, bakeCamera({ ...v.clip, camera: c }, v.src, v.frame, rate)]]),
                    'cameraBake'
                  )
                )
                  setCamera({ issue: 'cameraInvalid' })
                set(false)
              }}
            >
              {l(...ui55.camera.uiConfirmConversion)}
            </button>
          </>
        )}
      </Group>
      <Advanced c={c} />
    </>
  )
}
export function CameraPanel() {
  const l = useLabel(),
    t = useT(),
    { issue, plan, progress, draft } = useCamera(),
    p = useProjectStore((x) => x.project)
  useSelectionStore()
  const v = current(),
    ok = v && !v.locked && !v.offline
  const first = plan?.generatedMotions[0]?.id
  const clip = plan
    ? active(p)
        .tracks.flatMap((a) => a.clips)
        .find((a) => a.id === first)
    : v?.clip
  return (
    <div className={s.root} data-camera-panel="">
      <div className={s.scroll}>
        <CameraLink id={v?.clip.id} />
        <GraphicLink id={v?.clip.id} />
        <Batch key={p.id + active(p).id} />
        {!plan &&
          progress < 0 &&
          (v?.clip.camera?.direction ? (
            <p>{l(...ui55.camera.uiEditThisPathInCameraDirector)}</p>
          ) : ok ? (
            <Edit v={v} key={v.id} />
          ) : (
            <p>{l(...ui55.camera.uiChooseAnUnlockedImageOrVideo)}</p>
          ))}
      </div>
      {issue && <p className={s.warn}>{t(issue)}</p>}
      <div className={s.footer}>
        <button disabled={!clip || progress >= 0} onClick={() => clip && previewClip(clip)}>
          <Play size={12} />
          {l(...ui55.common.uiPreview)}
        </button>
        <button
          disabled={!ok || !!plan || progress >= 0}
          onClick={() => {
            if (v) {
              propose({ ...createCamera(v.id, v.clip.durationFrames), enabled: false })
              setCamera({ pose: 0 })
            }
          }}
        >
          {l(...ui55.common.uiReset)}
        </button>
        <button data-camera-cancel="" onClick={clear}>
          {l(...ui55.common.uiCancel)}
        </button>
        <button
          className={s.primary}
          data-camera-apply=""
          disabled={!draft && !plan?.generatedMotions.length}
          onClick={applyCamera}
        >
          <Apply size={13} />
          {l(...ui55.common.uiApply)}
        </button>
      </div>
    </div>
  )
}
