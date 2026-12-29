import { Navigator } from '../../large/Navigator'
import { Activity, ChartNoAxesColumn } from 'lucide-react'
import { ProxyToggle } from '../../proxy/Controls'
import { useTitles } from '../../titles/state'
import { MotionTabs } from '../../animation/Controls'
import { MotionPanel } from '../../animation/Panel'
import { useMotion } from '../../animation/state'
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type CSSProperties
} from 'react'
import {
  MousePointer2,
  Scissors,
  ArrowRightToLine,
  BetweenVerticalStart,
  MoveHorizontal,
  GalleryHorizontalEnd,
  Hand,
  Type,
  ZoomIn,
  Magnet,
  Minus,
  Plus,
  PanelBottomClose,
  Link2,
  BookmarkPlus,
  Video,
  AudioLines,
  Settings2,
  Maximize,
  PanelsTopLeft,
  Bookmark,
  BetweenHorizontalStart,
  X,
  GalleryVerticalEnd
} from 'lucide-react'
import { active, contentLength, sequenceSettings } from '../../../../shared/project'
import { useT } from '../../i18n'
import { commands, togglePanel } from '../../features/commands'
import {
  frameLimit,
  openDialog,
  seek,
  tools,
  usePlaybackStore,
  useProjectStore,
  useSelectionStore,
  useTimelineStore as timeline,
  zoomBy
} from '../../stores/editor'
import { usePreferencesStore } from '../../stores/preferences'
import { useLibrary } from '../../features/media'
import { timecode, ticks, clamp } from '../../features/time'
import { program } from '../../preview/transport'
import { TimeInput } from '../preview/Controls'
import { Button } from '../common/UI'
import { markDialog, openTimeline, select, closeTab, switchSequence } from '../../timeline/actions'
import {
  laneIndex,
  anchoredScroll,
  candidates,
  expandSelection,
  pixelToFrame,
  pixelsPerFrame,
  rowsFor,
  snapFrame,
  visibleRows,
  type Snap
} from '../../timeline/viewport'
import { pickGap, clearEdit } from '../../timeline/editActions'
import { EditOverlay, EditMenu, GapTools } from './EditOverlay'
import { trackAt } from '../../timeline/viewport'
import { contextMenu, setDragContext, dragOver, drop, cancelDrag, useDrag } from '../../timeline/drag'
import { DragOverlay, PlacementTools } from './DragOverlay'
import { DockedLane } from '../../mixer/DockedLane'
import { useMixer } from '../../mixer/session'
import { Track } from './Tracks'
import s from './Timeline.module.css'

function Toolbar() {
  const typing = useTitles((s) => s.tool)
  const { tool, zoom, snap, linked, tabs } = timeline(),
    t = useT()
  const project = useProjectStore((s) => s.project),
    seq = active(project),
    rate = sequenceSettings(project).frameRate
  const count = useSelectionStore((s) => s.clipIds.length)
  return (
    <>
      <div className={s.tabBar}>
        <Button label="manageSequences" onClick={() => openDialog('manageSequences')}>
          <PanelsTopLeft />
        </Button>
        <div className={s.tabs}>
          {project.sequences
            .filter((q) => tabs.includes(q.id) || (q === seq && tabs.length > 0))
            .map((q) => (
              <div key={q.id} data-current={q === seq}>
                <button
                  data-tip={q.name}
                  onDoubleClick={() => openDialog('sequenceSettings')}
                  onClick={() => {
                    if (seq !== q) switchSequence(q.id)
                  }}
                >
                  {q.name}
                </button>
                <Button label="closeTab" extra={q.name} onClick={() => closeTab(q.id)}>
                  <X size={11} />
                </Button>
              </div>
            ))}
        </div>
        <Button label="newSequence" onClick={commands.newSequence}>
          <Plus />
        </Button>
        <Button label="sequenceSettings" onClick={() => openDialog('sequenceSettings')}>
          <Settings2 />
        </Button>
        <span className="spacer" />
        <button
          aria-label={t('projectPerformance')}
          data-tip={t('projectPerformance')}
          onClick={() => openDialog('projectPerformance')}
        >
          <Activity size={15} />
        </button>
        <button
          aria-label={t('timelineOverview')}
          data-tip={t('timelineOverview')}
          onClick={() => usePreferencesStore.setState((s) => ({ overview53: !s.overview53 }))}
        >
          <ChartNoAxesColumn size={15} />
        </button>
        <ProxyToggle />
        {count > 0 && (
          <span>
            {t('selectedClips')} · {count}
          </span>
        )}
        <span data-testid="duration">
          {t('duration')} · {timecode(contentLength(seq), rate)}
        </span>
        <Button label="collapse" onClick={() => togglePanel('timeline')}>
          <PanelBottomClose />
        </Button>
      </div>
      <div className={s.toolbar}>
        <MotionTabs />
        {tools.map((key, i) => {
          const Icon = [
            MousePointer2,
            Scissors,
            ArrowRightToLine,
            BetweenVerticalStart,
            MoveHorizontal,
            GalleryHorizontalEnd,
            Hand,
            Type,
            ZoomIn
          ][i]
          return (
            <Button
              label={key}
              key={key}
              active={typing ? key === 'textTool' : tool === key}
              onClick={commands[key]}
              data-tip={[
                t(key),
                ['V', 'C', 'B', 'N', 'Y', 'U', 'H', 'T', 'Z'][i],
                i < 6
                  ? t(
                      (['selectHint', 'cutHint', 'rippleHint', 'rollHint', 'slipHint', 'slideHint'] as const)[
                        i
                      ]
                    )
                  : ''
              ].join(' · ')}
            >
              <Icon />
            </Button>
          )
        })}
        <i className="divider" />
        <Button label="snap" active={snap} onClick={commands.snap}>
          <Magnet />
        </Button>
        <Button label="linkedClips" active={linked} onClick={() => timeline.setState({ linked: !linked })}>
          <Link2 />
        </Button>
        <PlacementTools />
        <GapTools />
        <Button label="addMarker" onClick={commands.addMarker}>
          <BookmarkPlus />
        </Button>
        <Button label="markers" onClick={() => openDialog('markers')}>
          <Bookmark />
        </Button>
        <Button label="workArea" active={!!seq.workArea} onClick={() => openDialog('workArea')}>
          <BetweenHorizontalStart />
        </Button>
        <i className="divider" />
        <Button label="addVideo" onClick={() => openTimeline('addTracks', '', 'video')}>
          <Video />
          <Plus size={10} />
        </Button>
        <Button label="addAudio" onClick={() => openTimeline('addTracks', '', 'audio')}>
          <AudioLines />
          <Plus size={10} />
        </Button>
        <Button label="timelineSettings" onClick={() => openDialog('timelineSettings')}>
          <GalleryVerticalEnd />
        </Button>
        <span className="spacer" />
        <Button label="zoomOut" onClick={commands.zoomOut}>
          <Minus />
        </Button>
        <input
          type="range"
          min={1}
          max={6.30103}
          step={0.001}
          aria-label={t('timelineZoom')}
          value={Math.log10(zoom)}
          onChange={(e) => timeline.setState({ zoom: Math.round(10 ** +e.target.value) })}
          onPointerUp={(e) => e.currentTarget.blur()}
        />
        <Button label="zoomIn" onClick={commands.zoomIn}>
          <Plus />
        </Button>
        <button className={s.percent} onClick={commands.fitTimeline}>
          {Math.round(zoom)}%
        </button>
        <Button label="fitTimeline" onClick={commands.fitTimeline}>
          <Maximize />
        </Button>
      </div>
    </>
  )
}
const rulerHeight = 34
type Pointer = PointerEvent<HTMLDivElement>
function Head({
  px,
  header,
  scrub,
  end
}: {
  px: number
  header: number
  scrub: (e: Pointer) => void
  end: () => void
}) {
  const frame = usePlaybackStore((a) => a.frame),
    t = useT()
  return (
    <div
      className={s.head}
      aria-label={t('playhead')}
      data-testid="playhead"
      style={{ left: header + frame * px }}
      onPointerDown={scrub}
      onPointerMove={scrub}
      onLostPointerCapture={end}
    />
  )
}
export function Timeline() {
  const project = useProjectStore((a) => a.project)
  return <SequenceTimeline key={project.activeSequenceId} />
}
import { useWorkspaceStore } from '../../stores/editor'
import { usePanel } from '../../library/panel'
function SequenceTimeline() {
  const draft = usePanel((s) => s.draft)
  const t = useT(),
    actual = useProjectStore((a) => a.project),
    project = draft ?? actual,
    seq = active(project),
    rate = sequenceSettings(project).frameRate
  const offline = useProjectStore((a) => a.offline)
  const missing = useMemo(() => new Set(offline), [offline]),
    assets = useMemo(() => new Map(project.mediaAssets.map((a) => [a.id, a])), [project.mediaAssets])
  const showLane = useMixer((s) => s.open && s.dock && s.tab === 'auto')
  const { tool, zoom, snap, heights, collapsed, header, linked } = timeline()
  const prefs = usePreferencesStore()
  const audio = useWorkspaceStore((s) => s.space === 'audio')
  const rows = useMemo(() => {
    if (!audio) return rowsFor(seq.tracks, heights, collapsed)
    const reference = seq.tracks.filter((t) => t.kind === 'video').at(-1)
    const list = seq.tracks.filter((t) => t.kind === 'audio' || t === reference)
    return rowsFor(
      list,
      Object.fromEntries(list.map((t) => [t.id, heights[t.id] ?? (t.kind === 'audio' ? 60 : 40)])),
      collapsed
    )
  }, [audio, seq.tracks, heights, collapsed])
  const points = useMemo(() => candidates(seq), [seq])
  const scroll = useRef<HTMLDivElement>(null)
  const [size, measure] = useState({ w: 0, h: 0 })
  const [pos, move] = useState(() => ({ x: timeline.getState().x, y: timeline.getState().y }))
  const [guide, setGuide] = useState<Snap | null>(null),
    [hover, show] = useState<number | null>(null)
  const [box, draw] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  const drag = useRef({ x: 0, y: 0 }),
    manual = useRef(0),
    anchor = useRef<{ frame: number; x: number } | null>(null)
  const prev = useRef({ px: 0, zoom })
  const end = useMemo(() => frameLimit(project), [project]),
    width = Math.max(1, size.w - header),
    px = pixelsPerFrame(width, end, zoom)
  const dragging = useDrag((x) => x.active)
  useLayoutEffect(() => setDragContext({ el: scroll.current!, rows, px, header }), [rows, px, header])
  useEffect(() => () => cancelDrag(), [])
  const marks = ticks(pos.x, width, px, end, rate)
  const area = seq.workArea
  useLayoutEffect(() => {
    const el = scroll.current!
    const ob = new ResizeObserver(() => measure({ w: el.clientWidth, h: el.clientHeight }))
    ob.observe(el)
    let id = 0
    function update() {
      cancelAnimationFrame(id)
      id = requestAnimationFrame(() => {
        const next = { x: el.scrollLeft, y: el.scrollTop }
        move(next)
        if (useProjectStore.getState().project.activeSequenceId === seq.id) timeline.setState(next)
      })
    }
    el.addEventListener('scroll', update)
    return () => {
      ob.disconnect()
      cancelAnimationFrame(id)
      el.removeEventListener('scroll', update)
    }
  }, [seq.id])
  useLayoutEffect(() => {
    const el = scroll.current!
    if (!size.w) return
    if (!prev.current.px) {
      el.scrollLeft = timeline.getState().x
      el.scrollTop = timeline.getState().y
    } else if (
      prev.current.zoom === zoom &&
      prev.current.px !== px &&
      useMotion.getState().view !== 'closed'
    ) {
      el.scrollLeft = (el.scrollLeft * px) / prev.current.px
    } else if (prev.current.zoom !== zoom) {
      const frame = program.get().frame
      const x = frame * prev.current.px - el.scrollLeft
      const pivot =
        anchor.current ??
        (x >= 0 && x < width
          ? { frame, x }
          : { frame: (el.scrollLeft + width / 2) / prev.current.px, x: width / 2 })
      el.scrollLeft = zoom === 100 && !anchor.current ? 0 : anchoredScroll(pivot.frame, pivot.x, px)
      if (area && Math.abs(zoom * (area.endFrameExclusive - area.startFrame) - end * 100) < 1)
        el.scrollLeft = area.startFrame * px
      anchor.current = null
    }
    prev.current = { px, zoom }
  }, [px, zoom, width, size, area, end])
  useEffect(() => {
    const el = scroll.current!
    function wheel(e: WheelEvent) {
      manual.current = performance.now() + 850
      if (e.ctrlKey) {
        e.preventDefault()
        const rect = el.getBoundingClientRect(),
          x = clamp(((e.clientX - rect.left) * el.offsetWidth) / rect.width - header, 0, width)
        anchor.current = { frame: (el.scrollLeft + x) / px, x }
        timeline.setState({ zoom: clamp(Math.round(zoom * (e.deltaY < 0 ? 1.3 : 1 / 1.3)), 10, 2000000) })
      } else if (e.shiftKey && e.deltaY) {
        e.preventDefault()
        el.scrollLeft += e.deltaY
      }
    }
    el.addEventListener('wheel', wheel, { passive: false })
    const sub = program.use.subscribe((a, b) => {
      if (a.frame === b.frame || prefs.follow === 'off' || performance.now() < manual.current) return
      const x = a.frame * px
      if (prefs.follow === 'smoothFollow' && a.playing) el.scrollLeft = Math.max(0, x - width * 0.45)
      else if (x < el.scrollLeft || x >= el.scrollLeft + width) el.scrollLeft = Math.max(0, x - width * 0.15)
    })
    return () => {
      sub()
      el.removeEventListener('wheel', wheel)
    }
  }, [zoom, px, header, width, prefs.follow])
  function coords(e: Pointer) {
    const el = scroll.current!,
      r = el.getBoundingClientRect(),
      z = r.width / el.offsetWidth
    return {
      x: Math.max(0, (e.clientX - r.left) / z + el.scrollLeft - header),
      y: (e.clientY - r.top) / z + el.scrollTop - rulerHeight
    }
  }
  function scrub(e: Pointer) {
    const n = clamp(pixelToFrame(coords(e).x, px), 0, end - 1)
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId)
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
      show(n)
      return
    }
    e.stopPropagation()
    const hit = snap && !e.altKey ? snapFrame(n, points, px, prefs.tolerance) : null
    setGuide(hit)
    show(null)
    useLibrary.setState({ source: false })
    seek(hit?.frame ?? n)
  }
  function marquee(e: Pointer) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const el = scroll.current!
    if (tool === 'hand') {
      el.scrollLeft -= e.movementX
      el.scrollTop -= e.movementY
      manual.current = performance.now() + 850
      return
    }
    const { x, y } = coords(e),
      left = Math.min(x, drag.current.x),
      top = Math.min(y, drag.current.y),
      w = Math.abs(x - drag.current.x),
      h = Math.abs(y - drag.current.y)
    if (e.type === 'pointermove') {
      draw({ left: left + header, top: top + rulerHeight, width: w, height: h })
      return
    }
    draw(null)
    if (w < 4 && h < 4 && !e.ctrlKey) {
      const track = trackAt(rows, y)
      if (track) pickGap(track.id, Math.floor(x / px))
      return
    }
    const ids = rows
      .filter((r) => r.bottom > top && r.top < top + h)
      .flatMap((r) =>
        laneIndex(r.track.clips)
          .between(left / px, (left + w) / px)
          .map((c) => c.id)
      )
    select(expandSelection(seq, ids, linked, e.ctrlKey ? useSelectionStore.getState().clipIds : []))
  }
  const visible = visibleRows(rows, pos.y, size.h, rows.length > 24 ? prefs.vertical53 : 450)
  const motion = useMotion((s) => s.view),
    split = useMotion((s) => s.split),
    chosen = useSelectionStore((s) => s.clipId)
  const panel = !!chosen && motion !== 'closed'

  return (
    <section
      id="timeline"
      data-tool={tool}
      tabIndex={-1}
      className={s.timeline}
      onPointerDownCapture={(e) => {
        useLibrary.setState({ source: false })
        if (!(e.target as Element).closest('input,select,button'))
          e.currentTarget.focus({ preventScroll: true })
      }}
    >
      <Toolbar />
      {prefs.overview53 && <Navigator s={seq} {...{ end, scroll, px, width }} x={pos.x} />}
      <EditMenu />
      {audio && showLane && <DockedLane key={seq.id} {...{ px, header, end, scroll: pos.x, width }} />}
      {panel && <MotionPanel {...{ px, header, end, scroll: pos.x, el: scroll.current, width }} />}
      <div
        className={s.scroll}
        data-testid="timeline-scroll"
        data-px={px}
        onDragOver={dragOver}
        onDrop={drop}
        ref={scroll}
        style={
          {
            '--header': header + 'px',
            ...(panel && !split ? { flex: '0 0 0px', visibility: 'hidden' } : {})
          } as CSSProperties
        }
      >
        <div
          className={s.content}
          onContextMenu={(e) => contextMenu(e)}
          style={{
            width: Math.max(
              size.w,
              header + px * end + 1,
              dragging ? Math.min(31000000, pos.x + size.w * 2) : 0
            ),
            height: Math.max(size.h, rulerHeight + (rows.at(-1)?.bottom ?? 0))
          }}
          onPointerDown={(e) => {
            if (e.button !== 0) return
            if ((e.target as Element).closest('button,.' + s.label + ',.' + s.ruler)) return
            if (tool === 'zoomTool') {
              zoomBy(e.altKey ? -25 : 25)
              return
            }
            clearEdit()
            drag.current = coords(e)
            e.currentTarget.setPointerCapture(e.pointerId)
            if (tool !== 'hand' && !e.ctrlKey) select([])
          }}
          onPointerMove={marquee}
          onPointerUp={marquee}
          onPointerCancel={() => draw(null)}
        >
          <div className={s.ruler}>
            <div className={s.clock}>
              <TimeInput p={program} />
              <span>{t('timeline')}</span>
              <div
                role="separator"
                aria-label={t('trackHeader')}
                className={s.resizeHeader}
                onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
                onPointerMove={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId))
                    timeline.setState({ header: clamp(header + e.movementX, 190, 400) })
                }}
                onDoubleClick={() => timeline.setState({ header: 216 })}
              />
            </div>
            <div
              className={s.ticks}
              aria-label={t('ruler')}
              data-testid="ruler"
              onPointerDown={scrub}
              onPointerMove={scrub}
              onPointerLeave={() => show(null)}
              onLostPointerCapture={() => setGuide(null)}
            >
              {area?.enabled && (
                <i
                  data-testid="work-area"
                  style={{
                    left: area.startFrame * px,
                    width: (area.endFrameExclusive - area.startFrame) * px
                  }}
                />
              )}
              {marks.map((m) => (
                <div key={m.x} style={{ left: m.x }} data-major={!!m.label}>
                  {m.label}
                </div>
              ))}
              {seq.markers
                .filter(
                  (m) =>
                    (m.frame + (m.durationFrames ?? 0)) * px >= pos.x - 10 &&
                    m.frame * px <= pos.x + width + 10
                )
                .map((m) => (
                  <button
                    key={m.id}
                    className={s.marker}
                    style={{
                      left: m.frame * px,
                      backgroundColor: m.color,
                      width: Math.max(10, (m.durationFrames ?? 0) * px)
                    }}
                    aria-label={m.name}
                    data-tip={m.name + ' · ' + timecode(m.frame, rate)}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => seek(m.frame)}
                    onDoubleClick={() => markDialog(m)}
                  />
                ))}
            </div>
          </div>
          <div style={{ height: visible[0]?.top ?? 0 }} />
          {visible.map((row) => (
            <Track
              key={row.track.id}
              row={row}
              assets={assets}
              offline={missing}
              px={px}
              rate={rate}
              first={Math.max(0, pos.x - prefs.margin53)}
              last={pos.x + width + prefs.margin53}
            />
          ))}
          <div className={s.lines}>
            {marks
              .filter((m) => m.label)
              .map((m) => (
                <i key={m.x} style={{ left: m.x }} />
              ))}
          </div>
          {box && <div className={s.marquee} style={box} />}
          {(guide || hover !== null) && (
            <div
              className={s.guide}
              data-snap={!!guide}
              style={{ left: header + (guide?.frame ?? hover ?? 0) * px }}
            >
              <span>
                {guide ? t(guide.kind) + ' · ' : ''}
                {timecode(guide?.frame ?? hover ?? 0, rate, prefs.drop)}
              </span>
            </div>
          )}
          <EditOverlay rows={rows} header={header} px={px} rate={rate} />
          <DragOverlay rows={rows} header={header} px={px} rate={rate} />
          <Head px={px} header={header} scrub={scrub} end={() => setGuide(null)} />
        </div>
      </div>
    </section>
  )
}
