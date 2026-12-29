import { clipTime } from '../../../shared/time/mapping'
import { fitTitle } from './ranges'
import { speedMotion } from '../../../shared/animation/commands'
import {
  active,
  sequenceSettings,
  contentLength,
  type Project,
  type TimelineClip as Clip
} from '../../../shared/project'
import { fps } from '../features/time'
import { indexFor } from './placement'
import { bounds, endOf, portion, uniqueGroup, verifyLane, cleanLinks } from './ranges'
import { trimPreview, handles, type Adjustment } from './trim'
import {
  sliceTimeline,
  syncScope,
  replaceOnTracks,
  union,
  gaps,
  type Span,
  type Replacements
} from './ripple'
import type { Key } from '../i18n'

export type Edit =
  | Adjustment
  | { kind: 'split'; ids: string[]; frame: number; linked: boolean }
  | { kind: 'remove'; ids: string[]; ripple: boolean; linked: boolean }
  | { kind: 'lift' | 'extract'; tracks: string[]; range: Span }
  | { kind: 'closeGap'; track?: string; frame?: number }
  | {
      kind: 'duration'
      id: string
      frames: number
      speed?: number
      ripple: boolean
      linked: boolean
      pitch?: boolean
      stretch?: boolean
    }
  | {
      kind: 'hold'
      id: string
      frame: number
      frames: number
      replace: boolean
      audio: 'silence' | 'keepAudio' | 'syncRipple'
    }
  | { kind: 'removeHold'; id: string }
  | { kind: 'properties'; id: string; name: string; color?: string }
  | { kind: 'sync'; tracks: string[]; enabled: boolean }
export function planEdit(p: Project, op: Edit, offline: string[] = []) {
  const seq = active(p),
    index = indexFor(seq),
    changes: Replacements = new Map(),
    added: Clip[] = [],
    warnings = new Set<Key>()
  let spans: Span[] = [],
    focus: string[] = [],
    delta = 0
  const groups = new Map<string, string>()
  const get = (id: string) => {
    const c = index.clips.get(id)
    if (!c) throw Error('missingSource')
    return c
  }
  function members(ids: string[], linked = true) {
    const result = new Set<Clip>()
    for (const id of ids) {
      const c = get(id)
      result.add(c)
      if (linked && c.linkedGroupId) {
        const members = index.groups.get(c.linkedGroupId)!
        if (members.length < 2) throw Error('linkedConflict')
        for (const m of members) result.add(m)
      }
    }
    return Array.from(result)
  }
  const idsFor = (items: Clip[]) => new Set(items.map((c) => c.trackId))
  function ripple(shift: number, at: number, targets: Set<string>, sync = true) {
    if (!shift) return
    spans = [[Math.min(at, at + shift), Math.max(at, at + shift)]]
    const extra = sliceTimeline(
      p,
      changes,
      sync ? syncScope(seq, targets) : targets,
      spans,
      true,
      Math.max(0, shift)
    )
    if (extra.size) warnings.add('extraRemoval')
  }
  function split(c: Clip, f: number) {
    if (f <= c.startFrame || f >= endOf(c)) throw Error('linkedConflict')
    const right = portion(p, c, f, endOf(c), true)
    if (c.linkedGroupId) right.linkedGroupId = uniqueGroup(groups, c.linkedGroupId)
    changes.set(c.id, [portion(p, c, c.startFrame, f), right])
    focus.push(right.id)
  }
  const targeted = new Set<string>()
  if ('tracks' in op) {
    for (const id of op.tracks) {
      if (!seq.tracks.some((t) => t.id === id)) throw Error('missingTarget')
      targeted.add(id)
    }
    if (!targeted.size) throw Error('missingTarget')
  }
  switch (op.kind) {
    case 'split': {
      if (!Number.isSafeInteger(op.frame)) throw Error('invalidRange')
      const ids = op.ids.filter((id) => {
        const c = get(id)
        return c.startFrame < op.frame && op.frame < endOf(c)
      })
      for (const c of members(ids, op.linked)) split(c, op.frame)
      break
    }
    case 'trim':
    case 'ripple':
    case 'slide':
    case 'slip':
    case 'roll': {
      const q = trimPreview(p, op)
      delta = q.delta
      if (!delta) break
      for (const [id, c] of q.changes) changes.set(id, [c])
      focus = op.points.map((a) => a.id)
      if (op.kind === 'ripple') {
        const start = op.points[0].edge === 'start'
        ripple(
          start ? -delta : delta,
          start ? q.pivot + Math.max(0, delta) : q.pivot,
          idsFor(Array.from(q.changes.values()))
        )
      }
      break
    }
    case 'remove': {
      const chosen = members(op.ids, op.linked)
      for (const c of chosen) changes.set(c.id, [])
      spans = union(chosen.map((c) => [c.startFrame, endOf(c)]))
      if (chosen.length > 1) warnings.add('confirmMultiple')
      if (op.ripple && sliceTimeline(p, changes, syncScope(seq, idsFor(chosen)), spans, true).size)
        warnings.add('extraRemoval')
      break
    }
    case 'lift':
    case 'extract': {
      spans = union([op.range])
      if (op.range[1] > contentLength(seq)) throw Error('invalidRange')
      const close = op.kind === 'extract'
      const affected = sliceTimeline(p, changes, close ? syncScope(seq, targeted) : targeted, spans, close)
      if (affected.size > 1) warnings.add('confirmMultiple')
      if (Array.from(affected).some((id) => !targeted.has(get(id).trackId))) warnings.add('extraRemoval')
      break
    }
    case 'closeGap': {
      if (op.track && !seq.tracks.some((t) => t.id === op.track)) throw Error('missingTarget')
      spans = gaps(seq, op.track).filter(
        ([a, b]) => op.frame === undefined || (a <= op.frame && op.frame < b)
      )
      if (!spans.length) throw Error('noGap')
      if (op.frame === undefined) warnings.add('closeAllGaps')
      const scope = new Set(op.track ? [op.track] : seq.tracks.map((t) => t.id))
      if (op.track)
        for (const t of seq.tracks)
          if (t.id === op.track)
            for (const c of t.clips) {
              if (!c.linkedGroupId || c.startFrame < spans[0][1]) continue
              for (const m of index.groups.get(c.linkedGroupId)!) scope.add(m.trackId)
            }
      if (sliceTimeline(p, changes, scope, spans, true).size) throw Error('linkedConflict')
      break
    }
    case 'duration': {
      const c = get(op.id),
        all = members([op.id], op.linked)
      if (!Number.isSafeInteger(op.frames) || op.frames < 1) throw Error('minimumClip')
      delta = op.frames - c.durationFrames
      if (op.speed !== undefined && (!Number.isFinite(op.speed) || op.speed < 0.25 || op.speed > 4))
        throw Error('speedLimit')
      for (const m of all) {
        if (m.durationFrames !== c.durationFrames || m.startFrame !== c.startFrame)
          throw Error('linkedConflict')
        if (m.remap && op.speed !== undefined) throw Error('speedLimit')
        let item: Clip
        if (op.speed !== undefined) {
          if (m.type === 'image' || m.type === 'text' || m.holdSeconds !== undefined)
            throw Error('speedLimit')
          const b = bounds(p, m),
            exact = ((b.end - b.start) * fps(sequenceSettings(p).frameRate)) / op.speed
          if (Math.max(1, Math.round(exact)) !== op.frames) throw Error('speedLimit')
          if (!delta && op.speed === (m.playbackRate ?? 1) && op.pitch === m.preservePitch) continue
          item = {
            ...m,
            playbackRate: op.speed,
            preservePitch: op.pitch,
            durationFrames: op.frames,
            ...(m.camera && op.stretch
              ? {
                  camera: {
                    ...m.camera,
                    step: (m.camera.step * (m.durationFrames - 1)) / Math.max(1, op.frames - 1)
                  }
                }
              : {}),
            ...(m.animation
              ? { animation: speedMotion(m.animation, m.durationFrames, op.frames, op.stretch) }
              : {}),
            keyframes: m.keyframes.map((k) => ({
              ...k,
              frame: Math.min(op.frames - 1, Math.round((k.frame * op.frames) / m.durationFrames))
            }))
          }
        } else {
          if (!delta) continue
          if (delta > handles(p, m).right) throw Error('sourceLimit')
          item = fitTitle(portion(p, m, m.startFrame, m.startFrame + op.frames))
        }
        if (m.linkedGroupId && !op.linked) warnings.add('syncWarning')
        changes.set(m.id, [item])
      }
      if (op.ripple)
        ripple(delta, endOf(c), c.holdTrackIds ? new Set(c.holdTrackIds) : idsFor(all), !c.holdTrackIds)
      focus = [op.id]
      break
    }
    case 'hold': {
      const c = get(op.id),
        at = op.frame,
        n = op.frames
      if (
        c.type !== 'video' ||
        c.holdSeconds !== undefined ||
        !Number.isSafeInteger(n) ||
        n < 1 ||
        !Number.isSafeInteger(at) ||
        at < c.startFrame ||
        at >= endOf(c) ||
        (op.replace && at + n > endOf(c))
      )
        throw Error('invalidRange')
      const b = bounds(p, c),
        time = clipTime(c, fps(sequenceSettings(p).frameRate), at - c.startFrame)
      if (time >= b.limit) throw Error('sourceLimit')
      const all = members([c.id], op.audio !== 'keepAudio')
      if (op.audio === 'keepAudio') warnings.add('syncWarning')
      const held = {
        ...portion(p, c, at, at + 1, true),
        remap: undefined,
        holdSeconds: time,
        holdMode: 'insert' as const,
        ...(c.camera
          ? {
              camera: {
                ...c.camera,
                id: crypto.randomUUID(),
                step: 0,
                offset: c.camera.offset + (at - c.startFrame) * c.camera.step
              }
            }
          : {}),
        holdTrackIds: Array.from(op.audio === 'syncRipple' ? syncScope(seq, idsFor(all)) : idsFor(all)),
        durationFrames: n,
        linkedGroupId: undefined,
        syncOffset: undefined
      }
      if (!op.replace) {
        added.push(held)
        focus = [held.id]
        ripple(n, at, idsFor(all), op.audio === 'syncRipple')
      } else {
        const group = crypto.randomUUID()
        for (const m of all) {
          if (at < m.startFrame || at + n > endOf(m)) throw Error('linkedConflict')
          const parts: Clip[] = []
          if (at > m.startFrame) parts.push(portion(p, m, m.startFrame, at))
          const mid = portion(p, m, at, at + n, !!parts.length)
          mid.remap = undefined
          mid.holdSeconds = clipTime(m, fps(sequenceSettings(p).frameRate), at - m.startFrame)
          mid.holdMode = 'replace'
          mid.linkedGroupId = all.length > 1 ? group : undefined
          parts.push(mid)
          if (m === c) focus = [mid.id]
          if (at + n < endOf(m)) {
            const last = portion(p, m, at + n, endOf(m), true)
            last.linkedGroupId = all.length > 1 ? uniqueGroup(groups, 'tail') : undefined
            parts.push(last)
          }
          changes.set(m.id, parts)
        }
        spans = [[at, at + n]]
      }
      break
    }
    case 'removeHold': {
      const c = get(op.id)
      if (c.holdMode === 'replace') {
        for (const a of members([c.id]))
          changes.set(a.id, [{ ...a, holdMode: undefined, holdSeconds: undefined }])
        focus = [c.id]
      } else if (c.holdMode === 'insert') {
        changes.set(c.id, [])
        const scope = new Set(c.holdTrackIds ?? [c.trackId])
        scope.add(c.trackId)
        ripple(-c.durationFrames, endOf(c), scope, false)
      } else throw Error('invalidRange')
      break
    }
    case 'properties': {
      const c = get(op.id)
      if (!op.name.trim()) throw Error('invalidRange')
      if (c.name !== op.name.trim() || c.labelColor !== op.color)
        changes.set(c.id, [{ ...c, name: op.name.trim(), labelColor: op.color }])
      focus = [c.id]
      break
    }
    case 'sync':
      break
  }
  const pending = new Set(offline)
  for (const id of changes.keys()) {
    const c = get(id)
    if (c.assetId && pending.has(c.assetId) && op.kind !== 'remove' && op.kind !== 'properties')
      throw Error('missingSource')
    if (!c.linkedGroupId) continue
    for (const m of index.groups.get(c.linkedGroupId)!) {
      if (changes.has(m.id)) continue
      if (op.kind === 'properties') continue
      if (
        (op.kind === 'hold' && op.audio === 'keepAudio') ||
        ('linked' in op && !op.linked) ||
        op.kind === 'lift'
      )
        warnings.add('syncWarning')
      else throw Error('linkedConflict')
    }
  }
  let tracks = seq.tracks
  if (op.kind === 'sync') {
    if (tracks.some((t) => targeted.has(t.id) && (t.syncLock !== false) !== op.enabled))
      tracks = tracks.map((t) => (targeted.has(t.id) ? { ...t, syncLock: op.enabled } : t))
  } else if (changes.size || added.length) {
    tracks = cleanLinks(
      replaceOnTracks(seq.tracks, changes, added).map((t, i) =>
        t === seq.tracks[i] ? t : { ...t, clips: verifyLane(t.clips, sequenceSettings(p)) }
      )
    )
  }
  return {
    tracks,
    changes,
    spans,
    delta,
    focus,
    warnings: Array.from(warnings),
    changed: tracks !== seq.tracks
  }
}
export type EditPlan = ReturnType<typeof planEdit>
