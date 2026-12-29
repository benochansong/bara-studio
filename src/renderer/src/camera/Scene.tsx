import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { Eye, EyeOff, Lock, Unlock, Layers3, Trash2 } from 'lucide-react'
import { makePlane, type Camera, type Plane } from '../../../shared/camera/model'
import { evaluateCameraAtFrame } from '../../../shared/camera/optics'
import { useProjectStore } from '../stores/editor'
import type { Visual } from '../transform/state'
import { useLabel } from '../components/engine/state'
import { now, propose, previewClip } from './state'
import { Group, Pick, Value, enough } from './Controls'
import { program } from '../preview/transport'
import s from './camera.module.css'
function Diagram({ c, rate }: { c: Camera; rate: number }) {
  const l = useLabel(),
    [view, set] = useState('perspective'),
    [zoom, scale] = useState(1)
  program.use((s) => s.frame)
  const k = evaluateCameraAtFrame(c, now(), rate),
    side = view === 'side'
  const axis = side ? k.y : k.x,
    aim = (side ? c.targetY : c.targetX) / c.targetZ,
    span = side ? 1080 : 1920
  const point = (d: number, x: number) => [110 + ((x - axis) / span) * 85 * zoom, 119 - (d - k.z) * 42 * zoom]
  const [cx, cy] = point(k.z, axis),
    [tx, ty] = point(c.targetZ, aim)
  const lens = Math.tan((c.fov * Math.PI) / 360) * 100 * zoom
  return (
    <>
      <Pick
        label={l(...ui55.camera.uiSceneView)}
        options={['perspective', 'top', 'side']}
        labels={l('Perspective|Top|Side', '원근|위|측면').split('|')}
        value={view}
        on={set}
      />
      <svg viewBox="0 0 220 132" className={s.diagram}>
        <path
          d={'M' + cx + ' ' + cy + ' L' + (tx - lens) + ' 5 H' + (tx + lens) + 'Z'}
          fill="#4285ff29"
          stroke="#4285ff"
          strokeDasharray="3 3"
        />
        {c.layers.map((layer, i) => {
          const [x, y] = point(layer.depth, side ? layer.y : layer.x),
            w = zoom * (view === 'perspective' ? 48 / Math.max(0.4, layer.depth - k.z) : 52)
          return (
            <g key={layer.id} opacity={layer.visible ? 1 : 0.35}>
              <rect
                x={x - w}
                y={y - 3}
                width={2 * w}
                height={view === 'perspective' ? 14 : 3}
                rx="1.5"
                fill={['#4285ff', '#31ad93', '#bc8230'][i % 3]}
              />
              <text x={x} y={y - 6} fontSize="9" textAnchor="middle" fill="white">
                L{i + 1} · {layer.depth.toFixed(2)}
              </text>
            </g>
          )
        })}
        <circle cx={cx} cy={cy} r={4} fill="white" />
        <circle cx={tx} cy={ty} r={3} fill="#ffbf58" />
      </svg>
      <output>
        X {k.x.toFixed(1)}　Y {k.y.toFixed(1)}　Z {k.z.toFixed(2)}
      </output>
      <Value label={l(...ui55.camera.uiViewZoom)} n={zoom} min={0.08} max={4} change={scale} />
      <div className={s.actions}>
        <button
          onClick={() => {
            scale(1)
            set('perspective')
          }}
        >
          {l(...ui55.common.uiResetView)}
        </button>
        <button onClick={() => scale(2.3 / Math.max(0.8, ...c.layers.map((p) => Math.abs(p.depth - k.z))))}>
          {l(...ui55.camera.uiFitScene)}
        </button>
      </div>
    </>
  )
}
export function Scene({ c, v, rate }: { c: Camera; v: Visual; rate: number }) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    { project, offline } = useProjectStore()
  const [asset, select] = useState(''),
    [index, pick] = useState(0),
    list = c.layers
  const images = project.mediaAssets.filter((a) => a.type === 'image' && !offline.includes(a.id))
  const image =
    images.find((a) => a.id === asset) ??
    images.find((a) => a.id !== v.clip.assetId && !list.some((x) => x.assetId === a.id)) ??
    images[0]
  const i = Math.min(index, list.length - 1),
    layer = list[i]
  function update(layers: Plane[]) {
    propose({ ...c, enabled: true, layers })
  }
  const put = (change: Partial<Plane>) => update(list.map((p, j) => (i === j ? { ...p, ...change } : p)))
  function swap(j: number) {
    const a = list.slice()
    a[i] = list[j]
    a[j] = layer
    update(a)
    pick(j)
  }
  const controls = (
    key: keyof Pick<
      Plane,
      'depth' | 'multiplier' | 'x' | 'y' | 'rotation' | 'opacity' | 'scale' | 'anchorX' | 'anchorY'
    >,
    label: string,
    min = 0,
    max = 1
  ) => <Value label={label} min={min} max={max} n={layer[key]} change={(n) => put({ [key]: n })} />
  return (
    <Group title={l(...ui55.camera.uiParallax) + ' · ' + list.length} icon={<Layers3 size={14} />}>
      {!v.image ? (
        <p>{l(...ui55.camera.uiRequiresStillImages)}</p>
      ) : (
        <>
          {!enough(c) && <p>{l(...ui55.camera.uiCombineSeparateImagesFrontToBack)}</p>}
          <Pick
            label={l(...ui55.common.uiImage)}
            value={image?.id ?? ''}
            on={select}
            options={images.map((a) => a.id)}
            labels={images.map((a) => a.name)}
          />
          <div className={s.actions}>
            <button
              data-add-plane=""
              disabled={
                !image ||
                list.length >= 20 ||
                (!list.length && image.id === v.clip.assetId) ||
                list.some((a) => a.assetId === image.id)
              }
              onClick={() => {
                const other = list.length ? list : [makePlane(v.clip.assetId!, v.clip.name, 1.85)]
                update([makePlane(image.id, image.name, list.length ? 0.45 : 0.6), ...other])
                pick(0)
                select('')
              }}
            >
              {list.length ? l(...ui55.camera.uiAddLayer) : l(...ui55.camera.uiConvertToParallaxScene)}
            </button>
            {layer && (
              <button
                disabled={!image || layer.locked || list.some((a) => a.assetId === image.id)}
                onClick={() => put({ assetId: image.id, name: image.name })}
              >
                {l(...ui55.common.uiReplace)}
              </button>
            )}
          </div>
          {list.map((a, j) => (
            <div key={a.id} className={s.layer}>
              <button aria-pressed={i === j} onClick={() => pick(j)}>
                {j + 1} · {a.name}
              </button>
              <button
                title={l(...ui55.camera.uiVisibility)}
                disabled={a.locked}
                onClick={() => update(list.map((p) => (p === a ? { ...p, visible: !p.visible } : p)))}
              >
                {a.visible ? <Eye size={13} /> : <EyeOff size={13} />}
              </button>
              <button
                title={l(...ui55.common.uiLock)}
                onClick={() => update(list.map((p) => (p === a ? { ...p, locked: !p.locked } : p)))}
              >
                {a.locked ? <Lock size={13} /> : <Unlock size={13} />}
              </button>
            </div>
          ))}
          {layer && (
            <>
              <Diagram c={c} rate={rate} />
              <fieldset disabled={layer.locked}>
                {controls('depth', l(...ui55.camera.uiDepth), 0.15, 20)}
                <div className={s.actions}>
                  <button
                    aria-label={uiText55('aUp')}
                    disabled={!i || list[i - 1]?.locked}
                    onClick={() => swap(i - 1)}
                  >
                    ↑
                  </button>
                  <button
                    aria-label={uiText55('aDown')}
                    disabled={i === list.length - 1 || list[i + 1]?.locked}
                    onClick={() => swap(i + 1)}
                  >
                    ↓
                  </button>
                  <button onClick={() => put({ depth: i === 0 ? 0.55 : i === list.length - 1 ? 1.85 : 1 })}>
                    {l(...ui55.common.uiResetDepth)}
                  </button>
                  <button
                    title={l(...ui55.common.uiRemoveLayer)}
                    onClick={() => update(list.filter((p) => p !== layer))}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                {controls('multiplier', l(...ui55.camera.uiMultiplier), 0, 10)}
                {controls('x', 'X', -4000, 4000)}
                {controls('y', 'Y', -4000, 4000)}
                {controls('scale', l(...ui55.common.uiScale), 0.01, 20)}
                {controls('rotation', l(...ui55.common.uiRotation), -360, 360)}
                {controls('opacity', l(...ui55.common.uiOpacity))}
                {controls('anchorX', l(...ui55.camera.uiAnchorX))}
                {controls('anchorY', l(...ui55.camera.uiAnchorY))}
              </fieldset>
              <button onClick={() => previewClip(v.clip)}>{l(...ui55.camera.uiPreviewParallax)}</button>
            </>
          )}
        </>
      )}
    </Group>
  )
}
