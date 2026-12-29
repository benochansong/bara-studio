import { ui55 } from '../i18n/labels'
import { useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { active, sequenceSettings } from '../../../shared/project'
import { geometry, evaluateTransform, setAnchor } from '../../../shared/geometry'
import { clamp } from '../../../shared/transitions/timing'
import { face, type Title } from '../../../shared/titles/model'
import { layout } from '../../../shared/titles/layout'
import { program } from '../preview/transport'
import { useWorkspaceStore, useProjectStore, useSelectionStore } from '../stores/editor'
import { useFX } from '../transitions/state'
import { useCamera } from '../camera/state'
import { template } from '../../../shared/titles/templates'
import { useLabel } from '../components/engine/state'
import {
  set,
  select,
  show,
  add,
  begin,
  blocked,
  titles,
  change,
  commit,
  rate,
  useTitles,
  update,
  project
} from './state'
import { Editor } from './Editor'
import css from './titles.module.css'
let meter: CanvasRenderingContext2D
export const measure = (c: Title, p = project()) =>
  layout((meter ??= document.createElement('canvas').getContext('2d')!), face(c.text), sequenceSettings(p))
export function TitleOverlay({ scale, x, y }: { scale: number; x: number; y: number }) {
  const p = useProjectStore((s) => s.project),
    app = useWorkspaceStore((s) => s.space),
    full = useWorkspaceStore((s) => s.fullscreenPreview)
  const root = useRef<HTMLElement>(null),
    l = useLabel()
  const frame = program.use((s) => s.frame),
    playing = program.use((s) => s.playing)
  const { preview, open, tool, point, guides, customX, customY, grid, edit, plan } = useTitles()
  const ids = useSelectionStore((s) => s.clipIds),
    fx = useFX((s) => s.open),
    cam = useCamera((s) => s.editing)
  if (!scale || app !== 'edit' || full || playing || fx || cam || plan) return null
  const data = preview ?? p,
    seq = active(data),
    size = sequenceSettings(data),
    { width: w, height: h } = size
  const list = titles(data).filter(
    (c) =>
      c.enabled &&
      frame >= c.startFrame &&
      frame < c.startFrame + c.durationFrames &&
      seq.tracks.some((t) => t.visible && t.enabled !== false && t.id === c.trackId)
  )
  if (!open && !list.length) return null
  const coord = (e: { clientX: number; clientY: number }) => {
    const r = root.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) * w) / r.width, y: ((e.clientY - r.top) * h) / r.height }
  }
  function drag(e: ReactPointerEvent, c: Title, kind: string) {
    e.stopPropagation()
    if (edit || e.button !== 0) return
    const group = c.text.design?.group,
      peers = group ? list.filter((v) => v.text.design?.group === group).map((v) => v.id) : [c.id]
    const chosen =
      e.shiftKey || e.ctrlKey
        ? ids.includes(c.id)
          ? ids.filter((id) => !peers.includes(id))
          : [...new Set([...ids, ...peers])]
        : ids.includes(c.id)
          ? ids
          : peers
    if (!open) show()
    select(chosen)
    if (blocked(c) || !chosen.includes(c.id)) return
    const start = coord(e),
      before = project(),
      m = measure(c),
      b = m.box,
      tr = c.transform
    const pos = { x: b.x + b.w / 2 + tr.x, y: b.y + b.h / 2 + tr.y },
      ang = Math.atan2(start.y - pos.y, start.x - pos.x)
    const ctl = new AbortController(),
      opts = { signal: ctl.signal }
    let result = before
    const end = (cancel = false) => {
      ctl.abort()
      if (result !== before && !cancel && before === project()) commit(result)
      set({ preview: undefined })
    }
    window.addEventListener(
      'pointermove',
      (ev) => {
        if (!root.current || project() !== before) {
          end(true)
          return
        }
        const cur = coord(ev),
          dx = cur.x - start.x,
          dy = cur.y - start.y
        if (Math.hypot(dx, dy) < 1) return
        const snap = (n: number, marks: number[]) =>
          ev.altKey ? n : (marks.find((v) => Math.abs(n - v) * scale < 6) ?? n)
        const mx = snap(pos.x + dx, [w / 2, w * customX, w / 3, (2 * w) / 3]) - pos.x,
          my = snap(pos.y + dy, [h / 2, h * customY, h / 3, (2 * h) / 3]) - pos.y
        const moved = titles(before)
          .filter((v) => chosen.includes(v.id) && !blocked(v))
          .map((v) => {
            const a = v.transform
            let transform = { ...a }
            if (kind === 'move') {
              transform.x += mx
              transform.y += my
            }
            if (kind === 'rotate') {
              const angle = a.rotation + (180 * (Math.atan2(cur.y - pos.y, cur.x - pos.x) - ang)) / Math.PI
              transform.rotation = ev.shiftKey ? Math.round(angle / 15) * 15 : angle
            }
            if (kind === 'anchor') transform = setAnchor(a, { x: a.anchorX + dx, y: a.anchorY + dy }, true)
            if (kind === 'scale') {
              const factor =
                Math.hypot(cur.x - pos.x, cur.y - pos.y) /
                Math.max(1, Math.hypot(start.x - pos.x, start.y - pos.y))
              transform.scaleX = clamp(a.scaleX * factor, 1, 2000)
              transform.scaleY = clamp(a.scaleY * factor, 1, 2000)
            }
            if (kind === 'resize') {
              const f = face(v.text),
                box = f.design.box
              return {
                ...v,
                text: {
                  ...f,
                  design: {
                    ...f.design,
                    edited: true,
                    box: {
                      ...box,
                      mode: 'fixed' as const,
                      w: clamp((b.w + 2 * dx) / w, 0.05, 1),
                      h: clamp((b.h + 2 * dy) / h, 0.04, 1)
                    }
                  }
                }
              }
            }
            return { ...v, transform }
          })
        result = change(before, moved)
        set({ preview: result })
      },
      opts
    )
    window.addEventListener('pointerup', () => end(), opts)
    window.addEventListener('pointercancel', () => end(true), opts)
    window.addEventListener('blur', () => end(true), opts)
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') end(true)
      },
      opts
    )
  }
  const safe = list.find((c) => ids.includes(c.id))?.text.design?.box
  const margin = h > w ? (safe?.portraitMargin ?? 0.085) : (safe?.margin ?? 0.06)
  return (
    <section
      className={css.overlay}
      ref={root}
      style={{
        width: w * scale,
        height: h * scale,
        transform: 'translate(' + x + 'px,' + y + 'px)',
        pointerEvents: tool || point ? 'auto' : 'none',
        cursor: tool ? 'text' : 'crosshair'
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => {
        if (!tool && !point) return
        e.stopPropagation()
        const a = coord(e),
          tx = clamp(a.x / w),
          ty = clamp(a.y / h)
        const c = list.find((c) => c.id === ids[0])
        if (point && c && !blocked(c)) {
          const f = face(c.text)
          update({ ...c, text: { ...f, design: { ...f.design, graphic: { ...f.design.graphic, tx, ty } } } })
          set({ point: false })
          return
        }
        if (tool) {
          const f = template(1, l(...ui55.common.uiText), rate())
          delete f.design.entrance
          delete f.design.emphasis
          delete f.design.exit
          Object.assign(f.design.box, { x: tx, y: ty, mode: 'autoWidth' })
          add(f, frame, undefined, true)
        }
      }}
    >
      {open && guides && (
        <svg className={css.guides} viewBox={'0 0 ' + w + ' ' + h}>
          {[0.035, margin, 0.1].map((k, i) => (
            <rect
              key={i}
              x={w * k}
              y={h * k}
              width={w * (1 - 2 * k)}
              height={h * (1 - 2 * k)}
              fill="none"
              stroke={i === 1 ? '#55d5fa88' : '#ffffff45'}
              strokeDasharray="8 9"
              strokeWidth={1 / scale}
            />
          ))}
          {[0.5, ...(grid ? [1 / 3, 2 / 3] : [])].map((n) => (
            <path
              key={n}
              d={'M ' + w * n + ' 0 v ' + h + ' M 0 ' + h * n + ' h ' + w}
              stroke="#ffffff42"
              strokeWidth={1 / scale}
            />
          ))}
          <path
            d={'M ' + w * customX + ' 0 v ' + h + ' M 0 ' + h * customY + ' h ' + w}
            stroke="#51d3ff70"
            strokeWidth={1 / scale}
          />
        </svg>
      )}
      {list
        .slice()
        .reverse()
        .map((c) => {
          const b = measure(c, data).box,
            selected = ids.includes(c.id),
            editing = edit?.id === c.id
          if (edit && !editing) return null
          const tr = evaluateTransform(c.transform, frame - c.startFrame, c.animation, size),
            g = geometry(tr, size, size),
            m = g.matrix
          const o = g.world({ x: b.x - w / 2, y: b.y - h / 2 })
          const unit = 1 / scale
          return (
            <div
              data-title-box={c.id}
              key={c.id}
              className={css.box}
              style={{
                width: b.w,
                height: b.h,
                outline: selected && open ? unit + 'px solid #5fabff' : undefined,
                pointerEvents: point || tool ? 'none' : 'auto',
                transform:
                  'matrix(' +
                  [m.a * scale, m.b * scale, m.c * scale, m.d * scale, o.x * scale, o.y * scale].join(',') +
                  ')'
              }}
              onPointerDown={(e) => drag(e, c, 'move')}
              onDoubleClick={(e) => {
                e.stopPropagation()
                begin(c)
              }}
            >
              {editing ? (
                <Editor clip={edit} />
              ) : (
                selected &&
                open &&
                !blocked(c) &&
                (['resize', 'scale', 'rotate', 'anchor'] as const).map((name, i) => (
                  <button
                    key={name}
                    data-title-handle={name}
                    title={l(
                      ['Resize box', 'Scale', 'Rotate', 'Anchor'][i],
                      ['상자 크기', '배율', '회전', '기준점'][i]
                    )}
                    className={css.handle}
                    style={{
                      width: 10 * unit,
                      height: 10 * unit,
                      borderRadius: i >= 2 ? '50%' : 0,
                      background: i === 3 ? '#ffc15b' : '#54a6ff',
                      left: [b.w, 0, b.w / 2, w / 2 + tr.anchorX - b.x][i],
                      top: [b.h, b.h, -20 * unit, h / 2 + tr.anchorY - b.y][i],
                      cursor: ['nwse-resize', 'nesw-resize', 'grab', 'crosshair'][i]
                    }}
                    onPointerDown={(e) => drag(e, c, name)}
                  />
                ))
              )}
            </div>
          )
        })}
    </section>
  )
}
