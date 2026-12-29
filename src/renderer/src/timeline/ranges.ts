import { range, validateTimeMapping } from '../../../shared/time/mapping'
import { rebaseGrades } from '../../../shared/color/curves'
import { sliceMotion } from '../../../shared/animation/commands'
import {
  sequenceSettings,
  type Project,
  type TimelineClip as Clip,
  type TimelineTrack as Track
} from '../../../shared/project'
import { fps, framesToSeconds } from '../features/time'
import { catalog } from './factory'
import { assetRate } from '../preview/provider'

export const endOf = (c: Clip) => c.startFrame + c.durationFrames
export const byStart = (a: Clip, b: Clip) => a.startFrame - b.startFrame
export const kindOf = (c: Clip) => (c.type === 'audio' ? 'audio' : 'video')
export function uniqueGroup(groups: Map<string, string>, key: string) {
  if (!groups.has(key)) groups.set(key, crypto.randomUUID())
  return groups.get(key)!
}
export function bounds(p: Project, c: Clip) {
  const r = sequenceSettings(p).frameRate,
    a = catalog(p).get(c.assetId ?? '')
  const sr = c.sourceRate ?? (a ? assetRate(a, r) : r),
    step = (c.playbackRate ?? 1) / fps(r)
  const start = c.sourceSeconds?.start ?? framesToSeconds(c.sourceInFrame, sr)
  const end = c.sourceSeconds?.end ?? framesToSeconds(c.sourceOutFrame, sr)
  return { sr, step, start, end, limit: a?.metadata.duration ?? end }
}
// start/end are absolute sequence frames before any ripple shift. Preserve exact source endpoints.
export function portion(
  p: Project,
  c: Clip,
  start: number,
  end: number,
  newId = false,
  position = start
): Clip {
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || position < 0 || end <= start)
    throw Error('invalidRange')
  if (c.type === 'audio' && c.audio.edit && !c.remap && start >= c.startFrame && end <= endOf(c)) {
    const k = sequenceSettings(p),
      at = (n: number) => frameToSample(n, k.frameRate, k.sampleRate)
    const b = audioBounds(c, k),
      lo = Math.max(b.start, at(start)),
      hi = Math.min(b.end, at(end))
    if (lo >= hi) throw Error('invalidRange')
    const v = trimAudio(c, k, lo - b.start, hi - b.start, lo + at(position) - at(start))
    if (newId) v.id = crypto.randomUUID()
    return v
  }
  const delta = start - c.startFrame,
    durationFrames = end - start
  const result = {
    ...c,
    id: newId ? crypto.randomUUID() : c.id,
    ...(c.camera
      ? {
          camera: {
            ...c.camera,
            id: newId ? crypto.randomUUID() : c.camera.id,
            offset: c.camera.offset + delta * c.camera.step
          }
        }
      : {}),
    startFrame: position,
    durationFrames,
    ...(c.animation ? { animation: sliceMotion(c.animation, delta, durationFrames, newId) } : {}),
    keyframes: c.keyframes
      .map((k) => ({ ...k, frame: k.frame - delta }))
      .filter((k) => k.frame >= 0 && k.frame < durationFrames)
  }
  if (c.grades) result.grades = rebaseGrades(c.grades, result.id, delta)
  if (c.remap) {
    const r = fps(sequenceSettings(p).frameRate)
    const m = (result.remap = {
      ...c.remap,
      id: newId ? crypto.randomUUID() : c.remap.id,
      offset: c.remap.offset + delta
    })
    if (m.offset < 0) throw Error('sourceLimit')
    validateTimeMapping(m, range(c, r), durationFrames, bounds(p, c).limit)
    if (m.animation === 'source') {
      if (c.animation) result.animation = sliceMotion(c.animation, 0, durationFrames, newId)
      if (c.grades) result.grades = rebaseGrades(c.grades, result.id, 0)
    }
    if (c.camera && result.camera) {
      const policy = m.camera === 'inherit' ? m.animation : m.camera
      result.camera.offset =
        c.camera.offset +
        (policy === 'timeline'
          ? delta
          : policy === 'reverse'
            ? -delta
            : policy === 'fit'
              ? (delta * (m.originalFrames - 1)) / Math.max(1, c.durationFrames - 1)
              : 0) *
          c.camera.step
      if (policy === 'fit') {
        result.camera.step = (c.camera.step * (m.originalFrames - 1)) / Math.max(1, c.durationFrames - 1)
        m.camera = 'timeline'
      }
    }
    return result
  }
  if (c.holdMode === 'insert') return result
  if (c.type === 'text' && result.type === 'text' && c.text.design) {
    const d = c.text.design
    result.text = {
      ...c.text,
      design: { ...d, length: d.length ?? c.durationFrames, offset: Math.max(0, (d.offset ?? 0) + delta) }
    }
  }
  if (c.type === 'text' && result.type === 'text' && c.text.motionGraphic) {
    const doc = c.text.motionGraphic
    result.text = {
      ...result.text,
      motionGraphic: {
        ...doc,
        originalDuration: doc.originalDuration ?? doc.endFrame - doc.startFrame,
        startFrame: position,
        endFrame: position + durationFrames,
        offset: Math.max(0, doc.offset + delta)
      }
    }
  }
  if (c.type === 'image' || c.type === 'text')
    return { ...result, sourceInFrame: 0, sourceOutFrame: durationFrames, sourceSeconds: undefined }
  const b = bounds(p, c)
  const from = Math.max(0, b.start + delta * b.step)
  const to = end === endOf(c) ? b.end : Math.min(b.limit, b.start + (end - c.startFrame) * b.step)
  if (
    b.start + delta * b.step < -1e-7 ||
    to <= from ||
    (end > endOf(c) && b.start + (end - c.startFrame - 1) * b.step >= b.limit - 1e-9)
  )
    throw Error('invalidRange')
  const first = Math.floor(from * fps(b.sr) + 1e-7)
  return {
    ...result,
    sourceRate: b.sr,
    sourceSeconds: { start: from, end: to },
    sourceInFrame: first,
    sourceOutFrame: Math.max(first + 1, Math.ceil(to * fps(b.sr) - 1e-7))
  }
}
export function fitTitle(c: Clip): Clip {
  if (c.type !== 'text' || !c.text.design?.retime) return c
  const d = c.text.design
  return { ...c, text: { ...c.text, design: { ...d, offset: undefined, length: undefined } } }
}
export function subtract(p: Project, c: Clip, cuts: [number, number][], groups: Map<string, string>) {
  const result: Clip[] = []
  let x = c.startFrame
  function add(end: number) {
    if (x >= end) return
    const part = portion(p, c, x, end, result.length > 0)
    if (c.linkedGroupId && x !== c.startFrame)
      part.linkedGroupId = uniqueGroup(groups, c.linkedGroupId + ':' + x)
    result.push(part)
  }
  for (const [start, end] of cuts) {
    if (start >= endOf(c) || end <= x) continue
    add(start)
    x = Math.max(x, end)
  }
  add(endOf(c))
  return result
}
export function cleanLinks(tracks: Track[]) {
  const counts = new Map<string, number>()
  for (const t of tracks)
    for (const c of t.clips)
      if (c.linkedGroupId) counts.set(c.linkedGroupId, (counts.get(c.linkedGroupId) ?? 0) + 1)
  const orphan = (c: Clip) => !!c.linkedGroupId && counts.get(c.linkedGroupId) === 1
  return tracks.map((t) => {
    if (!t.clips.some(orphan)) return t
    if (t.locked) throw Error('trackLocked')
    return {
      ...t,
      clips: t.clips.map((c) => (orphan(c) ? { ...c, linkedGroupId: undefined, syncOffset: undefined } : c))
    }
  })
}
import { frameToSample } from '../../../shared/audio/clock'
import { allowedOverlap, trim as trimAudio } from '../../../shared/audio/edit'
import { bounds as audioBounds, type Clock } from '../../../shared/audio/clock'
export function verifyLane(clips: Clip[], clock?: Clock) {
  const ordered = [...clips].sort((a, b) =>
    clock && a.type === 'audio' && b.type === 'audio'
      ? audioBounds(a, clock).start - audioBounds(b, clock).start
      : byStart(a, b)
  )
  for (let i = 0; i < ordered.length; i++) {
    const c = ordered[i]
    if (c.startFrame < 0 || c.durationFrames < 1 || !Number.isSafeInteger(endOf(c)) || endOf(c) > 1e9)
      throw Error('invalidRange')
    const prev = ordered[i - 1]
    if (clock && c.type === 'audio' && !audioBounds(c, clock).length) throw Error('invalidRange')
    if (
      i &&
      endOf(prev) > c.startFrame &&
      !(clock && prev.type === 'audio' && c.type === 'audio' && allowedOverlap(prev, c, clock))
    )
      throw Error('clipOverlap')
  }
  return ordered
}
