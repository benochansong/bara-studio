import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { eases } from '../../../shared/cinematic/schema'
import { reshape } from '../../../shared/cinematic/path'
import { evaluateCameraAtFrame } from '../../../shared/camera/optics'
import { origin, type Pose } from '../../../shared/camera/model'
import { Num, Pick } from './Controls'
import type { Session } from './session'
export function Timeline({ s }: { s: Session }) {
  const uiText55 = useLocaleText()

  const { cam, l, keyAt, last, n } = s,
    [ratio, scale] = useState(1)
  if (!cam) return <footer>{l(...ui55.cinematic.uiAnalyzeASceneOrSelectA)}</footer>
  const i = Math.min(cam.poses.length - 1, s.key),
    p = cam.poses[i],
    at = evaluateCameraAtFrame(cam, n, s.a.fps),
    blocked = cam.poses.some((p) => p.locked)
  const select = (j: number) => {
    keyAt(j)
    s.play(false)
    s.seek(cam.poses[j].frame)
  }
  const change = (patch: Partial<Pose>) => {
    if (!p.locked) s.edit((c) => Object.assign(c.poses[i], patch))
  }
  function add() {
    const k = {
      ...origin(n),
      uid: crypto.randomUUID(),
      x: at.x,
      y: at.y,
      z: at.z,
      rotation: at.rotation,
      zoom: at.zoom,
      ease: p.ease
    }
    s.edit((c) => (c.poses = [...c.poses, k].sort((a, b) => a.frame - b.frame)))
    keyAt(cam!.poses.filter((q) => q.frame < n).length)
  }
  function curve(kind: string) {
    s.edit((c) => {
      const count = Math.min(last + 1, kind === 'Circle' ? 17 : 9)
      c.poses = Array.from({ length: count }, (_, j) => {
        const u = j / (count - 1),
          t = 2 * Math.PI * u
        return {
          ...origin(Math.round(last * u)),
          uid: crypto.randomUUID(),
          zoom: 1.09,
          x: (kind === 'Circle' ? Math.cos(t) : 2 * u - 1) * 0.035 * s.size.width,
          y: (kind === 'Circle' || kind === 'S' ? Math.sin(t) : -Math.sin(t * 0.5)) * 0.035 * s.size.height,
          ease: 'Linear' as const
        }
      })
    })
    keyAt(0)
  }
  const data = Array.from({ length: 100 }, (_, j) => evaluateCameraAtFrame(cam, (last * j) / 99, s.a.fps))
  return (
    <footer className="cc-time">
      <div className="cc-bar">
        <strong>{l(...ui55.cinematic.uiMotionCurves)}</strong>
        <span style={{ color: '#59cebd' }}>X</span>
        <span style={{ color: '#ffbf79' }}>Y</span>
        <span style={{ color: '#89aaff' }}>{l(...ui55.common.uiZoom)}</span>
        <select value={i} onChange={(e) => select(+e.target.value)}>
          {cam.poses.map((x, j) => (
            <option value={j} key={x.frame}>
              {x.locked ? '◆' : '◇'} {x.frame} f
            </option>
          ))}
        </select>
        <button disabled={s.locked || cam.poses.some((q) => q.frame === n)} onClick={add}>
          + {l(...ui55.cinematic.uiKey)}
        </button>
        <button
          aria-label={uiText55('aRemove')}
          disabled={s.locked || p.locked || cam.poses.length < 2}
          onClick={() => {
            s.edit((c) => c.poses.splice(i, 1))
            keyAt(0)
          }}
        >
          −
        </button>
        <button disabled={s.locked} onClick={() => s.edit((c) => (c.poses[i].locked = !p.locked))}>
          {p.locked ? l(...ui55.common.uiUnlock) : l(...ui55.common.uiLock)}
        </button>
        <button onClick={() => s.copy(structuredClone(cam.poses))}>{l(...ui55.common.uiCopy)}</button>
        <fieldset className="cc-bar" disabled={s.locked || blocked}>
          <button
            disabled={!s.clipboard.length || s.clipboard.at(-1)!.frame > last}
            onClick={() => s.edit((c) => (c.poses = structuredClone(s.clipboard)))}
          >
            {l(...ui55.common.uiPaste)}
          </button>
          {(['Reverse', 'Smooth', 'Scale'] as const).map((v, j) => (
            <button key={v} onClick={() => s.edit((c) => (c.poses = reshape(c.poses, v, last, ratio)))}>
              {l(v, ['반전', '평활화', '시간 배율'][j])}
            </button>
          ))}
          <Num label="×" min={0.1} max={4} step={0.1} value={ratio} on={scale} />
          {['Arc', 'Circle', 'S'].map((v, j) => (
            <button key={v} disabled={last < 2} onClick={() => curve(v)}>
              {l(v, ['원호', '원형', 'S자'][j])}
            </button>
          ))}
        </fieldset>
      </div>
      <div
        className="cc-graph"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          s.seek(Math.round(((e.clientX - rect.left) / rect.width) * last))
        }}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          {['#59cebd', '#ffbf79', '#89aaff'].map((color, j) => (
            <polyline
              key={color}
              stroke={color}
              fill="none"
              points={data
                .map(
                  (q, x) =>
                    (x * 100) / 99 +
                    ',' +
                    (55 - [(q.x / s.size.width) * 500, (q.y / s.size.height) * 500, (q.zoom - 1) * 220][j])
                )
                .join(' ')}
            />
          ))}
        </svg>
        {cam.poses.map((q, j) => (
          <button
            aria-label={uiText55('aPick') + ' · ' + q.frame + ' f'}
            className={i === j ? 'active' : ''}
            style={{ left: (q.frame / Math.max(1, last)) * 100 + '%' }}
            key={j}
            onClick={(e) => {
              e.stopPropagation()
              select(j)
            }}
          />
        ))}
        <i style={{ left: (n / Math.max(1, last)) * 100 + '%' }} />
      </div>
      <fieldset className="cc-bar" disabled={s.locked || !!p.locked}>
        <Num
          label="f"
          min={i ? cam.poses[i - 1].frame + 1 : 0}
          max={(cam.poses[i + 1]?.frame ?? last + 1) - 1}
          value={p.frame}
          on={(frame) => change({ frame })}
        />
        {(['x', 'y', 'zoom', 'rotation', 'z'] as const).map((v, j) => (
          <Num
            name={'cc-key-' + v}
            key={v}
            label={l(['X', 'Y', 'Zoom', 'Roll', 'Z'][j], ['X', 'Y', '확대', '회전', 'Z'][j])}
            value={p[v]}
            min={j === 2 ? 1 : j === 3 ? -30 : j === 4 ? -5 : -10000}
            max={j === 2 ? cam.maxZoom : j === 3 ? 30 : j === 4 ? 5 : 10000}
            step={j < 2 ? 1 : 0.01}
            on={(x) => change({ [v]: x })}
          />
        ))}
        <Pick
          label=""
          list={eases}
          ko="선형|가속|감속|가감속|3차|5차|사인|부드럽게|더 부드럽게|베지어|스프링"
          value={p.ease ?? 'Linear'}
          on={(ease) => change({ ease })}
        />
        {(['x', 'y'] as const).map((v) => (
          <Num
            key={v}
            label={l(...ui55.common.uiAnchor) + v}
            min={0}
            max={1}
            step={0.01}
            value={p.anchor?.[v] ?? 0.5}
            on={(x) => change({ anchor: { ...(p.anchor ?? { x: 0.5, y: 0.5 }), [v]: x } })}
          />
        ))}
        {(['x', 'y'] as const).map((v) => (
          <Num
            key={v}
            label={l(...ui55.cinematic.uiFocus) + v}
            min={0}
            max={1}
            step={0.01}
            value={evaluateCameraAtFrame(cam, p.frame, s.a.fps).focus?.[v] ?? 0.5}
            on={(x) =>
              s.edit((c) => {
                c.focus = c.focus.filter((f) => f.frame !== p.frame)
                c.focus.push({
                  ...(evaluateCameraAtFrame(cam, p.frame, s.a.fps).focus ?? { x: 0.5, y: 0.5 }),
                  frame: p.frame,
                  [v]: x
                })
                c.focus.sort((a, b) => a.frame - b.frame)
              })
            }
          />
        ))}
      </fieldset>
    </footer>
  )
}
