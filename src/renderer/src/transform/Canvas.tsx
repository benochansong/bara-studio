import { ui55 } from '../i18n/labels'
import { calculateCameraTransform } from '../../../shared/camera/optics'
import { useCamera } from '../camera/state'
import { MotionPath } from '../animation/Path'
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointer } from 'react'
import { Crop, Crosshair, Hand, MousePointer2, Magnet, Scan } from 'lucide-react'
import { geometry, hit, type XY } from '../../../shared/geometry'
import { group, axes, delta, shape, groupChange, type Values } from '../../../shared/transformTools'
import {
  snap,
  anchorDrag,
  cropDrag,
  resize,
  resizeGroup,
  angle,
  turn,
  handles,
  vector,
  point,
  type Handle
} from '../../../shared/handles'
import { sequenceSettings } from '../../../shared/project'
import { useProjectStore, useSelectionStore, useWorkspaceStore } from '../stores/editor'
import { select } from '../timeline/actions'
import { engines, useGuides } from '../preview/view'
import { program } from '../preview/transport'
import { useLabel } from '../components/engine/state'
import { useTools, visuals, beginDrag, cancelDrag, editable, type Visual } from './state'
import './transform.css'

export function TransformBar() {
  const l = useLabel(),
    { mode, snap, show } = useTools()
  const editing = useCamera((s) => s.editing)
  if (editing) return null
  const modes = [
    ['select', MousePointer2, l(...ui55.transform.uiSelectLayersAltCycles)],
    ['crop', Crop, l(...ui55.transform.uiCropMode)],
    ['anchor', Crosshair, l(...ui55.transform.uiAnchorPointTool)],
    ['pan', Hand, l(...ui55.transform.uiPanMonitor)]
  ] as const
  return (
    <div className="transformBar">
      {modes.map(([k, Icon, label]) => (
        <button
          data-tip={label}
          aria-label={label}
          key={k}
          aria-pressed={k === mode}
          onClick={() => useTools.setState({ mode: k, show: true })}
        >
          <Icon size={14} />
        </button>
      ))}
      <button
        aria-pressed={snap}
        aria-label={l(...ui55.transform.uiCanvasSnapping)}
        data-tip={l(...ui55.transform.uiSmartGuidesHoldCtrlToBypass)}
        onClick={() => useTools.setState({ snap: !snap })}
      >
        <Magnet size={14} />
      </button>
      <button
        aria-pressed={show}
        aria-label={l(...ui55.transform.uiBoundingBox)}
        data-tip={l(...ui55.transform.uiShowHandles)}
        onClick={() => useTools.setState({ show: !show })}
      >
        <Scan size={14} />
      </button>
    </div>
  )
}
function alpha(a: Visual, p: XY) {
  if (!a.image) return true
  const img = engines.get('program')?.pictureFor(a.id)
  if (!(img instanceof HTMLImageElement)) return true
  const g = shape(a),
    q = g.local(p)
  try {
    const sample = document.createElement('canvas')
    sample.width = sample.height = 1
    const ctx = sample.getContext('2d')!
    ctx.drawImage(
      img,
      Math.floor(img.naturalWidth * (q.x / g.w + 0.5)),
      Math.floor(img.naturalHeight * (q.y / g.h + 0.5)),
      1,
      1,
      0,
      0,
      1,
      1
    )
    return ctx.getImageData(0, 0, 1, 1).data[3] > 0
  } catch {
    return true
  }
}
function Ghost({ a, scale, x, y }: { a: Visual; scale: number; x: number; y: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!,
      g = shape(a)
    const k = Math.min(1, 1280 / a.frame.width, 900 / a.frame.height)
    canvas.width = Math.round(a.frame.width * k)
    canvas.height = Math.round(a.frame.height * k)
    const pic = engines.get('program')?.pictureFor(a.id)
    if (!pic) return
    const m = g.matrix
    ctx.setTransform(k * m.a, k * m.b, k * m.c, k * m.d, k * m.x, k * m.y)
    ctx.beginPath()
    ctx.rect(-g.w / 2, -g.h / 2, g.w, g.h)
    ctx.rect(g.left, g.top, g.right - g.left, g.bottom - g.top)
    ctx.clip('evenodd')
    ctx.drawImage(pic, -g.w / 2, -g.h / 2, g.w, g.h)
  }, [a])
  return (
    <canvas
      ref={ref}
      className="cropGhost"
      style={{
        width: a.frame.width * scale,
        height: a.frame.height * scale,
        transform: 'translate(' + x + 'px,' + y + 'px)'
      }}
    />
  )
}
type Action = Handle | 'move' | 'rotate' | 'anchor'
type Props = { scale: number; x: number; y: number }
const short = (n: number) => +n.toFixed(1)
export function CanvasTools(props: Props) {
  const space = useWorkspaceStore((s) => s.space),
    full = useWorkspaceStore((s) => s.fullscreenPreview)
  const playing = program.use((s) => s.playing)
  const { mode, show } = useTools()
  const camera = useCamera((s) => s.editing)
  if (space !== 'edit' || camera || full || playing || mode === 'pan' || !show || !props.scale) return null
  return <Handles {...props} />
}
function Handles({ scale, x, y }: Props) {
  const l = useLabel(),
    { project, offline } = useProjectStore(),
    frame = sequenceSettings(project),
    ids = useSelectionStore((s) => s.clipIds),
    n = program.use((s) => s.frame)
  const tools = useTools(),
    safe = useGuides()
  const active = useMemo(
    () =>
      visuals(project, n, offline).map((a) => {
        const c = a.clip.camera
        if (!c?.enabled) return a
        const plane = c.layers.filter((l) => l.visible).at(-1)
        const meta = plane && project.mediaAssets.find((m) => m.id === plane.assetId)?.metadata
        const src = meta?.width && meta.height ? { width: meta.width, height: meta.height } : a.src
        return {
          ...a,
          src,
          t: calculateCameraTransform(
            a.t,
            c,
            n - a.clip.startFrame,
            frame.frameRate.num / frame.frameRate.den,
            src,
            frame,
            plane
          )
        }
      }),
    [project, n, offline, frame]
  )
  const all = useMemo(() => visuals(project, ids, offline), [project, ids, offline, n])
  const selection = all.some((a) => a.clip.camera?.enabled)
    ? []
    : all
        .filter((a) => active.some((b) => b.id === a.id))
        .map((a) => ({ ...a, t: tools.draft?.get(a.id) ?? a.t }))
  const [guides, lines] = useState<Partial<XY>>({}),
    [tooltip, info] = useState<{ p: XY; text: string }>()
  const svg = useRef<SVGSVGElement>(null)
  useEffect(
    () => () => {
      cancelDrag()
    },
    []
  )
  const one = selection.length === 1 ? selection[0] : undefined
  const g = one ? shape(one) : null
  const box = selection.length ? group(selection) : null
  const corners =
    g?.corners ??
    (box
      ? [
          { x: box.left, y: box.top },
          { x: box.right, y: box.top },
          { x: box.right, y: box.bottom },
          { x: box.left, y: box.bottom }
        ]
      : [])
  const anchor = g ? { x: g.x, y: g.y } : box?.center
  const locations = corners.length
    ? handles.map((h) => (g ? g.world(point(g, vector(h))) : point(box!, vector(h))))
    : []
  const top = locations[1],
    center = box?.center
  const angleRad = g?.angle ?? 0,
    sign = Math.sign(g?.sy ?? 1)
  const outward = top && {
    x: top.x + (sign * Math.sin(angleRad) * 26) / scale,
    y: top.y - (sign * Math.cos(angleRad) * 26) / scale
  }
  const rotation =
    outward && (outward.y < 0 || outward.y > frame.height || outward.x < 0 || outward.x > frame.width)
      ? { x: top.x * 2 - outward.x, y: top.y * 2 - outward.y }
      : outward
  function down(e: ReactPointer<SVGSVGElement>) {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const el = e.currentTarget
    el.closest<HTMLElement>('#program-monitor')?.focus({ preventScroll: true })
    const r = el.getBoundingClientRect()
    const units = frame.width / r.width
    const pos = (e: { clientX: number; clientY: number }) => ({
      x: (e.clientX - r.left) * units,
      y: ((e.clientY - r.top) * frame.height) / r.height
    })
    const start = pos(e)
    let act = (e.target as Element).getAttribute('data-handle') as Action | null
    let list = selection
    if (!act) {
      const hits = active.filter(
        (a) => !a.locked && !a.offline && a.t.opacity > 0 && hit(shape(a), start) && alpha(a, start)
      )
      const current = useSelectionStore.getState().clipId
      const target = hits[e.altKey ? (hits.findIndex((a) => a.id === current) + 1) % hits.length : 0]
      if (!target) {
        if (!e.ctrlKey) select([])
        return
      }
      if (e.ctrlKey) {
        select(ids.includes(target.id) ? ids.filter((k) => k !== target.id) : [...ids, target.id])
        return
      }
      if (!ids.includes(target.id) || e.altKey) {
        select([target.id])
        list = [target]
      }
      if (target.clip.camera?.enabled) return
      act = tools.mode === 'anchor' && list.length === 1 ? 'anchor' : 'move'
    }
    if (!list.length || !editable(list)) return
    if (list === selection && !editable(all)) return
    const item = list[0],
      single = list.length === 1
    if (!list.every((a) => a.t.scaleX && a.t.scaleY)) return
    const b = group(list),
      pivot = single ? shape(item) : b.center
    const refs = active.filter((a) => !list.some((q) => a.id === q.id) && !a.offline && a.t.opacity).map(axes)
    const custom = {
      x: tools.customX === '' ? undefined : +tools.customX,
      y: tools.customY === '' ? undefined : +tools.customY
    }
    let last = angle(start, pivot),
      degrees = 0
    const crop = tools.mode === 'crop' && single
    const label =
      act === 'move'
        ? 'directMove'
        : act === 'anchor'
          ? 'directAnchor'
          : act === 'rotate'
            ? 'directRotate'
            : crop
              ? 'directCrop'
              : 'directResize'
    beginDrag(
      el,
      e.pointerId,
      (ev) => {
        const p = pos(ev),
          d = delta(p, start)
        let values: Values
        if (act === 'move') {
          const result =
            tools.snap && !ev.ctrlKey
              ? snap(
                  b,
                  d,
                  frame,
                  refs,
                  units * tools.radius,
                  [...(safe.actionSafe ? [safe.action] : []), ...(safe.titleSafe ? [safe.title] : [])],
                  custom
                )
              : { d, guides: {} }
          lines(result.guides)
          values = groupChange(list, result.d)
        } else if (act === 'rotate') {
          const next = angle(p, pivot)
          degrees += turn(last, next)
          last = next
          const base = single ? item.t.rotation : 0
          const rotation = ev.shiftKey ? Math.round((degrees + base) / 15) * 15 - base : degrees
          values = groupChange(list, { x: 0, y: 0 }, 1, rotation, pivot)
        } else if (act === 'anchor') {
          values = new Map([
            [item.id, anchorDrag(item, d, tools.snap && !ev.ctrlKey ? units * tools.radius : 0, tools.keep)]
          ])
        } else {
          const handle = act as Handle
          values = single
            ? new Map([
                [item.id, crop ? cropDrag(item, handle, d) : resize(item, handle, d, ev.shiftKey, ev.altKey)]
              ])
            : resizeGroup(list, handle, d, ev.altKey)
        }
        const t = values.get(item.id)!,
          v = geometry(t, item.src, frame)
        const text =
          act === 'rotate'
            ? short(t.rotation) + '°'
            : act === 'anchor' || act === 'move'
              ? short(v.x) + ' , ' + short(v.y)
              : short(v.width) +
                ' × ' +
                short(v.height) +
                '  ·  ' +
                short(Math.abs(t.scaleX)) +
                '% / ' +
                short(Math.abs(t.scaleY)) +
                '%'
        info({ p, text })
        return values
      },
      () => {
        lines({})
        info(undefined)
      },
      label
    )
  }
  const unit = 1 / scale
  const crop = tools.mode === 'crop' && one
  const color = crop ? '#39D5F6' : '#4285FF'
  const style = {
    width: frame.width * scale,
    height: frame.height * scale,
    transform: 'translate(' + x + 'px,' + y + 'px)'
  }
  const points = (a: XY[]) => a.map((p) => p.x + ',' + p.y).join(' ')
  return (
    <>
      {crop && <Ghost a={crop} scale={scale} x={x} y={y} />}
      <svg
        className="visualOverlay"
        ref={svg}
        data-testid="transform-overlay"
        style={style}
        viewBox={'0 0 ' + frame.width + ' ' + frame.height}
        preserveAspectRatio="none"
        onPointerDown={down}
        aria-label={l(...ui55.transform.uiBoundingBox)}
      >
        <rect
          fill="transparent"
          x={-frame.width * 5}
          y={-frame.height * 5}
          width={frame.width * 11}
          height={frame.height * 11}
        />
        {selection.length > 1 &&
          selection.map((a) => (
            <polygon
              key={a.id}
              points={points(shape(a).corners)}
              fill="none"
              stroke="#92b8ff"
              strokeWidth={unit}
              strokeDasharray={4 * unit}
            />
          ))}
        {box && anchor && center && (
          <>
            <polygon
              points={points(corners)}
              stroke={color}
              fill="none"
              strokeWidth={1.5 * unit}
              data-handle="move"
              style={{ cursor: 'move' }}
            />
            {!crop && (
              <>
                <line
                  x1={top.x}
                  y1={top.y}
                  x2={rotation.x}
                  y2={rotation.y}
                  stroke={color}
                  strokeWidth={1.5 * unit}
                />
                <circle
                  data-handle="rotate"
                  cx={rotation.x}
                  cy={rotation.y}
                  r={5 * unit}
                  fill="white"
                  stroke={color}
                  strokeWidth={2 * unit}
                  style={{ cursor: 'grab' }}
                />
              </>
            )}
            {locations.map((p, i) => (
              <rect
                key={i}
                data-handle={handles[i]}
                x={p.x - 4.5 * unit}
                y={p.y - 4.5 * unit}
                width={9 * unit}
                height={9 * unit}
                fill="white"
                stroke={color}
                strokeWidth={1.5 * unit}
                style={{ cursor: ['nwse-resize', 'ns-resize', 'nesw-resize', 'ew-resize'][i % 4] }}
              />
            ))}
            <circle cx={center.x} cy={center.y} r={2 * unit} fill="white" pointerEvents="none" />
            {one && !crop && (
              <g
                transform={'translate(' + anchor.x + ',' + anchor.y + ') scale(' + unit + ')'}
                style={{ cursor: 'crosshair' }}
              >
                <circle
                  r="7"
                  fill="#162e53"
                  stroke={tools.mode === 'anchor' ? '#39d5f6' : 'white'}
                  strokeWidth="1.4"
                />
                <path d="M-11 0 H11 M0 -11 V11" stroke="#39d5f6" strokeWidth="1.6" />
                <circle r="11" fill="transparent" data-handle="anchor" />
              </g>
            )}
          </>
        )}
        {one && tools.mode === 'select' && <MotionPath v={one} unit={unit} n={n - one.clip.startFrame} />}
        <g stroke="#39D5F6" strokeWidth={unit * 1.4} pointerEvents="none" data-testid="smart-lines">
          {guides.x !== undefined && <line x1={guides.x} x2={guides.x} y1={0} y2={frame.height} />}
          {guides.y !== undefined && <line x1={0} x2={frame.width} y1={guides.y} y2={guides.y} />}
        </g>
        {tooltip && (
          <g
            transform={
              'translate(' +
              Math.max(0, Math.min(frame.width - 218 * unit, tooltip.p.x + 14 * unit)) +
              ',' +
              Math.max(28 * unit, Math.min(frame.height - 8 * unit, tooltip.p.y - 14 * unit)) +
              ') scale(' +
              unit +
              ')'
            }
            pointerEvents="none"
          >
            <rect y="-21" width="210" height="28" fill="#0c1120ee" rx="4" />
            <text x="10" y="-3" fill="#fff" fontSize="11">
              {tooltip.text}
            </text>
          </g>
        )}
      </svg>
    </>
  )
}
