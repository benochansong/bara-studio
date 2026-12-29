import { unavailable } from '../proxy/state'
import { create } from 'zustand'
import {
  active,
  type Project,
  type TimelineClip as Clip,
  type TimelineTrack as Track
} from '../../../shared/project'
import {
  useTimelineStore as timeline,
  useProjectStore as project,
  useSelectionStore as selection,
  openDialog,
  useWorkspaceStore
} from '../stores/editor'
import { usePreferencesStore } from '../stores/preferences'
import { pickMedia, useProcessing, useLibrary } from '../features/media'
import { program, source, type SourceSelection } from '../preview/transport'
import { problem, run, focusTimeline } from './actions'
import { planEdit } from './editing'
import { issue } from './commands'
import { trimPreview, edgeFrame, type Adjustment, type Edge } from './trim'
import { edit, useEdit, clearEdit, pickPoint, pickGap } from './editActions'
import { endOf } from './ranges'
import { snapFrame, candidates, trackAt, expandSelection, type Snap, type Row } from './viewport'
import { createPlacementPlan, nearestEdge, type PlacementPlan, type Request } from './placement'
import { catalog, type Placement } from './factory'
import type { Key } from '../i18n'

type Point = Pick<MouseEvent, 'clientX' | 'clientY' | 'altKey' | 'ctrlKey' | 'shiftKey'>
type SoundDrop = {
  asset: import('../../../shared/project').MediaAsset
  place: (track: string, frame: number) => void
}
type Media = {
  sound?: SoundDrop
  kind: 'library' | 'source'
  ids: string[]
  mode: Placement['mode']
  selection?: SourceSelection | null
}
type Origin =
  | Media
  | { kind: 'external' }
  | { kind: 'clip'; ids: string[]; anchor: Clip; grab: number; pointerId: number; adjust?: Adjustment }
type Preview = {
  point: Point
  target?: Track
  frame: number
  adjust?: Adjustment
  affectedCount?: number
  trim?: ReturnType<typeof trimPreview>
  plan?: PlacementPlan
  snap?: Snap
  error?: Key
  invalid?: string[]
  external?: boolean
}
type Session = {
  project: Project
  revision: number
  origin: Origin
  initial: Point
  point: Point
  edgeSince?: number
  started: boolean
  token: string
  all?: Snap[]
  filtered?: Snap[]
  abort: AbortController
}
type Context = { el: HTMLDivElement; px: number; header: number; rows: Row[] }
let ctx: Context | undefined,
  session: Session | undefined,
  raf = 0
const mime = 'application/x-bara-media'
export const useDrag = create(() => ({
  preview: null as Preview | null,
  active: false,
  review: null as { plan: PlacementPlan; p: Project; invalid: string[]; external: boolean } | null
}))
export function edgeSpeed(pos: number, length: number) {
  return pos < 0 || pos > length
    ? 0
    : pos < 40
      ? -Math.ceil((40 - pos) * 0.65)
      : pos > length - 40
        ? Math.ceil((pos - length + 40) * 0.65)
        : 0
}
export function coordinates(point: Point, { el, header, px, rows }: Context) {
  const rect = el.getBoundingClientRect(),
    z = rect.width / el.offsetWidth
  const x = (point.clientX - rect.left) / z - header,
    y = (point.clientY - rect.top) / z - 34
  const w = el.clientWidth - header,
    h = el.clientHeight - 34
  return {
    x,
    y,
    w,
    h,
    frame: Math.round((x + el.scrollLeft) / px),
    target: x >= 0 && x < w && y >= 0 && y < h ? trackAt(rows, y + el.scrollTop) : undefined
  }
}
export function setDragContext(value: Context) {
  ctx = value
  return () => {
    if (ctx === value) ctx = undefined
  }
}
function begin(origin: Origin, e: Point) {
  cancelDrag()
  const state = project.getState()
  const abort = new AbortController(),
    opts = { capture: true, signal: abort.signal }
  const s: Session = {
    origin,
    project: state.project,
    revision: state.revision,
    initial: e,
    point: e,
    started: false,
    abort,
    token: crypto.randomUUID()
  }
  session = s
  const unsub = project.subscribe((a) => {
    if (a.revision !== s.revision || a.project.id !== s.project.id || active(a.project) !== active(s.project))
      cancelDrag()
  })
  abort.signal.addEventListener('abort', unsub)
  window.addEventListener('blur', cancelDrag, { signal: abort.signal })
  window.addEventListener(
    'contextmenu',
    (ev) => {
      ev.preventDefault()
      ev.stopPropagation()
      cancelDrag()
    },
    opts
  )
  window.addEventListener(
    'pointerdown',
    (ev) => {
      if (ev.button === 2) cancelDrag()
    },
    opts
  )
  const keys = (ev: KeyboardEvent) => {
    if (
      ev.key === 'Escape' ||
      (ev.type === 'keydown' && ev.ctrlKey && ev.code === 'KeyZ' && !ev.isComposing)
    ) {
      ev.preventDefault()
      ev.stopPropagation()
      cancelDrag()
      return
    }
    if (!s.started) return
    ev.stopPropagation()
    if (ev.type === 'keydown' && !ev.repeat && ev.code === 'KeyS')
      timeline.setState((a) => ({ snap: !a.snap }))
    if (ev.key === 'Alt') ev.preventDefault()
    s.point = {
      clientX: s.point.clientX,
      clientY: s.point.clientY,
      altKey: ev.altKey,
      ctrlKey: ev.ctrlKey,
      shiftKey: ev.shiftKey
    }
    schedule()
  }
  window.addEventListener('keydown', keys, opts)
  window.addEventListener('keyup', keys, opts)
  if (origin.kind !== 'clip') {
    window.addEventListener('dragend', cancelDrag, opts)
    window.addEventListener(
      'drop',
      (ev) => {
        if (!(ev.target instanceof Node) || !ctx?.el.contains(ev.target)) cancelDrag()
      },
      opts
    )
    window.addEventListener(
      'dragover',
      (ev) => {
        if (!(ev.target instanceof Node) || !ctx?.el.contains(ev.target)) {
          cancelAnimationFrame(raf)
          raf = 0
          useDrag.setState({ preview: null })
        }
      },
      opts
    )
    window.addEventListener(
      'dragleave',
      (ev) => {
        if (!ev.relatedTarget && origin.kind === 'external') cancelDrag()
      },
      opts
    )
    activate(s)
  }
  return s
}
function activate(s: Session) {
  program.pause()
  source.pause()
  s.started = true
  useDrag.setState({ active: true })
}
export const isDragging = () => !!session
export function cancelDrag() {
  const s = session
  if (!s) return
  session = undefined
  s.abort.abort()
  cancelAnimationFrame(raf)
  raf = 0
  if (ctx) {
    ctx.el.style.removeProperty('cursor')
    if (s.origin.kind === 'clip' && ctx.el.hasPointerCapture(s.origin.pointerId))
      ctx.el.releasePointerCapture(s.origin.pointerId)
  }
  useDrag.setState({ preview: null, active: false })
}
export function beginMedia(
  e: React.DragEvent,
  ids: string[],
  mode: Placement['mode'] = 'bothAV',
  fromSource = false,
  sound?: SoundDrop
) {
  if (!ctx || !ids.length) {
    e.preventDefault()
    return
  }
  const s = begin(
    {
      kind: fromSource ? 'source' : 'library',
      ids,
      mode,
      sound,
      selection: fromSource ? source.selection() : null
    },
    e.nativeEvent
  )
  e.dataTransfer.setData(mime, s.token)
  e.dataTransfer.effectAllowed = 'copy'
  const empty = new Image()
  empty.src = 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='
  e.dataTransfer.setDragImage(empty, 0, 0)
}
export function libraryOrder(id: string, visible: string[]) {
  const selected = useLibrary.getState().selected
  if (!selected.includes(id)) return [id]
  const picked = new Set(selected),
    items = visible.filter((a) => picked.has(a)),
    order = timeline.getState().order
  if (order === 'selectionOrder') return selected.filter((a) => visible.includes(a))
  if (order === 'viewOrder') return items
  const assets = new Map(project.getState().project.mediaAssets.map((a) => [a.id, a]))
  const key = order === 'nameOrder' ? 'name' : 'importedAt'
  return items.sort((a, b) =>
    (assets.get(a)?.[key] ?? '').localeCompare(assets.get(b)?.[key] ?? '', undefined, { numeric: true })
  )
}
export function edgeAt(e: React.MouseEvent, c: Clip): Edge | undefined {
  if (!ctx) return
  const b = e.currentTarget.getBoundingClientRect(),
    x = e.clientX - b.left,
    w = Math.min(8, b.width * 0.23)
  if (c.durationFrames * ctx.px < 6) return
  return x < w ? 'start' : x > b.width - w ? 'end' : undefined
}
function editSnaps(p: Project, exclude?: Set<string>) {
  const { inFrame, outFrame, frame } = program.get()
  const list = candidates(active(p), frame, exclude)
  const r = (active(p).settings ?? p.settings).frameRate
  for (const m of active(p).audioMarkers ?? [])
    if (m.kind === 'beat' && m.scope === 'sequence')
      list.push({ kind: 'snapMarker', frame: Math.round((m.sample * r.num) / (m.hz * r.den)) })
  for (const f of [inFrame, outFrame]) if (f !== null) list.push({ kind: 'snapIO', frame: f })
  return list.sort((a, b) => a.frame - b.frame)
}
let razorCache: { project: Project; key: string; points: Snap[] } | undefined
function razorFrame(e: React.MouseEvent, c: Clip) {
  const p = project.getState().project,
    play = program.get(),
    key = [play.frame, play.inFrame, play.outFrame].join('/')
  if (razorCache?.project !== p || razorCache.key !== key)
    razorCache = { project: p, key, points: editSnaps(p) }
  const { frame } = coordinates(e, ctx!)
  const snap =
    !e.ctrlKey && timeline.getState().snap
      ? snapFrame(frame, razorCache.points, ctx!.px, usePreferencesStore.getState().tolerance)
      : null
  return snap && snap.frame > c.startFrame && snap.frame < endOf(c) ? snap.frame : frame
}
export function hoverClip(e: React.PointerEvent, c: Clip) {
  if (!ctx || session) return
  if (timeline.getState().tool === 'razor') useEdit.setState({ razor: { clip: c, frame: razorFrame(e, c) } })
  else e.currentTarget.setAttribute('data-edge', edgeAt(e, c) ?? '')
}
export function clipClick(e: React.MouseEvent, c: Clip) {
  const tool = timeline.getState().tool
  if (!e.detail) return false
  if (tool === 'razor' && ctx) {
    edit({ kind: 'split', ids: [c.id], frame: razorFrame(e, c), linked: timeline.getState().linked })
    return true
  }
  const edge = edgeAt(e, c)
  if (edge && ['selection', 'roll', 'ripple'].includes(tool)) {
    pickPoint({ id: c.id, edge }, e.ctrlKey, tool === 'roll' ? 'roll' : tool === 'ripple' ? 'ripple' : 'trim')
    return true
  }
  clearEdit()
  return false
}
export function contextMenu(e: React.MouseEvent, c?: Clip) {
  if (!ctx || session) return
  const { frame, target } = coordinates(e, ctx)
  if (!target) return
  e.preventDefault()
  e.stopPropagation()
  const edge = c ? edgeAt(e, c) : undefined
  if (c) {
    if (edge) pickPoint({ id: c.id, edge }, false, 'trim')
    else {
      clearEdit()
      const prev = selection.getState().clipIds
      const ids = expandSelection(
        active(project.getState().project),
        prev.includes(c.id) ? prev : [c.id],
        timeline.getState().linked
      )
      selection.setState({ clipIds: ids, clipId: c.id, trackIds: [target.id], anchor: c.id })
    }
  } else pickGap(target.id, frame)
  useEdit.setState({ menu: { x: e.clientX, y: e.clientY, clip: c, edge, track: target.id, frame } })
}
export function beginClip(e: React.PointerEvent, c: Clip) {
  const { tool, linked } = timeline.getState()
  if (!ctx || e.button !== 0 || !['selection', 'ripple', 'roll', 'slip', 'slide'].includes(tool)) return
  const edge = edgeAt(e, c)
  if (!edge && (tool === 'ripple' || tool === 'roll')) return
  const kind = tool === 'selection' ? 'trim' : tool
  const adjust: Adjustment | undefined =
    (edge || kind === 'slip' || kind === 'slide') &&
    (kind === 'trim' || kind === 'roll' || kind === 'ripple' || kind === 'slip' || kind === 'slide')
      ? { kind, points: [{ id: c.id, edge: edge ?? 'start' }], linked, delta: 0 }
      : undefined
  const el = ctx.el
  const old = selection.getState().clipIds
  const ids = expandSelection(
    active(project.getState().project),
    old.includes(c.id) ? old : [c.id],
    timeline.getState().linked
  )
  const s = begin(
    {
      kind: 'clip',
      anchor: c,
      ids,
      pointerId: e.pointerId,
      adjust,
      grab: coordinates(e, ctx).frame - (adjust ? edgeFrame(c, adjust.points[0].edge) : c.startFrame)
    },
    e.nativeEvent
  )
  const opts = { signal: s.abort.signal, capture: true }
  window.addEventListener(
    'pointermove',
    (ev) => {
      if (ev.pointerId !== e.pointerId) return
      if (!s.started) {
        if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < (adjust ? 1 : 4)) return
        el.setPointerCapture(ev.pointerId)
        el.addEventListener('lostpointercapture', cancelDrag, opts)
        activate(s)
      }
      ev.preventDefault()
      s.point = ev
      schedule()
    },
    opts
  )
  window.addEventListener('pointercancel', cancelDrag, opts)
  window.addEventListener(
    'pointerup',
    (ev) => {
      if (ev.pointerId !== e.pointerId) return
      if (!s.started) return cancelDrag()
      ev.preventDefault()
      s.point = ev
      const preview = compute(s)
      cancelDrag()
      if (preview?.adjust) {
        if (preview.error) problem(preview.error)
        else edit(preview.adjust)
      } else if (preview?.target) submit(preview)
    },
    opts
  )
}
function mediaRequest(p: Project, origin: Media, target: Track, frame: number) {
  const t = timeline.getState(),
    prefs = usePreferencesStore.getState(),
    assets = catalog(p)
  const disabled = new Set(unavailable(project.getState().offline)),
    tasks = useProcessing.getState().tasks
  const invalid: string[] = [],
    assetIds = origin.ids.filter((id) => {
      const a = assets.get(id)
      if (
        !a ||
        disabled.has(id) ||
        a.preview !== 'supported' ||
        a.type === 'subtitle' ||
        (a.type !== 'image' && !a.metadata.duration) ||
        (tasks[id] && tasks[id] !== 'ready')
      ) {
        invalid.push(a?.name ?? id)
        return false
      }
      return true
    })
  const a = assets.get(assetIds[0])
  let mode = origin.mode,
    error: Key | undefined
  if (!assetIds.length) error = 'missingSource'
  else if (
    origin.kind === 'source' &&
    (!origin.selection || source.get().asset?.id !== a?.id || source.get().error)
  )
    error = 'missingSource'
  else if (assetIds.length === 1) {
    if (target.kind === 'audio') {
      if (a?.type === 'video' && origin.kind === 'library' && a.metadata.hasAudio === true) mode = 'audioOnly'
      else if (a?.type !== 'audio' && (mode !== 'audioOnly' || a?.metadata.hasAudio !== true))
        error = 'incompatibleTrack'
    } else if (a?.type === 'audio' || mode === 'audioOnly') error = 'incompatibleTrack'
  } else if (!assetIds.some((id) => (assets.get(id)?.type === 'audio') === (target.kind === 'audio')))
    error = 'incompatibleTrack'
  const input: Placement = {
    payload: { kind: 'bara-media', projectId: p.id, assetIds },
    selection: origin.selection,
    mode,
    seconds: prefs.stillSeconds,
    start: frame,
    video: target.kind === 'video' ? target.id : t.targetVideo,
    audio: target.kind === 'audio' ? target.id : t.targetAudio
  }
  const request: Request = {
    media: [input],
    mode: t.mode,
    sync: t.syncInsert,
    stack: t.stacked,
    allowTracks: true,
    offline: [...disabled]
  }
  return { request, invalid, error }
}
function compute(s: Session): Preview | undefined {
  if (!ctx) return
  const { point, origin } = s,
    t = timeline.getState(),
    { project: current, offline: missing } = project.getState()
  const offline = unavailable(missing)
  const sound = origin.kind === 'library' ? origin.sound : undefined
  const p = sound
    ? {
        ...current,
        mediaAssets: [...current.mediaAssets.filter((a) => a.id !== sound.asset.id), sound.asset]
      }
    : current
  let { frame, target } = coordinates(point, ctx)
  if (origin.kind === 'clip' && origin.adjust) {
    const op = origin.adjust,
      pivot = edgeFrame(origin.anchor, op.points[0].edge)
    const raw = frame - origin.grab
    let adjust = { ...op, delta: raw - pivot }
    try {
      const points = (s.filtered ??= editSnaps(p, new Set(origin.ids)).filter((a) => a.frame !== pivot))
      const hit =
        t.snap && !point.ctrlKey && op.kind !== 'slip'
          ? snapFrame(raw, points, ctx.px, usePreferencesStore.getState().tolerance)
          : null
      if (hit) adjust = { ...op, delta: hit.frame - pivot }
      let trim = trimPreview(p, adjust)
      if (trim.limited && hit) {
        adjust = { ...op, delta: raw - pivot }
        trim = trimPreview(p, adjust)
      }
      return {
        point,
        target,
        affectedCount: adjust.kind === 'ripple' ? planEdit(p, adjust, offline).changes.size : undefined,
        frame: pivot + trim.delta,
        adjust,
        trim,
        snap: hit && pivot + trim.delta === hit.frame ? hit : undefined
      }
    } catch (e) {
      return { point, frame, adjust, error: issue(e) }
    }
  }
  if (!target) return { point, frame, error: 'invalidDrop' }
  let request: Request, invalid: string[] | undefined, error: Key | undefined
  if (origin.kind === 'external')
    return { point, frame, target, external: true, error: target.locked ? 'trackLocked' : undefined }
  if (origin.kind === 'clip') {
    const { ids, grab, anchor } = origin
    frame -= grab
    if (point.shiftKey) {
      if (Math.abs(s.initial.clientX - point.clientX) >= Math.abs(s.initial.clientY - point.clientY))
        target = active(p).tracks.find((a) => a.id === anchor.trackId)!
      else frame = anchor.startFrame
    }
    request = {
      mode: t.mode,
      sync: t.syncInsert,
      offline,
      move: { ids, anchor: anchor.id, target: target.id, start: frame, copy: point.altKey, linked: t.linked }
    }
  } else ({ request, invalid, error } = mediaRequest(p, origin, target, frame))
  let plan = createPlacementPlan(p, request),
    snap: Snap | undefined
  if (t.snap && !point.ctrlKey && plan.placements.length) {
    const key = plan.moving.size ? 'filtered' : 'all'
    const points = (s[key] ??= editSnaps(p, plan.moving))
    const hit = nearestEdge(plan.placements, {
      points,
      px: ctx.px,
      tolerance: usePreferencesStore.getState().tolerance
    })
    if (hit && plan.start + hit.delta >= 0) {
      snap = hit.point
      if (hit.delta) {
        if ('move' in request && origin.kind === 'clip')
          request.move.start = origin.anchor.startFrame + plan.delta + hit.delta
        else if ('media' in request) request.media[0].start += hit.delta
        plan = createPlacementPlan(p, request)
      }
    }
  }
  return { point, target, frame, plan, snap, error: error ?? plan.error, invalid }
}
function schedule() {
  if (!raf) raf = requestAnimationFrame(tick)
}
function tick() {
  raf = 0
  if (!ctx || !session) return
  const { el } = ctx,
    { x, y, w, h } = coordinates(session.point, ctx)
  if (x >= 0 && x < w && y >= 0 && y < h) {
    const dx = edgeSpeed(x, w),
      dy = edgeSpeed(y, h)
    if (dx || dy) {
      session.edgeSince ??= performance.now()
      if (performance.now() - session.edgeSince > 260) el.scrollBy(dx, dy)
      schedule()
    } else session.edgeSince = undefined
  }
  const value = compute(session)
  el.style.cursor = value?.error ? 'not-allowed' : session.point.altKey ? 'copy' : 'grabbing'
  useDrag.setState({ preview: value })
}
export function dragOver(e: React.DragEvent) {
  if (useWorkspaceStore.getState().dialog) return
  if (!session && e.dataTransfer.types.includes('Files')) begin({ kind: 'external' }, e.nativeEvent)
  if (!session || session.origin.kind === 'clip') return
  e.preventDefault()
  e.dataTransfer.dropEffect = 'copy'
  session.point = e.nativeEvent
  schedule()
}
export function drop(e: React.DragEvent) {
  if (!ctx || useWorkspaceStore.getState().dialog) return
  const files = Array.from(e.dataTransfer.files)
  if (files.some((f) => f.name.toLowerCase().endsWith('.barastudio'))) {
    cancelDrag()
    return
  }
  if (!session && files.length) begin({ kind: 'external' }, e.nativeEvent)
  if (!session || session.origin.kind === 'clip') return
  e.preventDefault()
  e.stopPropagation()
  const s = session
  s.point = e.nativeEvent
  const value = compute(s),
    valid = files.length ? s.origin.kind === 'external' : e.dataTransfer.getData(mime) === s.token
  cancelDrag()
  if (!value?.target || !valid) return problem('invalidDrop')
  if (files.length) {
    const seq = active(s.project),
      target = value.target
    void pickMedia(false, files, (ids) => {
      const p = project.getState().project
      if (!ids.length) return
      if (p.id !== s.project.id || active(p) !== seq || useWorkspaceStore.getState().dialog)
        return problem('invalidDrop')
      const { request, error, invalid } = mediaRequest(
        p,
        { kind: 'library', ids, mode: 'bothAV' },
        target,
        value.frame
      )
      const plan = createPlacementPlan(p, request)
      submit({ ...value, plan, invalid, error: error ?? plan.error, external: true })
    })
  } else if (s.origin.kind === 'library' && s.origin.sound) {
    if (value.target.kind !== 'audio' || value.error || value.plan?.error || !value.plan?.placements.length)
      return problem('invalidDrop')
    s.origin.sound.place(value.target.id, value.plan.placements[0].startFrame)
  } else submit(value)
}
function submit({ plan, error, invalid = [], external = false }: Preview) {
  if (error || !plan) return problem(error === 'clipOverlap' ? 'dropOverlap' : (error ?? 'invalidDrop'))
  if (plan.noop) return
  const q = plan.request
  if (
    plan.warning ||
    plan.extra.length ||
    invalid.length ||
    ('media' in q && q.media[0].payload.assetIds.length > 1)
  ) {
    useDrag.setState({ review: { plan, p: project.getState().project, invalid, external } })
    openDialog('placementReview')
  } else run({ type: 'placement', plan })
}
useWorkspaceStore.subscribe(({ dialog }) => {
  if (dialog !== 'placementReview' && useDrag.getState().review) useDrag.setState({ review: null })
  if (dialog && session) cancelDrag()
})
export function confirmPlacement() {
  const review = useDrag.getState().review
  if (!review || review.p !== project.getState().project) return problem('invalidDrop')
  if (
    review.plan.placements.some(
      (c) => c.assetId && unavailable(project.getState().offline).includes(c.assetId)
    )
  )
    return problem('missingSource')
  openDialog(null)
  run({ type: 'placement', plan: review.plan, confirmed: true })
  useDrag.setState({ review: null })
  requestAnimationFrame(focusTimeline)
}
