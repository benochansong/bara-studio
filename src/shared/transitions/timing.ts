import { calculateAvailableHandles, clipTime } from '../time/mapping'
import {
  active,
  sequenceSettings,
  type Project,
  type TimelineClip as Clip,
  type TimelineTrack,
  type Sequence
} from '../project'
import { evaluateCameraAtFrame } from '../camera/optics'
import { solve, timings } from '../animation/curves'
import { settings } from './registry'
import type { Recipe, Transition } from './model'
import { clamp } from './range'
export { clamp }
export const end = (c: Clip) => c.startFrame + c.durationFrames
export type Cut = { key: string; track: TimelineTrack; out?: Clip; into?: Clip; frame: number }
export const key = (out: string | null, into: string | null) => JSON.stringify([out, into])
export const keyOf = (t: Transition) => key(t.outgoingClipId, t.incomingClipId)
export const rate = (p: Project) => {
  const r = sequenceSettings(p).frameRate
  return r.num / r.den
}
export function cuts(seq: Sequence, edges = false) {
  const list: Cut[] = []
  for (const track of seq.tracks) {
    if (track.kind !== 'video') continue
    const clips = track.clips
      .filter((c) => c.type === 'image' || c.type === 'video' || c.type === 'text')
      .sort((a, b) => a.startFrame - b.startFrame)
    for (const [i, c] of clips.entries()) {
      const prev = clips[i - 1]
      if (prev && end(prev) === c.startFrame)
        list.push({ key: key(prev.id, c.id), track, out: prev, into: c, frame: c.startFrame })
      if (edges) {
        list.push({ key: key(null, c.id), track, into: c, frame: c.startFrame })
        list.push({ key: key(c.id, null), track, out: c, frame: end(c) })
      }
    }
  }
  return list.sort((a, b) => a.frame - b.frame)
}
export function handles(p: Project, c: Clip, reverse = false) {
  if (c.type === 'image' || c.type === 'text' || c.holdSeconds !== undefined)
    return { head: Infinity, tail: Infinity }
  const a = p.mediaAssets.find((a) => a.id === c.assetId),
    fps = rate(p)
  if (c.remap) {
    const h = calculateAvailableHandles(c, fps, a?.metadata.duration ?? 0)
    return reverse ? { head: h.tail, tail: h.head } : h
  }
  const sr = c.sourceRate ? c.sourceRate.num / c.sourceRate.den : a?.metadata.frameRate || fps
  const start = c.sourceSeconds?.start ?? c.sourceInFrame / sr,
    stop = c.sourceSeconds?.end ?? c.sourceOutFrame / sr
  const step = (c.playbackRate ?? 1) / fps
  const head = Math.max(0, Math.floor(start / step + 1e-6)),
    tail = Math.max(
      0,
      Math.floor(
        ((a?.metadata.duration ?? 0) - Math.max(stop, start + c.durationFrames * step)) / step + 1e-6
      )
    )
  return reverse ? { head: tail, tail: head } : { head, tail }
}
export const length = (n: number, alignment: Recipe['alignment']) => {
  const before = alignment === 'center' ? Math.floor(n / 2) : alignment === 'end' ? n : 0
  return { before, after: n - before }
}
export function measure(p: Project, c: Cut, r: Recipe, others: Transition[] = active(p).transitions ?? []) {
  const align = !c.out ? 'start' : !c.into ? 'end' : r.alignment
  const outgoing = c.out ? handles(p, c.out).tail : Infinity,
    incoming = c.into ? handles(p, c.into).head : Infinity
  let left = c.out?.durationFrames ?? 0,
    right = c.into?.durationFrames ?? 0
  for (const t of others) {
    if (t.trackId !== c.track.id || keyOf(t) === c.key) continue
    if (t.endFrame <= c.frame) left = Math.min(left, c.frame - t.endFrame)
    else if (t.startFrame >= c.frame) right = Math.min(right, t.startFrame - c.frame)
    else left = right = 0
  }
  if (!r.hold) {
    left = Math.min(left, incoming)
    right = Math.min(right, outgoing)
  }
  const max = align === 'center' ? Math.min(left * 2 + 1, right * 2) : align === 'start' ? right : left
  const duration = Math.max(0, Math.min(max, r.durationFrames))
  const { before, after } = length(duration, align)
  return {
    alignment: align,
    outgoing,
    incoming,
    required: length(r.durationFrames, align),
    max,
    duration,
    startFrame: c.frame - before,
    endFrame: c.frame + after
  }
}
export function place(
  p: Project,
  c: Cut,
  r: Recipe,
  others = active(p).transitions ?? [],
  id: string = crypto.randomUUID(),
  by: Transition['createdBy'] = 'manual'
): Transition {
  const m = measure(p, c, r, others)
  if (!m.duration || (!c.out && r.presetId !== 9) || (!c.into && r.presetId !== 10))
    throw Error('transitionRange')
  return {
    ...settings(r),
    id,
    createdBy: by,
    enabled: true,
    locked: false,
    schemaVersion: 1,
    trackId: c.track.id,
    sequenceId: active(p).id,
    outgoingClipId: c.out?.id ?? null,
    incomingClipId: c.into?.id ?? null,
    cutFrame: c.frame,
    alignment: m.alignment,
    startFrame: m.startFrame,
    endFrame: m.endFrame,
    durationFrames: m.duration
  }
}
export function progress(t: Transition, n: number) {
  if (t.durationFrames === 1) return n >= t.cutFrame || !t.incomingClipId ? 1 : 0
  let u = clamp((n - t.startFrame) / (t.durationFrames - 1))
  if (u === 0 || u === 1) return u
  u = u ** (1 / t.parameters.speed)
  const e = t.easing
  if (e === 'smooth') return u * u * (3 - 2 * u)
  if (e === 'linear') return u
  return clamp(solve(u, e === 'custom' || e === 'cubic-bezier' ? t.curve : timings[e]))
}
export function replace(p: Project, list: Transition[], excluded?: string[]) {
  const seq = active(p)
  return {
    ...p,
    sequences: p.sequences.map((s) =>
      s === seq ? { ...s, transitions: list, excludedCuts: excluded ?? s.excludedCuts } : s
    )
  }
}
export function reconcile(p: Project, before?: Sequence) {
  const s = active(p)
  if (!s.transitions?.length && !s.excludedCuts?.length) return p
  const all = cuts(s, true),
    byKey = new Map(all.map((c) => [c.key, c])),
    ids = new Set<string>(),
    result: Transition[] = []
  for (const t of s.transitions ?? []) {
    let c = byKey.get(keyOf(t))
    // If a clip was split, the new right half owns its old outgoing edge.
    if (!c && before) {
      const old = before.tracks.flatMap((t) => t.clips).find((x) => x.id === t.outgoingClipId)
      const left = old && s.tracks.flatMap((t) => t.clips).find((x) => x.id === old.id)
      if (old && left && left.durationFrames < old.durationFrames)
        c = all.find(
          (x) =>
            x.out?.assetId === old.assetId &&
            x.out!.startFrame >= end(left) &&
            x.frame === t.cutFrame &&
            x.track.id === t.trackId &&
            (x.into?.id ?? null) === t.incomingClipId
        )
    }
    if (!c || ids.has(t.id) || result.some((v) => keyOf(v) === c.key)) continue
    try {
      const mapped = place(p, c, t, result, t.id, t.createdBy)
      result.push({ ...mapped, locked: t.locked, enabled: t.enabled })
      ids.add(t.id)
    } catch {
      continue
    }
  }
  return replace(
    p,
    result,
    s.excludedCuts?.filter((k) => byKey.has(k))
  )
}
export function checkLinks(p: Project) {
  const items = active(p).transitions ?? [],
    fixed = active(reconcile(p)).transitions ?? []
  return (
    items.length === fixed.length &&
    items.every((t, i) => {
      const v = fixed[i]
      return (
        t.sequenceId === v.sequenceId &&
        t.startFrame === v.startFrame &&
        t.endFrame === v.endFrame &&
        t.trackId === v.trackId &&
        t.cutFrame === v.cutFrame &&
        t.durationFrames === v.durationFrames &&
        t.alignment === v.alignment
      )
    })
  )
}
export type Side = { transition: Transition; incoming: boolean }
export function byClip(s: Sequence, fps = 30) {
  const clips = new Map(s.tracks.flatMap((t) => t.clips.map((c) => [c.id, c] as const)))
  const map = new Map<string, Side[]>()
  for (const initial of s.transitions ?? []) {
    if (
      !initial.enabled ||
      (initial.outgoingClipId && !clips.get(initial.outgoingClipId)?.enabled) ||
      (initial.incomingClipId && !clips.get(initial.incomingClipId)?.enabled)
    )
      continue
    let t = initial
    if (t.presetId >= 31 && t.presetId <= 38) {
      const cameras = [clips.get(t.outgoingClipId ?? ''), clips.get(t.incomingClipId ?? '')].map((c, i) =>
        c?.camera?.enabled ? evaluateCameraAtFrame(c.camera, i ? 0 : c.durationFrames - 1, fps) : undefined
      )
      const f = t.parameters.focus && cameras.find((v) => v?.focus)?.focus
      const zoom = t.parameters.zoom / Math.max(1, ...cameras.map((v) => v?.zoom ?? 1))
      t = { ...initial, parameters: { ...initial.parameters, zoom, ...(f ? { x: f.x, y: f.y } : {}) } }
    }
    for (const [id, incoming] of [
      [t.outgoingClipId, false],
      [t.incomingClipId, true]
    ] as const)
      if (id) {
        const arr = map.get(id) ?? []
        arr.push({ transition: t, incoming })
        map.set(id, arr)
      }
  }
  return map
}
export function atCut(list: Side[] | undefined, n: number) {
  return list?.find(({ transition: t }) => t.startFrame <= n && n < t.endFrame)
}
export function extended(c: Clip, list: Side[] = []) {
  return {
    start: Math.min(c.startFrame, ...list.map((x) => x.transition.startFrame)),
    end: Math.max(end(c), ...list.map((x) => x.transition.endFrame))
  }
}

export function spans(p: Project, c: Clip, sides: Side[]) {
  const { start, end: until } = extended(c, sides)
  const ranges: { start: number; end: number; clip: Clip; sides: Side[] }[] = []
  const h = handles(p, c)
  const left = Math.max(start, c.startFrame - h.head),
    right = Math.min(until, end(c) + h.tail)
  const r = rate(p),
    sr = c.sourceRate ? c.sourceRate.num / c.sourceRate.den : r
  const offset = c.sourceSeconds?.start ?? c.sourceInFrame / sr
  const hold = (n: number) => ({
    ...c,
    holdSeconds: c.remap
      ? clipTime(c, r, n - c.startFrame)
      : Math.max(0, offset + ((n - c.startFrame) * (c.playbackRate ?? 1)) / r)
  })
  if (start < left) ranges.push({ start, end: left, clip: hold(left), sides })
  ranges.push({ start: left, end: right, clip: c, sides })
  if (right < until) ranges.push({ start: right, end: until, clip: hold(right - 1), sides })
  return ranges
}
export const local = (n: number, start: number, duration: number) => clamp(n - start, 0, duration - 1)
