import { rebaseGrades } from '../../../shared/color/curves'
import { cloneMotion } from '../../../shared/animation/commands'
import {
  active,
  sequenceSettings,
  type Sequence,
  type TimelineClip as Clip,
  type TimelineTrack as Track,
  type Project
} from '../../../shared/project'
import { catalog, place, checkTrack, makeTrack, type Placement } from './factory'
import { ClipIndex, expandSelection, snapFrame, type Snap } from './viewport'
import { byStart, cleanLinks, endOf, kindOf, portion, subtract, uniqueGroup, verifyLane } from './ranges'
import type { Key } from '../i18n'

export type Mode = 'normalMode' | 'insertMode' | 'overwriteMode'
export type Move = {
  ids: string[]
  anchor: string
  target: string
  start: number
  copy: boolean
  linked: boolean
}
export type Request = { mode: Mode; sync?: boolean; offline?: string[] } & (
  { move: Move } | { media: Placement[]; stack?: boolean; allowTracks?: boolean }
)
export type PlacementPlan = {
  id: string
  sequenceId: string
  projectId: string
  request: Request
  placements: Clip[]
  extra: Track[]
  moving: Set<string>
  affected: Map<string, Clip>
  targets: Set<string>
  start: number
  end: number
  delta: number
  error?: Key
  noop?: boolean
  warning?: Key
}
export type SnapOptions = { points: Snap[]; px: number; tolerance: number }
const indices = new WeakMap<Sequence, ReturnType<typeof build>>()
function build(seq: Sequence) {
  const clips = new Map<string, Clip>(),
    groups = new Map<string, Clip[]>()
  const lanes = new Map(
    seq.tracks.map((t) => {
      for (const c of t.clips) {
        clips.set(c.id, c)
        if (c.linkedGroupId) {
          const group = groups.get(c.linkedGroupId) ?? []
          group.push(c)
          groups.set(c.linkedGroupId, group)
        }
      }
      return [t.id, new ClipIndex(t.clips)]
    })
  )
  return { clips, groups, lanes }
}
export function indexFor(seq: Sequence) {
  if (!indices.has(seq)) indices.set(seq, build(seq))
  return indices.get(seq)!
}
export function nearestEdge(clips: Clip[], snap: SnapOptions) {
  let best: { point: Snap; delta: number } | undefined
  for (const c of clips)
    for (const x of [c.startFrame, endOf(c)]) {
      const point = snapFrame(x, snap.points, snap.px, snap.tolerance)
      if (point && (!best || Math.abs(point.frame - x) < Math.abs(best.delta)))
        best = { point, delta: point.frame - x }
    }
  return best
}
export function createPlacementPlan(p: Project, request: Request): PlacementPlan {
  const s = active(p),
    { clips, groups, lanes } = indexFor(s)
  const result: PlacementPlan = {
    id: crypto.randomUUID(),
    sequenceId: s.id,
    projectId: p.id,
    request,
    placements: [],
    extra: [],
    moving: new Set(),
    affected: new Map(),
    targets: new Set(),
    start: 0,
    end: 0,
    delta: 0
  }
  const { placements, extra, moving, affected, targets } = result
  const available = catalog(p)
  const tracks = new Map(s.tracks.map((t) => [t.id, t]))
  const fail = (key: Key) => {
    result.error ??= key
  }
  try {
    if (!['normalMode', 'insertMode', 'overwriteMode'].includes(request.mode)) throw Error('invalidRange')
    const offline = new Set(request.offline)
    if ('move' in request) {
      const m = request.move,
        anchor = clips.get(m.anchor)
      if (!anchor || !m.ids.includes(m.anchor) || !Number.isSafeInteger(m.start)) throw Error('missingSource')
      const ids = new Set(m.ids)
      for (const id of ids) {
        const c = clips.get(id)
        if (!c) throw Error('missingSource')
        if (c.linkedGroupId && m.linked) {
          const list = groups.get(c.linkedGroupId)!
          if (list.length < 2) throw Error('missingSource')
          for (const other of list) ids.add(other.id)
        }
      }
      const selected = Array.from(ids, (id) => clips.get(id)!)
      const kind = kindOf(anchor),
        rows = s.tracks.filter((t) => t.kind === kind)
      const shift = rows.findIndex((t) => t.id === m.target) - rows.findIndex((t) => t.id === anchor.trackId)
      if (tracks.get(m.target)?.kind !== kind) fail('incompatibleTrack')
      result.delta = Math.max(m.start - anchor.startFrame, -Math.min(...selected.map((c) => c.startFrame)))
      const links = new Map<string, string>()
      for (const c of selected) {
        const source = tracks.get(c.trackId)
        if (!source) throw Error('missingTarget')
        if (source.locked) fail('trackLocked')
        if (!m.copy) moving.add(c.id)
        const target = source.kind === kind ? rows[rows.indexOf(source) + shift] : source
        if (!target) fail('missingTarget')
        const item = { ...c, startFrame: c.startFrame + result.delta, trackId: target?.id ?? m.target }
        const g = c.linkedGroupId
        if (g) {
          const complete = groups.get(g)!.every((v) => ids.has(v.id))
          if (m.copy) {
            item.linkedGroupId = complete ? uniqueGroup(links, g) : undefined
            if (!complete) item.syncOffset = undefined
          } else if (!complete) {
            item.syncOffset = (c.syncOffset ?? 0) + result.delta
            if (groups.get(g)!.some((a) => tracks.get(a.trackId)?.locked)) fail('trackLocked')
          }
        }
        if (m.copy) {
          item.id = crypto.randomUUID()
          if (c.camera) item.camera = { ...structuredClone(c.camera), id: crypto.randomUUID() }
          if (c.grades) item.grades = rebaseGrades(c.grades, item.id)
          if (c.animation) item.animation = cloneMotion(c.animation)
        }
        if (c.holdTrackIds && (m.copy || item.trackId !== c.trackId || result.delta !== 0))
          item.holdTrackIds = [item.trackId]
        placements.push(item)
      }
      result.noop = !m.copy && result.delta === 0 && m.target === anchor.trackId
    } else {
      const rows = {
        video: s.tracks.filter((t) => t.kind === 'video').reverse(),
        audio: s.tracks.filter((t) => t.kind === 'audio')
      }
      for (const input of request.media) {
        if (
          !Array.isArray(input.payload.assetIds) ||
          !['bothAV', 'audioOnly', 'videoOnly'].includes(input.mode)
        )
          throw Error('missingSource')
        if (
          input.payload.assetIds.some(
            (id) =>
              p.ai?.images?.results.some((r) => r.media === id && r.status !== 'Approved') ||
              p.ai?.stock?.records.some(
                (x) =>
                  x.media === id && (!x.license.checked || x.license.state !== 'Confirmed for Intended Use')
              )
          )
        )
          throw Error('missingSource')
        const items = place(p, { ...input, offline: request.offline ?? input.offline }, true)
        const used = { video: 0, audio: 0 }
        const firstBlank = { video: rows.video.length, audio: rows.audio.length }
        for (const c of items) {
          const k = kindOf(c),
            group = rows[k]
          if (request.stack) c.startFrame = input.start
          const index = group.findIndex((t) => t.id === input[k])
          const n = (index < 0 ? firstBlank[k] : index) + (request.stack ? used[k]++ : 0)
          if (index < 0 && input[k]) fail('missingTarget')
          if (!group[n] && request.allowTracks) {
            if (extra.length + s.tracks.length >= 1000) throw Error('badSequence')
            const t = makeTrack(k, group.length)
            extra.push(t)
            tracks.set(t.id, t)
            group.push(t)
          }
          c.trackId = group[n]?.id ?? ''
          placements.push(c)
        }
      }
    }
    if (!placements.length) throw Error('missingSource')
    result.start = Math.min(...placements.map((c) => c.startFrame))
    result.end = Math.max(...placements.map(endOf))
    const pending = new Map<string, Clip[]>()
    for (const c of placements) {
      const track = tracks.get(c.trackId)
      if (!track) fail('missingTarget')
      else if (track.kind !== kindOf(c)) fail('incompatibleTrack')
      else if (track.locked) fail('trackLocked')
      if (c.assetId && (!available.has(c.assetId) || offline.has(c.assetId))) fail('missingSource')
      targets.add(c.trackId)
      const same = pending.get(c.trackId) ?? []
      same.push(c)
      pending.set(c.trackId, same)
      if (request.mode !== 'insertMode')
        for (const old of lanes.get(c.trackId)?.between(c.startFrame, endOf(c)) ?? []) {
          if (!moving.has(old.id)) affected.set(old.id, old)
        }
    }
    for (const a of pending.values()) verifyLane(a, sequenceSettings(p))
    if (request.mode === 'insertMode') {
      if (request.sync) for (const t of s.tracks) if (t.syncLock !== false) targets.add(t.id)
      for (const id of targets) {
        for (const c of lanes.get(id)?.between(result.start, Infinity) ?? []) {
          if (moving.has(c.id)) continue
          if (tracks.get(id)?.locked) fail('trackLocked')
          affected.set(c.id, c)
          if (c.linkedGroupId)
            for (const other of groups.get(c.linkedGroupId)!) {
              if (!moving.has(other.id)) {
                if (endOf(other) <= result.start) fail('linkedConflict')
                targets.add(other.trackId)
              }
            }
        }
      }
    } else if (affected.size) {
      if (request.mode === 'normalMode') fail('clipOverlap')
      else {
        result.warning = 'replaceWarning'
        for (const c of affected.values())
          if (c.linkedGroupId) {
            for (const member of groups.get(c.linkedGroupId)!) {
              if (tracks.get(member.trackId)?.locked) fail('trackLocked')
              if (!affected.has(member.id)) result.warning = 'unlinkWarning'
            }
          }
      }
    }
  } catch (e) {
    const key = e instanceof Error ? e.message : ''
    fail(
      [
        'badSequence',
        'invalidRange',
        'missingSource',
        'clipOverlap',
        'trackLocked',
        'missingTarget'
      ].includes(key)
        ? (key as Key)
        : 'missingSource'
    )
  }
  return result
}
export function applyPlacementPlan(p: Project, plan: PlacementPlan, confirmed = false) {
  const seq = active(p)
  if (plan.sequenceId !== seq.id || plan.projectId !== p.id) throw Error('invalidDrop')
  const q = createPlacementPlan(p, plan.request)
  if (q.error) throw Error(q.error)
  if (q.noop) return { tracks: seq.tracks, added: [] }
  if ((q.warning || q.extra.length) && !confirmed) throw Error(q.warning ?? 'missingTarget')
  const groups = new Map<string, string>(),
    shift = q.end - q.start
  const added = 'move' in q.request && q.request.move.copy ? structuredClone(q.placements) : q.placements
  const tracks = [
    ...q.extra.filter((t) => t.kind === 'video').reverse(),
    ...seq.tracks,
    ...q.extra.filter((t) => t.kind === 'audio')
  ].map((t) => {
    const items = added.filter((c) => c.trackId === t.id).sort(byStart)
    if (!items.length && !t.clips.some((c) => q.affected.has(c.id) || q.moving.has(c.id))) return t
    checkTrack(t, t.kind)
    const cuts = items.map((c) => [c.startFrame, endOf(c)] as [number, number])
    const next: Clip[] = []
    for (const c of t.clips) {
      if (q.moving.has(c.id)) continue
      if (!q.affected.has(c.id)) {
        next.push(c)
        continue
      }
      if (q.request.mode === 'insertMode') {
        if (c.startFrame >= q.start) next.push({ ...c, startFrame: c.startFrame + shift })
        else {
          const right = portion(p, c, q.start, endOf(c), true)
          if (c.linkedGroupId) right.linkedGroupId = uniqueGroup(groups, c.linkedGroupId)
          next.push(portion(p, c, c.startFrame, q.start), { ...right, startFrame: q.end })
        }
      } else next.push(...subtract(p, c, cuts, groups))
    }
    return { ...t, clips: verifyLane([...next, ...items], sequenceSettings(p)) }
  })
  return { tracks: cleanLinks(tracks), added }
}
export function changeLinks(seq: Sequence, ids: string[], link: boolean) {
  const selected = new Set(ids),
    all = new Set(expandSelection(seq, ids, true))
  if (!selected.size || (link && selected.size < 2) || ids.some((id) => !all.has(id)))
    throw Error('missingSource')
  const group = crypto.randomUUID()
  return seq.tracks.map((t) => {
    if (!t.clips.some((c) => all.has(c.id))) return t
    if (t.locked) throw Error('trackLocked')
    return {
      ...t,
      clips: t.clips.map((c) =>
        !all.has(c.id)
          ? c
          : { ...c, linkedGroupId: link && selected.has(c.id) ? group : undefined, syncOffset: undefined }
      )
    }
  })
}
