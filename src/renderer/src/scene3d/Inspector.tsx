import { useState } from 'react'
import * as T from 'three'
import type { Tools } from './Desk'
import { pathCamera, pose } from '../../../shared/scene3d/motion'
import type { V, Local, Camera, Key } from '../../../shared/scene3d/model'
import { useT } from '../i18n'
import { texture } from './textures'
import { project } from './controller'
const titles =
  'Cinematic Push In|Cinematic Pull Out|Slow Orbit|Fast Orbit|Aerial Flyover|Drone Approach|Crane Up|Crane Down|Dolly Left|Dolly Right|Tracking Shot|Follow Target|Reveal Shot|Establishing Shot|Top Down|Low Angle Hero|Over the Shoulder|Point of View|Smooth Fly Through|Object Inspection|Product Showcase|Architectural Walkthrough|Industrial Machine Tour|Exploded View|Scientific Observation|Planet Orbit|Satellite Zoom|Landscape Panorama|Dramatic Close Up|Cinematic Ending'.split(
    '|'
  )
const korean =
  '시네마틱 접근|시네마틱 후퇴|느린 궤도|빠른 궤도|항공 횡단|드론 접근|크레인 상승|크레인 하강|왼쪽 이동|오른쪽 이동|추적 촬영|대상 따라가기|등장|설정 촬영|수직 조감|낮은 시점|어깨 너머|주관 시점|공간 통과|오브젝트 관찰|제품 전시|건축 탐방|산업 설비 탐방|분해도|과학 관측|행성 궤도|위성 확대|풍경 파노라마|극적 근접|시네마틱 엔딩'.split(
    '|'
  )
function vector(label: string, v: V, fn: (val: V) => void) {
  return (
    <div>
      {label}
      <div className="scVector">
        {v.map((n, i) => (
          <input
            key={i}
            type="number"
            title={'XYZ'[i]}
            value={Math.round(n * 1000) / 1000}
            step={0.1}
            onChange={(ev) => fn(v.map((a, j) => (i === j ? +ev.target.value : a)) as V)}
          />
        ))}
      </div>
    </div>
  )
}
export function Inspector(p: Tools & { tab: string }) {
  const { edit: e, id, update, tr, camera, frame, stage, tab, choose } = p,
    t = useT()
  const { w, b } = stage,
    s = b.scene
  const node = s.entities.find((o) => o.id === id) ?? s.entities[0]
  const o = e.overrides[node.id] ?? {}
  const change = (v: Local) => update({ ...e, overrides: { ...e.overrides, [node.id]: { ...o, ...v } } })
  const c = e.cameras.find((a) => a.id === camera)!
  const fix = (m: Partial<Camera>) =>
    update({ ...e, cameras: e.cameras.map((v) => (v === c ? { ...c, ...m } : v)) })
  const [preset, set] = useState(0)
  const [index, key] = useState(0)
  const k = c.keys[index] ?? c.keys[0]
  const source = (v: T.Vector3) =>
    c.world ? v.toArray() : v.clone().applyMatrix4(w.root.matrix.clone().invert()).toArray()
  const point = (v: Partial<Key>) =>
    fix({ keys: c.keys.map((a) => (a === k ? { ...a, ...v } : a)).sort((a, b) => a.frame - b.frame) })
  const label = (en: string, ko: string) => tr(en, ko)
  if (tab === 'camera')
    return (
      <>
        <h3>{t('scPath')}</h3>
        <select value={preset} onChange={(ev) => set(+ev.target.value)}>
          {titles.map((v, i) => (
            <option key={v} value={i}>
              {i + 1} · {tr(v, korean[i])}
            </option>
          ))}
        </select>
        <button
          onClick={() => {
            const a = pathCamera(
              preset,
              w.center.toArray(),
              w.radius,
              0,
              s.endFrame,
              tr(titles[preset], korean[preset])
            )
            update({ ...e, cameras: [...e.cameras, a] })
            choose(a.id)
            key(0)
          }}
        >
          {tr('Add camera', '카메라 추가')}
        </button>
        <label>
          <input type="checkbox" checked={!!c.locked} onChange={() => fix({ locked: !c.locked })} />
          {tr('Lock', '잠금')}
        </label>
        <fieldset disabled={c.locked}>
          <input value={c.name} maxLength={120} onChange={(ev) => fix({ name: ev.target.value || '01' })} />
          <input
            type="color"
            value={c.color ?? '#4285ff'}
            onChange={(ev) => fix({ color: ev.target.value })}
          />
          <select value={c.path} onChange={(ev) => fix({ path: ev.target.value as Camera['path'] })}>
            <option value="linear">{tr('Linear', '선형')}</option>
            <option value="spline">{tr('Spline', '스플라인')}</option>
            <option disabled={c.keys.length !== 4} value="bezier">
              {tr('Bezier · 4 points', '베지어 · 점 4개')}
            </option>
          </select>
          <label>
            <input type="checkbox" checked={!!c.constant} onChange={() => fix({ constant: !c.constant })} />
            {tr('Constant arc speed', '경로 길이 기준 등속')}
          </label>
          <label>
            <input type="checkbox" checked={!!c.loop} onChange={() => fix({ loop: !c.loop })} />
            {tr('Loop', '반복')}
          </label>
          <button onClick={() => fix({ target: c.target ? undefined : id })}>
            {c.target ? tr('Release', '추적 해제') : tr('Follow', '추적')} · {c.target ?? node.name}
          </button>
          <select
            value={c.keys.indexOf(k)}
            onChange={(ev) => {
              key(+ev.target.value)
              p.seek(c.keys[+ev.target.value].frame)
            }}
          >
            {c.keys.map((a, i) => (
              <option key={i} value={i}>
                {tr('Point', '제어점')} {i + 1} · {a.frame}
              </option>
            ))}
          </select>
          <button
            disabled={c.keys.some((v) => v.frame === frame)}
            onClick={() => {
              const v = pose(c, frame)
              fix({
                keys: [
                  ...c.keys,
                  {
                    frame,
                    target: v.target.toArray(),
                    position: v.position.toArray(),
                    fov: v.fov,
                    rotation: v.rotation?.toArray(),
                    interpolation: 'linear' as const
                  }
                ].sort((a, b) => a.frame - b.frame)
              })
              key(c.keys.filter((v) => v.frame < frame).length)
            }}
          >
            ＋
          </button>
          <button
            disabled={c.keys.length === 1}
            onClick={() => {
              fix({ keys: c.keys.filter((a) => a !== k) })
              key(0)
            }}
          >
            −
          </button>
          <button
            onClick={() =>
              point({
                position: source(stage.free.position),
                rotation: undefined,
                target: source(stage.orbit.target)
              })
            }
          >
            {tr('Use orbit view', '자유 시점 적용')}
          </button>
          {vector(tr('Position', '위치'), k.position, (v) => point({ position: v }))}
          {vector(tr('Look at', '주시점'), k.target ?? source(w.center), (v) =>
            point({ target: v, rotation: undefined })
          )}
          <label>
            {tr('Frame', '프레임')}
            <input
              type="number"
              value={k.frame}
              onChange={(v) => {
                const n = Math.floor(+v.target.value)
                if (n >= 0 && n < s.endFrame && !c.keys.some((a) => a.frame === n)) point({ frame: n })
              }}
            />
          </label>
          <select
            value={c.orthographic ? 'ortho' : 'perspective'}
            onChange={(v) =>
              fix({
                orthographic:
                  v.target.value === 'ortho' ? (w.radius * 2) / (c.world ? 1 : s.unitScale) : undefined
              })
            }
          >
            <option value="perspective">{tr('Perspective', '원근')}</option>
            <option value="ortho">{tr('Orthographic', '직교')}</option>
          </select>
          {c.orthographic ? (
            <label>
              {tr('View height', '시야 높이')}
              <input
                type="number"
                min={0.001}
                value={c.orthographic}
                onChange={(v) => fix({ orthographic: Math.max(0.001, +v.target.value) })}
              />
            </label>
          ) : (
            <label>
              {tr('Vertical FOV', '수직 화각')}{' '}
              <input
                type="number"
                value={k.fov}
                onChange={(v) => point({ fov: T.MathUtils.clamp(+v.target.value, 1, 175) })}
              />
            </label>
          )}
          <label>
            {tr('Bank', '기울기')} °
            <input type="number" value={k.bank ?? 0} onChange={(v) => point({ bank: +v.target.value })} />
          </label>
          <select
            value={k.interpolation}
            onChange={(v) => point({ interpolation: v.target.value as Key['interpolation'] })}
          >
            {['smooth', 'linear', 'hold', 'easeIn', 'easeOut'].map((n, i) => (
              <option key={n} value={n}>
                {tr(n, ['부드럽게', '선형', '유지', '가속', '감속'][i])}
              </option>
            ))}
          </select>
        </fieldset>
      </>
    )
  if (tab === 'time')
    return (
      <>
        <h3>
          {t('scCache')} · {s.simulationCaches.length}
        </h3>
        {s.simulationCaches.slice(0, 20).map((c) => (
          <small key={c.id}>
            {c.id} · {c.samples.length} @ {c.rate.num}/{c.rate.den}
          </small>
        ))}
        <label>
          {tr('Speed', '속도')}
          <input
            type="number"
            step={0.25}
            value={e.speed}
            onChange={(v) => update({ ...e, speed: T.MathUtils.clamp(+v.target.value, -8, 8) })}
          />
        </label>
        <button onClick={() => update({ ...e, frozen: e.frozen === undefined ? frame : undefined })}>
          {e.frozen === undefined ? tr('Freeze', '정지') : tr('Release', '해제')}
        </button>
        <label>
          <input type="checkbox" checked={e.loop} onChange={() => update({ ...e, loop: !e.loop })} />
          {tr('Loop animations', '애니메이션 반복')}
        </label>
        <label>
          {tr('Start animation', '애니메이션 시작')}
          <input
            type="number"
            min="0"
            value={e.motionStart ?? 0}
            onChange={(v) => update({ ...e, motionStart: Math.max(0, Math.floor(+v.target.value)) })}
          />
        </label>
        <label>
          {tr('End animation', '애니메이션 종료')}
          <input
            type="number"
            value={e.motionEnd ?? s.endFrame}
            onChange={(v) =>
              update({ ...e, motionEnd: Math.max(0, Math.min(s.endFrame, Math.floor(+v.target.value))) })
            }
          />
        </label>
        <select value={e.animation} onChange={(v) => update({ ...e, animation: +v.target.value })}>
          <option value={-1}>{tr('Source animation', '원본 애니메이션')}</option>
          {w.motions[0]?.actions.map((a, i) => (
            <option key={i} value={i}>
              {a.getClip().name} · {a.getClip().duration.toFixed(2)}s
            </option>
          ))}
        </select>
        {s.renderPasses.map((o, i) => (
          <label key={i}>
            {o.kind} · {o.file}
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={e.passes?.[i] ?? 0}
              onChange={(v) =>
                update({
                  ...e,
                  passes: s.renderPasses.map((_, j) => (i === j ? +v.target.value : (e.passes?.[j] ?? 0)))
                })
              }
            />
          </label>
        ))}
      </>
    )
  return (
    <>
      <h3>{node.name}</h3>
      <small>
        {node.id} · {node.type}
      </small>
      <label>
        <input
          type="checkbox"
          checked={o.locked ?? node.locked}
          onChange={(v) => change({ locked: v.target.checked })}
        />
        {label('Lock locally', '로컬 잠금')}
      </label>
      <fieldset disabled={o.locked ?? node.locked}>
        <button
          aria-pressed={!(o.hidden ?? !node.visible)}
          onClick={() => change({ hidden: !(o.hidden ?? !node.visible) })}
        >
          {tr('Visible', '표시')}
        </button>
        <button
          aria-pressed={!!e.isolate}
          onClick={() => update({ ...e, isolate: e.isolate ? undefined : id })}
        >
          {tr('Isolate', '단독 표시')}
        </button>
        {(['position', 'rotationDeg', 'scale'] as const).map((k, i) => (
          <div key={k} className={p.tool === k ? 'scActive' : ''}>
            {vector(
              tr(['Position', 'Rotation', 'Scale'][i], ['위치', '회전', '크기'][i]),
              o[k] ?? node[k],
              (v) => change({ [k]: v })
            )}
          </div>
        ))}
        <label>
          {tr('Color', '색상')}
          <input
            type="color"
            value={o.color ?? node.color}
            onChange={(v) => change({ color: v.target.value })}
          />
        </label>
        <label>
          {tr('Opacity', '불투명도')}
          <input
            type="range"
            value={o.opacity ?? node.opacity}
            step={0.01}
            min={0}
            max={1}
            onChange={(v) => change({ opacity: +v.target.value })}
          />
        </label>
        <select
          value={o.texture ?? ''}
          onChange={async (v) => {
            const assetId = v.target.value
            if (!assetId) {
              change({ texture: undefined, textureHash: undefined })
              return
            }
            try {
              const textureHash = await texture(w, assetId)
              change({ texture: assetId, textureHash })
            } catch {
              p.err('missing')
            }
          }}
        >
          <option value="">BARA CANVAS · {tr('Texture', '텍스처')}</option>
          {project().project.canvasLinks?.map((l) => (
            <option key={l.id} value={l.current.assetId}>
              {l.current.name} · {l.current.revision}
            </option>
          ))}
        </select>
        <input
          value={o.label ?? ''}
          maxLength={150}
          placeholder={tr('Tracking label', '추적 문구')}
          onChange={(v) => change({ label: v.target.value })}
        />
        {o.label && (
          <>
            <select
              value={o.edge ?? 'hide'}
              onChange={(v) => change({ edge: v.target.value as Local['edge'] })}
            >
              {['hide', 'clamp', 'arrow'].map((a, i) => (
                <option key={a} value={a}>
                  {tr(a, ['숨김', '가장자리', '방향'][i])}
                </option>
              ))}
            </select>
            <label>
              {t('scFrom')}
              <input
                type="number"
                value={o.from ?? 0}
                onChange={(v) => change({ from: Math.max(0, Math.round(+v.target.value)) })}
              />
            </label>
            <label>
              {t('scTo')}
              <input
                type="number"
                value={o.to ?? s.endFrame}
                onChange={(v) => change({ to: Math.max(0, Math.round(+v.target.value)) })}
              />
            </label>
          </>
        )}
        <button
          onClick={() => {
            const overrides = { ...e.overrides }
            delete overrides[id]
            update({ ...e, overrides })
          }}
        >
          {tr('Reset overrides', '로컬 변경 초기화')}
        </button>
      </fieldset>
      <label>
        {tr('Explode', '분해도')}
        <input
          type="range"
          min={0}
          max={3}
          step={0.01}
          value={e.explode}
          onChange={(v) => update({ ...e, explode: +v.target.value })}
        />
      </label>
      <label>
        {tr('Section', '절단면')}
        <input
          type="checkbox"
          checked={e.section !== undefined}
          onChange={() => update({ ...e, section: e.section === undefined ? w.center.x : undefined })}
        />
      </label>
      {e.section !== undefined && (
        <input
          type="range"
          min={w.center.x - w.radius}
          max={w.center.x + w.radius}
          step={0.01}
          value={e.section}
          onChange={(v) => update({ ...e, section: +v.target.value })}
        />
      )}
      <label>
        {tr('Background', '배경')}
        <input
          type="color"
          value={e.background}
          onChange={(v) => update({ ...e, background: v.target.value })}
        />
      </label>
      <label>
        {tr('Exposure', '노출')}
        <input
          type="range"
          min={0.1}
          max={4}
          step={0.05}
          value={e.brightness}
          onChange={(v) => update({ ...e, brightness: +v.target.value })}
        />
      </label>
    </>
  )
}
