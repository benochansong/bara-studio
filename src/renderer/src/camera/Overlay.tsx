import { useFX } from '../transitions/state'
import { useRef, type PointerEvent as PE } from 'react'
import { program } from '../preview/transport'
import { useProjectStore, useSelectionStore, useWorkspaceStore } from '../stores/editor'
import { current } from '../animation/state'
import {
  cameraFrame,
  calculateCameraTransform,
  inversePoint,
  sourcePoint,
  evaluateCameraAtFrame
} from '../../../shared/camera/optics'
import type { Pose, Focus } from '../../../shared/camera/model'
import { clamp } from '../../../shared/transformTools'
import { sequenceSettings } from '../../../shared/project'
import { origin } from '../../../shared/camera/model'
import { state, session, useCamera, settingsFor, propose, setCamera } from './state'
import { fps } from '../features/time'
import type { Guide } from './state'
import styles from './camera.module.css'
export function CameraOverlay({ scale, x, y }: { scale: number; x: number; y: number }) {
  const s = useCamera(),
    workspace = useWorkspaceStore(),
    p = useProjectStore((z) => z.project),
    id = useSelectionStore((z) => z.clipId),
    n = program.use((z) => z.frame),
    playing = program.use((s) => s.playing)
  const ref = useRef<SVGSVGElement>(null)
  if (
    useFX((z) => z.open) ||
    !scale ||
    !id ||
    playing ||
    workspace.fullscreenPreview ||
    !(s.editing || workspace.space === 'motion') ||
    s.plan
  )
    return null
  const v = current()
  if (!v || v.offline || v.locked || n < v.clip.startFrame || n >= v.clip.startFrame + v.clip.durationFrames)
    return null
  const c = s.draft ?? settingsFor(v.clip)
  const { width: w, height: h } = v.frame,
    unit = 1 / scale,
    at = n - v.clip.startFrame,
    rate = fps(sequenceSettings(p).frameRate)
  const show = (g: Guide) => !s.hidden.includes(g)
  const time = Math.round(cameraFrame(c, at))
  const pos = (e: { clientX: number; clientY: number }) => {
    const r = ref.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) * w) / r.width, y: ((e.clientY - r.top) * h) / r.height }
  }
  const plane = c.layers.filter((l) => l.visible).at(-1)
  const meta = plane && p.mediaAssets.find((m) => m.id === plane.assetId)?.metadata
  const src = meta?.width && meta.height ? { width: meta.width, height: meta.height } : v.src
  const actual =
    s.draft || v.clip.camera ? calculateCameraTransform(v.t, c, at, rate, src, v.frame, plane) : v.t
  const toSource = (e: { clientX: number; clientY: number }) => inversePoint(actual, src, v.frame, pos(e))

  const put = (i: number, k: Partial<Pose>) =>
    propose({ ...c, enabled: true, poses: c.poses.map((q, j) => (i === j ? { ...q, ...k } : q)) })
  const add = (p: Focus) =>
    propose({
      ...c,
      enabled: true,
      focus: [...c.focus.filter((q) => q.frame !== p.frame), p].sort((a, b) => a.frame - b.frame)
    })
  function drag(e: PE, i: number, op: 'move' | 'rotate' | 'zoom' | 'focus' | 'target') {
    e.preventDefault()
    e.stopPropagation()
    if (e.button !== 0) return
    if (s.focusMode) {
      add({ frame: time, ...toSource(e) })
      setCamera({ focusMode: false })
      return
    }
    const k = c.poses[i] ?? c.poses[0],
      start = pos(e),
      root = ref.current!,
      token = new AbortController(),
      opts = { signal: token.signal, capture: true }
    const before = state()
    if (op !== 'focus') setCamera({ pose: i })
    root.setPointerCapture(e.pointerId)
    const end = (cancel = false) => {
      token.abort()
      session()
      if (root.hasPointerCapture(e.pointerId)) root.releasePointerCapture(e.pointerId)
      if (cancel) setCamera({ preview: before.preview, draft: before.draft, pose: before.pose })
    }
    session(() => end(true))
    window.addEventListener(
      'pointermove',
      (ev) => {
        if (ev.pointerId !== e.pointerId) return
        const pt = pos(ev),
          factor = ev.altKey ? 0.1 : 1
        let dx = (pt.x - start.x) * factor,
          dy = (pt.y - start.y) * factor
        if (ev.shiftKey) {
          if (Math.abs(dx) > Math.abs(dy)) dy = 0
          else dx = 0
        }
        if (op === 'move') put(i, { x: k.x + dx, y: k.y + dy })
        if (op === 'target') propose({ ...c, targetX: c.targetX + dx, targetY: c.targetY + dy })
        if (op === 'zoom')
          put(i, { zoom: clamp(k.zoom * Math.exp((-2 * dx) / w - (2 * dy) / h), c.minZoom, c.maxZoom) })
        if (op === 'rotate')
          put(i, { rotation: clamp(k.rotation + (dx * 120) / w, -c.maxRotation, c.maxRotation) })
        if (op === 'focus') add({ frame: c.focus[i].frame, ...toSource(ev) })
      },
      opts
    )
    window.addEventListener('pointerup', () => end(), opts)
    window.addEventListener('pointercancel', () => end(true), opts)
    window.addEventListener('blur', () => end(true), opts)
  }
  function rect(k: Pose, i: number, color: string) {
    const centerX = w / 2 + k.x,
      centerY = h / 2 + k.y,
      ww = w / k.zoom,
      hh = h / k.zoom
    const length = Math.max(5, 9 * unit)
    return (
      <g
        key={i}
        transform={'translate(' + centerX + ' ' + centerY + ') rotate(' + k.rotation + ')'}
        stroke={color}
        fill="none"
        strokeWidth={1.8 * unit}
      >
        <rect
          data-camera-rect={i}
          pointerEvents="stroke"
          style={{ cursor: 'move' }}
          x={-ww / 2}
          y={-hh / 2}
          width={ww}
          height={hh}
          onPointerDown={(e) => drag(e, i, 'move')}
          onDoubleClick={() => put(i, origin(k.frame))}
        />
        <circle
          data-camera-pan={i}
          cx={0}
          cy={0}
          r={7 * unit}
          fill={color}
          onPointerDown={(e) => drag(e, i, 'move')}
          onDoubleClick={() => put(i, { x: 0, y: 0 })}
        />
        {show('zoom') && (
          <rect
            data-camera-zoom={i}
            fill="#141517"
            x={ww / 2 - length * 1.4}
            y={hh / 2 - length * 1.4}
            width={length * 1.35}
            height={length * 1.35}
            onPointerDown={(e) => drag(e, i, 'zoom')}
            onDoubleClick={() => put(i, { zoom: 1 })}
          />
        )}
        {show('rotation') && (
          <circle
            data-camera-roll={i}
            cx={0}
            cy={-hh / 2 + length * 1.3}
            r={length * 0.62}
            fill="#141517"
            onPointerDown={(e) => drag(e, i, 'rotate')}
            onDoubleClick={() => put(i, { rotation: 0 })}
          />
        )}
      </g>
    )
  }
  const live = evaluateCameraAtFrame(c, at, rate),
    first = c.poses[0],
    last = c.poses.at(-1)!
  const active = Math.min(s.pose, c.poses.length - 1)
  return (
    <svg
      className={styles.overlay}
      ref={ref}
      style={{ width: w * scale, height: h * scale, transform: 'translate(' + x + 'px,' + y + 'px)' }}
      viewBox={'0 0 ' + w + ' ' + h}
      onDoubleClick={(e) => {
        e.stopPropagation()
        if (e.target === e.currentTarget) put(active, origin(c.poses[active].frame))
      }}
      onWheel={(e) => {
        e.stopPropagation()
        put(active, {
          zoom: clamp(c.poses[active].zoom * (e.deltaY < 0 ? 1.04 : 1 / 1.04), c.minZoom, c.maxZoom)
        })
      }}
      onPointerDown={(e) => {
        if (s.focusMode) {
          e.stopPropagation()
          add({ frame: time, ...toSource(e) })
          setCamera({ focusMode: false })
        } else drag(e, active, 'move')
      }}
    >
      {show('safe') && (
        <rect
          pointerEvents="none"
          x={w * 0.05}
          y={h * 0.05}
          width={w * 0.9}
          height={h * 0.9}
          stroke="#ffffff80"
          strokeWidth={unit}
          strokeDasharray={6 * unit}
          fill="none"
        />
      )}
      {show('path') && (
        <polyline
          pointerEvents="none"
          points={Array.from({ length: 64 }, (_, i) => {
            const k = evaluateCameraAtFrame(c, ((v.clip.durationFrames - 1) * i) / 63, rate)
            return w / 2 + k.x + ',' + (h / 2 + k.y)
          }).join(' ')}
          stroke="#7cbaff"
          strokeWidth={2 * unit}
          fill="none"
        />
      )}
      {show('start') && rect(first, 0, '#4285ff')}
      {show('end') && last !== first && rect(last, c.poses.length - 1, '#ff9b44')}
      {show('position') && (
        <circle
          pointerEvents="none"
          cx={w / 2 + live.x}
          cy={h / 2 + live.y}
          r={10 * unit}
          stroke="#fff"
          strokeWidth={unit}
          fill="none"
        />
      )}
      {show('target') && (
        <path
          data-camera-target=""
          d={'M-12 0H12M0 -12V12'}
          stroke="#ffcf6e"
          strokeWidth="2"
          transform={
            'translate(' +
            (w / 2 + c.targetX / c.targetZ) +
            ' ' +
            (h / 2 + c.targetY / c.targetZ) +
            ') scale(' +
            unit +
            ')'
          }
          onPointerDown={(e) => drag(e, 0, 'target')}
          onDoubleClick={() => propose({ ...c, targetX: 0, targetY: 0 })}
        />
      )}
      {show('focus') &&
        c.focus.map((p, i) => {
          const q = sourcePoint(actual, src, v.frame, p)
          return (
            <g key={p.frame} transform={'translate(' + q.x + ' ' + q.y + ') scale(' + unit + ')'}>
              <circle
                data-focus={i}
                r="10"
                fill="#0d1426"
                stroke="#7cffdb"
                strokeWidth="2"
                onPointerDown={(e) => drag(e, i, 'focus')}
              />
              <text textAnchor="middle" y="4" fill="#7cffdb" fontSize="11" pointerEvents="none">
                {i + 1}
              </text>
            </g>
          )
        })}
      {show('depth') &&
        c.layers.map((layer, i) => (
          <text
            key={layer.id}
            x={16 * unit}
            y={(26 + i * 16) * unit}
            fill="#c7e1ff"
            fontSize={11 * unit}
            pointerEvents="none"
          >
            {layer.name} · Z {layer.depth}
          </text>
        ))}
    </svg>
  )
}
