import { ui55 } from '../i18n/labels'
import { useLayoutEffect, useMemo, useState, useRef, type PointerEvent as PE } from 'react'
import { evaluateTransform } from '../../../shared/animation/evaluate'
import {
  Eye,
  EyeOff,
  Magnet,
  Route,
  PanelBottom,
  Maximize,
  ChevronsLeft,
  ChevronsRight,
  X
} from 'lucide-react'
import {
  empty,
  fields,
  get,
  modes,
  position,
  type Field,
  type Mark,
  type Mode
} from '../../../shared/animation/model'
import { timings } from '../../../shared/animation/curves'
import { paste, retime, selectedMarks, snapFrame, spatialize } from '../../../shared/animation/commands'
import { useProjectStore, useSelectionStore, useTimelineStore as timeline } from '../stores/editor'
import { program } from '../preview/transport'
import { fps, ticks, timecode, clamp } from '../features/time'
import { useLabel } from '../components/engine/state'
import { useT } from '../i18n'
import { current, set, useMotion, gesture, jump, convert, operate, change } from './state'
import { Control, captions } from './Controls'
import {
  curveFor,
  display,
  color,
  number,
  modeNames,
  selectKeys,
  handle,
  temporalHandles,
  unit
} from './chart'
import type { Visual } from '../transform/state'
import { pixelsPerFrame } from '../timeline/viewport'
type Props = {
  px: number
  scroll: number
  header: number
  end: number
  width: number
  el: HTMLDivElement | null
}
const row = 29
const fallback = empty()
export function MotionPanel(props: Props) {
  const project = useProjectStore((s) => s.project),
    ids = useSelectionStore((s) => s.clipIds)
  const v = useMemo(() => current(), [project, ids])
  const l = useLabel()
  if (!v)
    return (
      <button className="motionClose" onClick={() => set({ view: 'closed' })}>
        {l(...ui55.animation.uiSelectAVisualClipBackTo)}
      </button>
    )
  return <Editor {...props} v={v} key={v.id} />
}
function Editor({ v, px, scroll, header, end, width, el }: Props & { v: Visual }) {
  const l = useLabel(),
    t = useT(),
    s = useMotion(),
    graph = s.view === 'graph'
  const { clip } = v,
    a = clip.animation ?? fallback,
    data = s.draft ?? a
  const rate = program.use((s) => s.rate),
    frame = program.use((s) => s.frame),
    n = frame - clip.startFrame
  const zoom = timeline((s) => s.zoom),
    offset = scroll - clip.startFrame * px
  const surface = useRef<HTMLDivElement>(null),
    panel = useRef<HTMLDivElement>(null)
  const [height, measure] = useState(140),
    [ratio, stretch] = useState(2),
    [box, marquee] = useState<number[]>(),
    [hint, tip] = useState('')
  useLayoutEffect(() => {
    const el = surface.current!
    const ob = new ResizeObserver(() => measure(Math.max(75, el.clientHeight - 21)))
    ob.observe(el)
    return () => ob.disconnect()
  }, [])
  const rows = useMemo(
    () => (s.all || !data.channels.length ? fields.slice() : fields.filter((f) => get(data, f))),
    [s.all, data]
  )
  const curves = useMemo(
    () =>
      rows.map((f, i) => {
        const c = get(data, f) ?? { field: f, id: f, enabled: false, keys: [] }
        const q = curveFor(
          { v, a: data, left: offset, width, px, height, speed: s.speed, rate: fps(rate) },
          c
        )
        return { ...q, i, visible: !graph || (!s.hidden.includes(f) && (!s.only || f === s.field)) }
      }),
    [v, data, px, height, width, offset, rate, rows, s.hidden, s.field, s.only, s.speed, graph]
  )
  const focus = curves.find((q) => q.visible && q.f === s.field) ?? curves.find((q) => q.visible)
  const ids = useMemo(() => new Set(s.ids), [s.ids])
  const picked = useMemo(() => selectedMarks(data, s.ids), [data, s.ids])
  const selected = picked.find((r) => r.f === s.field) ?? picked[0]
  const chartHeight = graph ? height : Math.max(height, rows.length * row)
  const x = (f: number) => f * px - offset
  const visible = curves.filter((q) => q.visible)
  function fit(only = false) {
    const times = only && picked.length ? picked.map((r) => r.k.frame) : [0, clip.durationFrames - 1]
    const low = Math.min(...times),
      high = Math.max(...times)
    const z = clamp(Math.round((84 * end) / Math.max(4, high - low + 1)), 10, 2000000)
    timeline.setState({ zoom: z })
    requestAnimationFrame(() => {
      if (el) el.scrollLeft = (clip.startFrame + low) * pixelsPerFrame(width, end, z) - width * 0.07
    })
  }
  const title = (f: Field) => l(captions[f][0], captions[f][1])
  function keyDown(e: PE, f: Field, k: Mark, q: (typeof curves)[number]) {
    if (e.button !== 0) return
    panel.current?.focus({ preventScroll: true })
    const select =
      e.ctrlKey || e.shiftKey || !ids.has(k.id) ? selectKeys(a, s.ids, k, e.ctrlKey, e.shiftKey) : s.ids
    set({ ids: select, field: f })
    if (!select.includes(k.id)) {
      e.preventDefault()
      e.stopPropagation()
      return
    }
    const rows = selectedMarks(a, select)
    const targets = [
      n,
      0,
      clip.durationFrames - 1,
      ...a.channels.flatMap((c) => c.keys.filter((m) => !select.includes(m.id)).map((m) => m.frame))
    ]
    const min = Math.min(...rows.map((r) => r.k.frame))
    let moved = false,
      added: string[] = []
    const rect = surface.current!.getBoundingClientRect()
    gesture(
      e,
      v,
      (ev) => {
        if (el && (ev.clientX > rect.right - 18 || ev.clientX < rect.left + header + 18))
          el.scrollLeft += ev.clientX > rect.right - 18 ? 12 : -12
        const dx = ev.clientX - e.clientX + (el?.scrollLeft ?? scroll) - scroll,
          dy = ev.clientY - e.clientY
        moved = moved || Math.hypot(dx, dy) > 2
        if (!moved) return
        const at = k.frame + dx / px
        const d = (s.snap && !ev.ctrlKey ? snapFrame(at, targets, 6 / px) : Math.round(at)) - k.frame
        const out = e.altKey
          ? paste(a, rows, min + d, clip.durationFrames)
          : { a: retime(a, select, clip.durationFrames, 'move', d), ids: select }
        added = out.ids
        const changed = selectedMarks(out.a, added)
        for (const r of changed) if (graph && !s.speed && r.f === f) r.k.value = q.delta(r.k, dy)
        const main = changed.find((r) => r.f === f) ?? changed[0]
        tip(timecode(main.k.frame + clip.startFrame, rate) + ' · ' + main.k.frame + ' f')
        return out.a
      },
      (ev, out) => {
        tip('')
        if (!ev) return
        if (!moved) {
          if (!e.ctrlKey && !e.shiftKey) {
            set({ ids: [k.id] })
            program.seek(clip.startFrame + k.frame)
          }
        } else if (out && change(v, () => out)) set({ ids: added })
      }
    )
  }
  function background(e: PE<SVGSVGElement>) {
    panel.current?.focus({ preventScroll: true })
    const rect = e.currentTarget.getBoundingClientRect(),
      x0 = e.clientX - rect.left,
      y0 = e.clientY - rect.top
    if (e.button === 1 || e.altKey) {
      e.preventDefault()
      const target = e.currentTarget
      target.setPointerCapture(e.pointerId)
      target.onpointermove = (ev) => {
        if (el) el.scrollLeft = scroll + e.clientX - ev.clientX
      }
      target.onlostpointercapture = () => {
        target.onpointermove = null
      }
      return
    }
    let selection: string[] | undefined
    gesture(
      e,
      v,
      (ev) => {
        const x1 = ev.clientX - rect.left,
          y1 = ev.clientY - rect.top
        const left = Math.min(x0, x1),
          right = Math.max(x0, x1),
          top = Math.min(y0, y1),
          bottom = Math.max(y0, y1)
        if (Math.hypot(right - left, bottom - top) < 3) return
        marquee([left, top, right - left, bottom - top])
        selection = visible.flatMap((q) =>
          q.points
            .filter((p) => {
              const y = graph ? p.y : (q.i + 0.5) * row
              return p.x >= left && p.x <= right && y >= top && y <= bottom
            })
            .map((p) => p.k.id)
        )
        return undefined
      },
      (ev) => {
        marquee(undefined)
        if (!ev) return
        if (!selection) program.seek(Math.round((x0 + scroll) / px))
        set({ ids: e.ctrlKey ? [...new Set([...s.ids, ...(selection ?? [])])] : (selection ?? []) })
      }
    )
  }
  function point(q: (typeof curves)[number], p: (typeof q.points)[number]) {
    const { k } = p,
      chosen = ids.has(k.id),
      y = graph ? p.y : (q.i + 0.5) * row
    const type = k.mode === 'hold' ? 'hold' : k.mode === 'linear' ? 'linear' : 'curve'
    const label = title(q.f) + ' · ' + k.frame + 'f · ' + l(modeNames[k.mode][0], modeNames[k.mode][1])
    return (
      <g
        key={k.id}
        transform={'translate(' + p.x + ' ' + y + ')'}
        data-mark={q.f + '-' + k.frame}
        className="motionMark"
        aria-label={label}
        onPointerDown={(e) => keyDown(e, q.f, k, q)}
      >
        <title>{label}</title>
        <circle r="8" fill="transparent" />
        <path
          d={
            type === 'hold'
              ? 'M-5 -5H5V5H-5Z'
              : type === 'linear'
                ? 'M0 -6L6 0 0 6 -6 0Z'
                : 'M-6 -5Q0 -2 6 -5Q2 0 6 5Q0 2 -6 5Q-2 0 -6 -5Z'
          }
          fill={n === k.frame ? '#f5ad42' : chosen ? '#4285ff' : '#c5cbd5'}
          stroke={chosen ? 'white' : '#080b0e'}
          strokeWidth={chosen ? 1.6 : 1}
        />
      </g>
    )
  }
  const dy = (e: PE, ev: PointerEvent) => ev.clientY - e.clientY
  const tabs = [
    l(...ui55.animation.uiKeyframeTimeline),
    l(...ui55.animation.uiValueGraph),
    l(...ui55.animation.uiSpeedGraph)
  ]
  const selectedTime = selected?.k.frame ?? n
  return (
    <div
      className="motionPanel"
      onChange={(e) => {
        if (e.target instanceof HTMLSelectElement) panel.current?.focus({ preventScroll: true })
      }}
      data-split={s.split}
      ref={panel}
      tabIndex={-1}
    >
      <div className="motionMenu">
        {tabs.map((title, i) => (
          <button
            key={i}
            aria-pressed={i === 0 ? !graph : graph && s.speed === (i === 2)}
            onClick={() => set({ view: i ? 'graph' : 'lanes', speed: i === 2 })}
          >
            {title}
          </button>
        ))}
        <button title={l(...ui55.animation.uiFitGraph)} onClick={() => fit()}>
          <Maximize size={13} />
        </button>
        <button disabled={!picked.length} onClick={() => fit(true)}>
          {l(...ui55.animation.uiFitSelection)}
        </button>
        <button
          aria-pressed={graph ? s.only : s.all}
          onClick={() => (graph ? set({ only: !s.only, field: focus?.f ?? s.field }) : set({ all: !s.all }))}
        >
          {graph ? l(...ui55.animation.uiSolo) : l(...ui55.animation.uiAllChannels)}
        </button>
        <select
          aria-label={l(...ui55.common.uiInterpolation)}
          value=""
          onChange={(e) => {
            const id = e.target.value
            if (id in timings && !modes.includes(id as Mode))
              change(
                v,
                (a) => {
                  const out = structuredClone(a)
                  for (const { k, f } of selectedMarks(out, s.ids))
                    if (!f.startsWith('flip')) {
                      k.mode = 'cubic-bezier'
                      k.easing = timings[id as keyof typeof timings]
                    }
                  return out
                },
                'motionCurve'
              )
            else convert(id as Mode)
          }}
        >
          <option value="" disabled>
            {l(...ui55.common.uiInterpolation)}
          </option>
          {modes.map((m) => (
            <option key={m} value={m}>
              {l(modeNames[m][0], modeNames[m][1])}
            </option>
          ))}
          <option value="gentleStart">{l(...ui55.animation.uiGentleStart)}</option>
          <option value="gentleStop">{l(...ui55.animation.uiGentleStop)}</option>
          <option value="fastStart">{l(...ui55.animation.uiFastStart)}</option>
          <option value="fastEnd">{l(...ui55.animation.uiFastEnd)}</option>
        </select>
        <button aria-pressed={s.symmetric} onClick={() => set({ symmetric: !s.symmetric })}>
          {l(...ui55.animation.uiSymmetric)}
        </button>
        <button aria-pressed={s.snap} title={l(...ui55.common.uiSnap)} onClick={() => set({ snap: !s.snap })}>
          <Magnet size={14} />
        </button>
        <button
          title={l(...ui55.animation.uiMotionPath)}
          aria-pressed={s.path}
          onClick={() => set({ path: !s.path })}
        >
          <Route size={15} />
        </button>
        <select
          aria-label={l(...ui55.animation.uiSpatialInterpolation)}
          value=""
          onChange={(e) => {
            const method = e.target.value as Parameters<typeof spatialize>[1]
            if (change(v, (b) => spatialize(b, method, clip.transform, s.ids), 'motionPath'))
              set({ path: true })
          }}
        >
          <option disabled value="">
            {a.spatial ? l(...ui55.animation.uiSpatialPath) : l(...ui55.animation.uiIndependentAxes)}
          </option>
          <option value="independent">{l(...ui55.animation.uiIndependentAxes)}</option>
          <option value="linear">{l(...ui55.animation.uiLinearPath)}</option>
          <option value="smooth">{l(...ui55.animation.uiSmoothPath)}</option>
          <option value="corner">{l(...ui55.animation.uiCorner)}</option>
        </select>
        <select
          aria-label={l(...ui55.animation.uiKeyframeActions)}
          value=""
          onChange={(e) => operate(e.target.value as Parameters<typeof operate>[0], ratio)}
        >
          <option disabled value="">
            {l(...ui55.common.uiKeyframes)}
          </option>
          {(
            [
              'copy',
              'cut',
              'paste',
              'compatible',
              'duplicate',
              'delete',
              'reverse',
              'fit',
              'first',
              'last'
            ] as const
          ).map((op, i) => (
            <option key={op} value={op}>
              {
                [
                  l(...ui55.common.uiCopy),
                  l(...ui55.animation.uiCut),
                  l(...ui55.animation.uiPasteAtPlayhead),
                  l(...ui55.animation.uiPasteToThisChannel),
                  l(...ui55.common.uiDuplicate),
                  l(...ui55.common.uiDelete),
                  l(...ui55.animation.uiReverseKeyframes),
                  l(...ui55.animation.uiFitAnimationToClip),
                  l(...ui55.animation.uiScaleAroundFirst),
                  l(...ui55.animation.uiScaleAroundLast)
                ][i]
              }
            </option>
          ))}
        </select>
        <input
          type="number"
          min=".01"
          step=".1"
          value={ratio}
          title={l(...ui55.animation.uiTimeStretchFactor)}
          onChange={(e) => stretch(Math.max(0.01, +e.target.value))}
        />
        ×
        <span className="spacer" />
        <button
          title={l(...ui55.animation.uiSplitView)}
          aria-pressed={s.split}
          onClick={() => set({ split: !s.split })}
        >
          <PanelBottom size={15} />
        </button>
        <button title={l(...ui55.animation.uiBackToTimeline)} onClick={() => set({ view: 'closed' })}>
          <X size={14} />
        </button>
      </div>
      <div
        className="motionSurface"
        ref={surface}
        onWheel={(e) => {
          if (e.ctrlKey) timeline.setState({ zoom: clamp(zoom * (e.deltaY < 0 ? 1.25 : 0.8), 10, 2000000) })
          else if (el && (e.shiftKey || e.deltaX)) el.scrollLeft += e.deltaX || e.deltaY
        }}
      >
        <div className="motionRuler" style={{ paddingLeft: header }}>
          <b style={{ width: header }}>
            {timecode(frame, rate)}　{clip.name}
          </b>
          <div
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              program.seek(
                Math.round((e.clientX - e.currentTarget.getBoundingClientRect().left + scroll) / px)
              )
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId))
                program.seek(
                  Math.round((e.clientX - e.currentTarget.getBoundingClientRect().left + scroll) / px)
                )
            }}
          >
            {ticks(scroll, width, px, end, rate).map((p) => (
              <i key={p.x} style={{ left: p.x - scroll }}>
                {p.label}
              </i>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', height: chartHeight }}>
          <div className="motionLabels" style={{ width: header }}>
            {curves.map((q) => (
              <div key={q.f} data-current={s.field === q.f} onClick={() => set({ field: q.f })}>
                {graph ? (
                  <button
                    title={l(...ui55.animation.uiVisibility)}
                    onClick={() =>
                      set({
                        hidden: s.hidden.includes(q.f)
                          ? s.hidden.filter((f) => f !== q.f)
                          : [...s.hidden, q.f]
                      })
                    }
                  >
                    {s.hidden.includes(q.f) ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                ) : (
                  <Control v={v} paths={[q.f]} />
                )}
                <button
                  style={{ color: color(q.f) }}
                  onDoubleClick={() => set({ view: 'graph', field: q.f, only: true })}
                >
                  {title(q.f)}
                </button>
                <small>
                  {number(display({ ...v, t: evaluateTransform(clip.transform, n, data, v.src) }, q.f))}
                  {unit(q.f)}
                </small>
              </div>
            ))}
          </div>
          <svg className="motionGrid" width={width} height={chartHeight} onPointerDown={background}>
            <rect x={x(0)} width={clip.durationFrames * px} height={chartHeight} fill="#202329" />
            {ticks(scroll, width, px, end, rate).map((p) => (
              <path
                key={p.x}
                d={'M' + (p.x - scroll) + ' 0v' + chartHeight}
                stroke={p.label ? '#454a54' : '#30343c'}
              />
            ))}
            {Array.from({ length: graph ? 5 : rows.length }, (_, i) => {
              const y = graph ? 16 + (i * (height - 32)) / 4 : i * row
              return (
                <g key={i}>
                  <path d={'M0 ' + y + 'h' + width} stroke="#30343c" />
                  {graph && focus && (
                    <text x={7} y={y - 3} fill={color(focus.f)}>
                      {number(focus.mid + (height / 2 - y) * focus.per)} {unit(focus.f)}
                      {s.speed ? '/s' : ''}
                    </text>
                  )}
                </g>
              )
            })}
            {visible.map(
              (q) =>
                graph && (
                  <path
                    key={q.f}
                    d={q.path}
                    stroke={color(q.f)}
                    fill="none"
                    strokeWidth={focus === q ? 2 : 1.4}
                    opacity={q.c.enabled ? 1 : 0.3}
                  />
                )
            )}
            {s.draft &&
              a.channels.flatMap((c) =>
                c.keys
                  .filter((k) => ids.has(k.id))
                  .map((k) => (
                    <circle
                      key={k.id}
                      cx={x(k.frame)}
                      cy={graph ? height / 2 : (rows.indexOf(c.field) + 0.5) * row}
                      r="5"
                      fill="none"
                      stroke="#8996b6"
                      strokeDasharray="2 2"
                    />
                  ))
              )}
            <path stroke="#ff5252" strokeWidth={1.3} d={'M' + x(n) + ' 0v' + chartHeight} />
            {graph &&
              !s.speed &&
              visible.map((q) =>
                q.points
                  .filter((p) => ids.has(p.k.id))
                  .flatMap((p) =>
                    temporalHandles(q, v, p.k).map((h) => (
                      <g key={p.k.id + h.side}>
                        <line stroke="#e0e5ef" x1={p.x} x2={h.x} y1={p.y} y2={h.y} />
                        <circle
                          className="timeHandle"
                          data-side={h.side}
                          cx={h.x}
                          cy={h.y}
                          r={5}
                          fill="#e0e5ef"
                          stroke="#121317"
                          onDoubleClick={() =>
                            change(
                              v,
                              (b) =>
                                handle(
                                  b,
                                  p.k.id,
                                  h.side,
                                  h.side === 'in' ? 0.58 : 0.42,
                                  h.side === 'in' ? 1 : 0,
                                  false
                                ),
                              'motionCurve'
                            )
                          }
                          onPointerDown={(e) =>
                            gesture(
                              e,
                              v,
                              (ev) =>
                                handle(
                                  a,
                                  p.k.id,
                                  h.side,
                                  h.u + (ev.clientX - e.clientX) / h.dx,
                                  ev.shiftKey ? h.w : h.w + dy(e, ev) / h.dy,
                                  s.symmetric && !ev.altKey
                                ),
                              (ev, d) => {
                                if (ev && d) change(v, () => d, 'motionCurve')
                              }
                            )
                          }
                        >
                          <title>
                            {number((h.side === 'in' ? 1 - h.u : h.u) * h.span)} f ·{' '}
                            {number((h.side === 'in' ? 1 - h.u : h.u) * 100)}%
                          </title>
                        </circle>
                      </g>
                    ))
                  )
              )}
            {visible.map((q) => q.points.map((p) => point(q, p)))}
            {box && (
              <rect x={box[0]} y={box[1]} width={box[2]} height={box[3]} stroke="#4285ff" fill="#4285ff33" />
            )}
          </svg>
        </div>
      </div>
      <div className="motionFoot">
        <button title={l(...ui55.animation.uiFirstKeyframe)} onClick={() => jump(v, 'first')}>
          <ChevronsLeft size={14} />
        </button>
        <button title={l(...ui55.animation.uiLastKeyframe)} onClick={() => jump(v, 'last')}>
          <ChevronsRight size={14} />
        </button>
        <input
          title={l(...ui55.common.uiZoom)}
          type="range"
          min={1}
          max={6.301}
          step={0.001}
          value={Math.log10(zoom)}
          onChange={(e) => timeline.setState({ zoom: 10 ** +e.target.value })}
        />
        <input
          title={l(...ui55.animation.uiHorizontalScroll)}
          type="range"
          min={0}
          max={Math.max(1, end * px - width)}
          value={scroll}
          onChange={(e) => {
            if (el) el.scrollLeft = +e.target.value
          }}
        />
        <strong>
          {s.issue
            ? t(s.issue)
            : hint ||
              [
                picked.length + ' ◆',
                title(selected?.f ?? focus?.f ?? s.field),
                selectedTime + ' f',
                timecode(selectedTime + clip.startFrame, rate),
                selected ? l(modeNames[selected.k.mode][0], modeNames[selected.k.mode][1]) : '',
                selected ? number(curves.find((q) => q.f === selected.f)?.at(selectedTime) ?? 0) : ''
              ].join('　')}
        </strong>
        {graph && visible.length > 1 && <span>{l(...ui55.animation.uiIndividualAxes)}</span>}
        {graph && s.speed && <span>{l(...ui55.animation.uiSignedSpeedReadOnly)}</span>}
        {a.spatial && position(s.field) && <span>{l(...ui55.animation.uiTimingFollowsX)}</span>}
      </div>
    </div>
  )
}
