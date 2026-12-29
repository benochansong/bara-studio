import { ui55 } from '../i18n/labels'
import { Control } from '../animation/Controls'
import { groups } from '../../../shared/animation/model'
import { MotionPresets } from '../animation/Presets'
import { useState, useEffect, type ReactNode } from 'react'
import {
  FlipHorizontal2,
  FlipVertical2,
  Link2,
  Unlink2,
  ChevronRight,
  AlignHorizontalJustifyStart,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  LocateFixed
} from 'lucide-react'
import { type Transform } from '../../../shared/project'
import { setAnchor } from '../../../shared/geometry'
import {
  map,
  directions,
  align,
  distribute,
  fit,
  shape,
  groupChange,
  crops
} from '../../../shared/transformTools'
import { useProjectStore, useSelectionStore } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { useTools, visuals, primary, apply, cancelDrag, preview } from './state'
import { useT } from '../i18n'
import { Numeric, OpacitySlider } from './Numeric'
import { Attributes, VisualPresets } from './Presets'
import { views } from '../preview/view'
import { program } from '../preview/transport'
function Section({ name, open = false, children }: { name: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open}>
      <summary>
        <ChevronRight size={13} />
        {name}
      </summary>
      {children}
    </details>
  )
}
export function TransformInspector() {
  program.use((s) => s.frame)
  const { project, offline } = useProjectStore(),
    ids = useSelectionStore((s) => s.clipIds),
    list = visuals(project, ids, offline)
  const l = useLabel(),
    t = useT(),
    tools = useTools(),
    [pixels, units] = useState(false),
    [target, reference] = useState<'frame' | 'selection' | 'key'>('frame')
  useEffect(
    () => () => {
      cancelDrag()
      if (useTools.getState().draft) preview()
    },
    []
  )
  if (!list.length) return <p>{t('noVisual')}</p>
  const a = primary(list),
    multi = list.length > 1,
    v = a.t
  const locked = list.some((a) => a.locked),
    missing = list.some((a) => a.offline)
  const op = (fn: (t: Transform) => Transform) => apply(map(list, (a) => fn(a.t)))
  const rotate = (angle: number) =>
    multi && tools.relative
      ? apply(groupChange(list, { x: 0, y: 0 }, 1, angle))
      : op((t) => ({ ...t, rotation: t.rotation + angle }))
  const names = [
    l(...ui55.transform.uiAlignLeft),
    l(...ui55.transform.uiCenterHorizontally),
    l(...ui55.transform.uiAlignRight),
    l(...ui55.transform.uiAlignTop),
    l(...ui55.transform.uiCenterVertically),
    l(...ui55.transform.uiAlignBottom),
    l(...ui55.transform.uiCenterInFrame)
  ]
  const icons = [
    AlignHorizontalJustifyStart,
    AlignHorizontalJustifyCenter,
    AlignHorizontalJustifyEnd,
    AlignVerticalJustifyStart,
    AlignVerticalJustifyCenter,
    AlignVerticalJustifyEnd,
    LocateFixed
  ]
  const button = (i: number) => {
    const Icon = icons[i]
    return (
      <button
        key={i}
        data-tip={names[i]}
        aria-label={names[i]}
        onClick={() =>
          apply(align(list, directions[i], i === 6 || !multi ? 'frame' : target, a.id), 'alignClips')
        }
      >
        <Icon size={15} />
      </button>
    )
  }
  const keep = tools.keep
  const labels = [
    l(...ui55.transform.uiTopLeft),
    l(...ui55.transform.uiTopCenter),
    l(...ui55.transform.uiTopRight),
    l(...ui55.transform.uiMiddleLeft),
    l(...ui55.transform.uiCenter),
    l(...ui55.transform.uiMiddleRight),
    l(...ui55.transform.uiBottomLeft),
    l(...ui55.transform.uiBottomCenter),
    l(...ui55.transform.uiBottomRight)
  ]
  return (
    <div className="transformUI" tabIndex={-1} key={ids.join('|')}>
      <div className="tfTitle">
        {multi ? list.length + ' ' + l(...ui55.transform.uiVisualLayers) : a.clip.name}
      </div>
      {list.some((x) => x.clip.camera?.enabled) && (
        <p>{l(...ui55.transform.uiCameraActiveEditTheBaseHere)}</p>
      )}
      {(locked || missing || tools.issue) && (
        <div className="warn" role="alert">
          {t(locked ? 'lockedTransform' : missing ? 'offlineTransform' : tools.issue || 'invalidTransform')}
        </div>
      )}
      <fieldset disabled={locked || missing}>
        {multi && (
          <div className="tfButtons">
            <button aria-pressed={tools.relative} onClick={() => useTools.setState({ relative: true })}>
              {l(...ui55.transform.uiGroupUniform)}
            </button>
            <button aria-pressed={!tools.relative} onClick={() => useTools.setState({ relative: false })}>
              {l(...ui55.transform.uiIndividual)}
            </button>
          </div>
        )}
        <Section name={t('transform')} open>
          <div className="tfRow">
            <span className="tfHint">{l(...ui55.transform.uiPositionPx)}</span>
            {button(6)}
            <button
              onClick={() =>
                apply(
                  map(list, (a) => ({ ...a.t, x: -a.t.anchorX, y: -a.t.anchorY })),
                  'resetVisual'
                )
              }
            >
              {l(...ui55.transform.uiResetPosition)}
            </button>
          </div>
          {!multi && <Control v={a} paths={groups.position} title={l(...ui55.common.uiPosition)} />}{' '}
          <Numeric list={list} k="x" />
          <Numeric list={list} k="y" />
          <div className="tfRow">
            <button
              data-tip={l(...ui55.transform.ui100FitsTheSourceInThe)}
              aria-pressed={v.linked}
              onClick={() => op((t) => ({ ...t, linked: !v.linked }))}
            >
              {v.linked ? <Link2 size={13} /> : <Unlink2 size={13} />}
              {l(...ui55.transform.uiUniformScale)}
            </button>
            <button
              onClick={() =>
                op((t) => ({
                  ...t,
                  scaleX: Math.sign(t.scaleX || 1) * 100,
                  scaleY: Math.sign(t.scaleY || 1) * 100
                }))
              }
            >
              {l(...ui55.transform.uiResetScale)}
            </button>
          </div>
          {!multi && <Control v={a} paths={groups.scale} title={l(...ui55.transform.uiScale)} />}{' '}
          <Numeric list={list} k="scaleX" />
          <Numeric list={list} k="scaleY" />
          {!multi && <Control v={a} paths={groups.rotation} title={l(...ui55.common.uiRotation)} />}{' '}
          <Numeric list={list} k="rotation" />
          <div className="tfButtons">
            {!multi && <Control v={a} paths={groups.flip} title={l(...ui55.transform.uiFlip)} />}
            {[-90, 90, 180].map((n) => (
              <button key={n} onClick={() => rotate(n)}>
                {n > 0 ? '+' : ''}
                {n}°
              </button>
            ))}
            <button
              aria-pressed={v.scaleX < 0}
              aria-label={l(...ui55.transform.uiFlipHorizontal)}
              data-tip={l(...ui55.transform.uiFlipHorizontal)}
              onClick={() => op((t) => ({ ...t, scaleX: -t.scaleX }))}
            >
              <FlipHorizontal2 size={16} />
            </button>
            <button
              aria-pressed={v.scaleY < 0}
              aria-label={l(...ui55.transform.uiFlipVertical)}
              data-tip={l(...ui55.transform.uiFlipVertical)}
              onClick={() => op((t) => ({ ...t, scaleY: -t.scaleY }))}
            >
              <FlipVertical2 size={16} />
            </button>
            <button
              onClick={() => op((t) => ({ ...t, scaleX: Math.abs(t.scaleX), scaleY: Math.abs(t.scaleY) }))}
            >
              {l(...ui55.transform.uiResetFlip)}
            </button>
          </div>
          {!multi && <Control v={a} paths={groups.opacity} title={l(...ui55.common.uiOpacity)} />}{' '}
          <Numeric list={list} k="opacity" />
          <OpacitySlider list={list} />
          <div className="tfButtons">
            {[0, 25, 50, 75, 100].map((n) => (
              <button
                key={n}
                aria-pressed={list.every((a) => a.t.opacity === n)}
                onClick={() => op((t) => ({ ...t, opacity: n }))}
              >
                {n}%
              </button>
            ))}
          </div>
        </Section>
        <Section name={l(...ui55.transform.uiAnimationPresets)}>
          <MotionPresets list={list} />
        </Section>
        <Section name={l(...ui55.transform.uiAnchorPoint)}>
          {!multi && <Control v={a} paths={groups.anchor} title={l(...ui55.transform.uiAnchorPoint)} />}{' '}
          <Numeric list={list} k="anchorX" />
          <Numeric list={list} k="anchorY" />
          <label>
            <input
              type="checkbox"
              checked={keep}
              onChange={(e) => useTools.setState({ keep: e.target.checked })}
            />{' '}
            {l(...ui55.transform.uiKeepContentInPlace)}
          </label>
          <div className="tfRow">
            <div className="anchorGrid">
              {labels.map((v, i) => (
                <button
                  key={i}
                  aria-label={v}
                  data-tip={v}
                  onClick={() =>
                    apply(
                      map(list, (a) => {
                        const g = shape(a)
                        return setAnchor(
                          a.t,
                          { x: (g.w * ((i % 3) - 1)) / 2, y: (g.h * (Math.floor(i / 3) - 1)) / 2 },
                          keep
                        )
                      }),
                      'directAnchor'
                    )
                  }
                >
                  ●
                </button>
              ))}
            </div>
            <button onClick={() => op((t) => setAnchor(t, { x: 0, y: 0 }, keep))}>
              {l(...ui55.transform.uiResetAnchor)}
            </button>
          </div>
        </Section>
        <Section name={t('crop')}>
          <div className="tfButtons">
            <button
              disabled={multi}
              aria-pressed={tools.mode === 'crop'}
              onClick={() =>
                useTools.setState({ mode: tools.mode === 'crop' ? 'select' : 'crop', show: true })
              }
            >
              {l(...ui55.transform.uiEditCrop)}
            </button>
            <button onClick={() => units(!pixels)}>{pixels ? 'px' : '%'}</button>
            <button onClick={() => op((t) => ({ ...t, left: 0, right: 0, top: 0, bottom: 0 }))}>
              {l(...ui55.transform.uiResetCrop)}
            </button>
          </div>
          {!multi && <Control v={a} paths={groups.crop} title={l(...ui55.transform.uiCrop)} />}{' '}
          {crops.map((k) => (
            <Numeric list={list} key={k} k={k} pixels={pixels} />
          ))}
        </Section>
        <Section name={l(...ui55.transform.uiAlignDistribute)}>
          <select
            aria-label={l(...ui55.transform.uiAlignTo)}
            disabled={!multi}
            value={multi ? target : 'frame'}
            onChange={(e) => reference(e.target.value as typeof target)}
          >
            <option value="frame">{l(...ui55.transform.uiSequence)}</option>
            <option value="selection">{l(...ui55.common.uiSelection)}</option>
            <option value="key">
              {l(...ui55.transform.uiKeyObject)} · {a.clip.name}
            </option>
          </select>
          <div className="tfButtons">{directions.map((_, i) => button(i))}</div>
          {(['x', 'y'] as const).map((axis) => (
            <div className="tfButtons" key={axis}>
              {[false, true].map((spacing) => (
                <button
                  key={String(spacing)}
                  disabled={list.length < 3}
                  onClick={() => apply(distribute(list, axis, spacing), 'distributeClips')}
                >
                  {axis === 'x' ? l(...ui55.transform.uiHorizontal) : l(...ui55.transform.uiVertical)}
                  {spacing ? l(...ui55.transform.uiSpacing) : l(...ui55.transform.uiCenters)}
                </button>
              ))}
            </div>
          ))}
        </Section>
        <Section name={l(...ui55.transform.uiQuickActions)} open>
          <div className="tfButtons">
            {(['fit', 'fill', 'actual', 'width', 'height'] as const).map((k, i) => (
              <button key={k} onClick={() => apply(map(list, (a) => fit(a, k)))}>
                {
                  [
                    l(...ui55.transform.uiFitToFrame),
                    l(...ui55.transform.uiFillFrame),
                    l(...ui55.transform.uiActualSize),
                    l(...ui55.transform.uiFitWidth),
                    l(...ui55.transform.uiFitHeight)
                  ][i]
                }
              </button>
            ))}
            <button
              onClick={() => {
                program.seek(a.clip.startFrame)
                views.program.setState({ zoom: 0, x: 0, y: 0 })
                apply(align(list, 'center', 'frame', a.id), 'alignClips')
              }}
            >
              {l(...ui55.transform.uiRevealCenter)}
            </button>
          </div>
          <Attributes list={list} />
        </Section>
        <Section name={t('applyVisualPreset')}>
          <VisualPresets list={list} />
        </Section>
        <Section name={l(...ui55.transform.uiSmartGuides)}>
          <label>
            <input
              type="checkbox"
              checked={tools.snap}
              onChange={(e) => useTools.setState({ snap: e.target.checked })}
            />{' '}
            {l(...ui55.transform.uiCanvasSnapping)}
          </label>
          <div>
            {l(...ui55.transform.uiThreshold)} · {tools.radius}px
          </div>
          <input
            type="range"
            min="2"
            max="20"
            value={tools.radius}
            aria-label={l(...ui55.transform.uiSnapDistance)}
            onChange={(e) => useTools.setState({ radius: +e.target.value })}
          />
          {(['customX', 'customY'] as const).map((key) => (
            <label className="tfRow" key={key}>
              {l(...ui55.transform.uiCustomGuide) + key.slice(-1)}
              <input
                type="number"
                value={tools[key]}
                onChange={(e) => useTools.setState({ [key]: e.target.value })}
              />
            </label>
          ))}
        </Section>
        <Section name={t('blend')}>
          <select
            value={v.blend}
            aria-label={t('blendMode')}
            onChange={(e) => op((t) => ({ ...t, blend: e.target.value as Transform['blend'] }))}
          >
            {(['normal', 'multiply', 'screen', 'overlay', 'matteAlpha', 'matteLuma'] as const).map((k) => (
              <option key={k} value={k}>
                {t(k)}
              </option>
            ))}
          </select>
        </Section>
      </fieldset>
    </div>
  )
}
