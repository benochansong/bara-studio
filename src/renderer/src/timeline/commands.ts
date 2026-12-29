import { reconcile, cuts, key as transitionKey } from '../../../shared/transitions/timing'
import { rebaseGrades } from '../../../shared/color/curves'
import { cloneMotion } from '../../../shared/animation/commands'
import {
  active,
  contentLength,
  projectSchema,
  sequenceSettings,
  type Project,
  type ProjectSettings,
  type TimelineClip as Clip,
  type TimelineTrack as Track,
  type Sequence,
  type Marker,
  type WorkArea,
  type Transform
} from '../../../shared/project'
import { planEdit, type Edit } from './editing'
import { applyPlacementPlan, changeLinks, type PlacementPlan } from './placement'
import type { Key } from '../i18n'
import { fps } from '../features/time'
import { makeTrack, place, type Placement } from './factory'
export { makeTrack, colors, overlaps, checkTrack, type Placement } from './factory'
type TrackPatch = Partial<Omit<Track, 'id' | 'clips' | 'kind'>>
export type Command =
  | { type: 'edit'; op: Edit; confirmed?: boolean; offline?: string[]; sequenceId: string }
  | { type: 'placement'; plan: PlacementPlan; confirmed?: boolean }
  | { type: 'link'; ids: string[]; link: boolean }
  | { type: 'create'; name: string; settings: ProjectSettings; video: number; audio: number }
  | { type: 'sequence'; name: string; settings: ProjectSettings }
  | { type: 'duplicate' | 'removeSequence' }
  | {
      type: 'addTracks'
      kind: Track['kind']
      count: number
      at: 'above' | 'below' | 'firstTrack' | 'lastTrack'
      id?: string
    }
  | { type: 'track'; id: string; patch: TrackPatch }
  | { type: 'moveUp' | 'moveDown' | 'duplicateTrack' | 'deleteTrack'; id: string }
  | { type: 'place'; input: Placement }
  | { type: 'enabled'; ids: string[]; enabled: boolean }
  | { type: 'transform'; id: string; values: Partial<Transform> }
  | { type: 'marker'; value: Marker }
  | { type: 'removeMarker'; id?: string }
  | { type: 'work'; area?: WorkArea }
const uuid = () => crypto.randomUUID()
export function makeSequence(name: string, settings: ProjectSettings, v: number, a: number): Sequence {
  if (
    !name.trim() ||
    ![v, a].every((n) => Number.isInteger(n) && n >= 0 && n <= 500) ||
    v + a === 0 ||
    settings.width * settings.height > 64000000
  )
    throw Error('badSequence')
  const now = new Date().toISOString()
  return {
    id: uuid(),
    name: name.trim(),
    settings,
    createdAt: now,
    updatedAt: now,
    markers: [],
    tracks: [
      ...Array.from({ length: v }, (_, i) => makeTrack('video', v - i - 1)),
      ...Array.from({ length: a }, (_, i) => makeTrack('audio', i))
    ]
  }
}
function cloneTrack(track: Track, links?: Map<string, string>) {
  const copy = structuredClone(track)
  copy.id = uuid()
  for (const c of copy.clips) {
    c.id = uuid()
    if (c.camera) c.camera.id = uuid()
    if (c.grades) c.grades = rebaseGrades(c.grades, c.id)
    if (c.animation) c.animation = cloneMotion(c.animation)
    c.trackId = copy.id
    if (c.holdTrackIds && !links) c.holdTrackIds = [copy.id]
    if (c.linkedGroupId && links) {
      if (!links.has(c.linkedGroupId)) links.set(c.linkedGroupId, uuid())
      c.linkedGroupId = links.get(c.linkedGroupId)
    } else delete c.linkedGroupId
  }
  return copy
}
function duplicateCuts(seq: Sequence, from: Track[], to: Track[], sequenceId: string) {
  const trackIds = new Map(from.map((t, i) => [t.id, to[i].id]))
  const clipIds = new Map(from.flatMap((t, i) => t.clips.map((c, j) => [c.id, to[i].clips[j].id] as const)))
  const map = (old: string | null) => (old ? (clipIds.get(old) ?? null) : null)
  const transitions = seq.transitions
    ?.filter((t) => trackIds.has(t.trackId))
    .map((t) => ({
      ...structuredClone(t),
      id: uuid(),
      sequenceId,
      trackId: trackIds.get(t.trackId)!,
      incomingClipId: map(t.incomingClipId),
      outgoingClipId: map(t.outgoingClipId)
    }))
  const excludedCuts = seq.excludedCuts?.length
    ? cuts({ ...seq, tracks: from }, true)
        .filter((c) => seq.excludedCuts!.includes(c.key))
        .map((c) => transitionKey(map(c.out?.id ?? null), map(c.into?.id ?? null)))
    : seq.excludedCuts
  return {
    ...(transitions?.length ? { transitions } : {}),
    ...(excludedCuts?.length ? { excludedCuts } : {})
  }
}
export function cloneSequence(seq: Sequence): Sequence {
  const now = new Date().toISOString(),
    links = new Map<string, string>()
  const tracks = seq.tracks.map((t) => cloneTrack(t, links))
  const trackIds = new Map(seq.tracks.map((t, i) => [t.id, tracks[i].id]))
  for (const t of tracks)
    for (const c of t.clips)
      if (c.holdTrackIds) c.holdTrackIds = c.holdTrackIds.map((id) => trackIds.get(id) ?? t.id)
  const id = uuid()
  const refs = new Map(
    seq.tracks.flatMap((t, i) => t.clips.map((c, j) => [c.id, tracks[i].clips[j].id] as const))
  )
  for (const t of tracks)
    for (const c of t.clips)
      if (c.type === 'text' && c.text.motionGraphic) {
        const g = c.text.motionGraphic
        c.text = {
          ...c.text,
          motionGraphic: { ...g, sequenceId: id, clipId: refs.get(g.clipId) ?? g.clipId }
        }
      }
  const mapped = duplicateCuts(seq, seq.tracks, tracks, id)
  const cutsById = new Map(seq.transitions?.map((t, i) => [t.id, mapped.transitions?.[i]?.id]))
  return {
    ...structuredClone(seq),
    angles: seq.angles
      ? {
          program: trackIds.get(seq.angles.program)!,
          master: trackIds.get(seq.angles.master)!,
          sources: seq.angles.sources.map((id) => trackIds.get(id)!)
        }
      : undefined,
    instances: seq.instances?.map((i) => ({
      ...i,
      id: uuid(),
      tracks: i.tracks.map((t) => trackIds.get(t)!),
      transitions: i.transitions.map((t) => cutsById.get(t)).filter((k) => k !== undefined)
    })),
    groups: seq.groups?.map((g) => ({ ...g, tracks: g.tracks.map((t) => trackIds.get(t)!).filter(Boolean) })),
    ...mapped,
    ...(seq.captions
      ? {
          captions: {
            ...seq.captions,
            tracks: seq.captions.tracks.map((t) => ({
              ...t,
              sequenceId: id,
              cues: t.cues.map((c) => ({ ...c, audioId: undefined }))
            }))
          }
        }
      : {}),
    id,
    name: seq.name.slice(0, 248) + ' (2)',
    createdAt: now,
    updatedAt: now,
    tracks,
    markers: seq.markers.map((m) => ({ ...m, id: uuid() }))
  }
}
export function applyCommand(p: Project, command: Command) {
  const before = active(p),
    now = new Date().toISOString(),
    c = command
  let s: Sequence = { ...before, updatedAt: now, tracks: [...before.tracks] },
    sequences = p.sequences,
    added: Clip[] = []
  const tracks = s.tracks
  let focus: string[] | undefined
  switch (c.type) {
    case 'edit': {
      if (before.id !== c.sequenceId) throw Error('invalidDrop')
      const draft = planEdit(p, c.op, c.offline)
      if (!draft.changed) return { before: p, command, project: p, added }
      if (draft.warnings.length && !c.confirmed) throw Error('confirmMultiple')
      s.tracks = draft.tracks
      focus = draft.focus
      break
    }
    case 'create':
    case 'duplicate':
      s = c.type === 'create' ? makeSequence(c.name, c.settings, c.video, c.audio) : cloneSequence(before)
      sequences = [...sequences, s]
      break
    case 'sequence':
      if (!c.name.trim() || c.settings.width * c.settings.height > 64000000) throw Error('badSequence')
      if (
        (contentLength(s) || s.markers.length) &&
        fps(c.settings.frameRate) !== fps(sequenceSettings(p).frameRate)
      )
        throw Error('rateHint')
      s.name = c.name.trim()
      s.settings = c.settings
      break
    case 'removeSequence':
      if (sequences.some((s) => s.instances?.some((i) => i.source === before.id)))
        throw Error('sequenceInUse')
      sequences = sequences.filter((a) => a !== before)
      if (!sequences.length) sequences = [makeSequence('Sequence 01', p.settings, 4, 4)]
      s = sequences[0]
      break
    case 'addTracks': {
      if (!Number.isInteger(c.count) || c.count < 1 || tracks.length + c.count > 1000)
        throw Error('badSequence')
      const group = tracks.filter((t) => t.kind === c.kind)
      const top = c.kind === 'video' ? 0 : tracks.length - group.length
      const index = tracks.findIndex((t) => t.id === c.id && t.kind === c.kind)
      const at =
        c.at === 'firstTrack'
          ? top
          : c.at === 'lastTrack'
            ? top + group.length
            : index < 0
              ? -1
              : index + Number(c.at === 'below')
      if (at < 0) throw Error('missingTarget')
      tracks.splice(at, 0, ...Array.from({ length: c.count }, (_, i) => makeTrack(c.kind, group.length + i)))
      break
    }
    case 'track':
    case 'moveUp':
    case 'moveDown':
    case 'duplicateTrack':
    case 'deleteTrack': {
      const i = tracks.findIndex((t) => t.id === c.id),
        t = tracks[i]
      if (!t) throw Error('missingTarget')
      if (
        t.locked &&
        (c.type !== 'track' ||
          Object.keys(c.patch).some(
            (k) => !['locked', 'syncLock', 'visible', 'muted', 'solo', 'pan', 'volume'].includes(k)
          ))
      )
        throw Error('trackLocked')
      if (c.type === 'track') {
        if (c.patch.name !== undefined && !c.patch.name.trim()) throw Error('badSequence')
        tracks[i] = { ...t, ...c.patch }
      } else if (c.type === 'deleteTrack') {
        const groups = new Set(t.clips.map((c) => c.linkedGroupId).filter(Boolean))
        tracks.splice(i, 1)
        s.tracks = tracks.map((other) => {
          if (!other.clips.some((a) => groups.has(a.linkedGroupId))) return other
          if (other.locked) throw Error('trackLocked')
          return {
            ...other,
            clips: other.clips.map((a) =>
              groups.has(a.linkedGroupId) ? { ...a, linkedGroupId: undefined } : a
            )
          }
        })
      } else if (c.type === 'duplicateTrack') {
        const next = cloneTrack(t)
        const copy = duplicateCuts(s, [t], [next], s.id)
        if (copy.transitions) s.transitions = [...(s.transitions ?? []), ...copy.transitions]
        if (copy.excludedCuts) s.excludedCuts = [...(s.excludedCuts ?? []), ...copy.excludedCuts]
        tracks.splice(i + 1, 0, next)
      } else {
        const j = i + (c.type === 'moveUp' ? -1 : 1)
        if (tracks[j]?.kind !== t.kind) throw Error('missingTarget')
        if (tracks[j].locked) throw Error('trackLocked')
        tracks[i] = tracks[j]
        tracks[j] = t
      }
      break
    }
    case 'link':
      s.tracks = changeLinks(before, c.ids, c.link)
      break
    case 'placement': {
      const result = applyPlacementPlan(p, c.plan, c.confirmed)
      if (result.tracks === before.tracks) return { before: p, command, project: p, added: [] as Clip[] }
      s.tracks = result.tracks
      added = result.added
      break
    }
    case 'place': {
      added = place(p, c.input)
      s.tracks = tracks.map((t) => {
        const items = added.filter((a) => a.trackId === t.id)
        return items.length
          ? { ...t, clips: [...t.clips, ...items].sort((a, b) => a.startFrame - b.startFrame) }
          : t
      })
      break
    }
    case 'enabled':
    case 'transform': {
      const ids = new Set(c.type === 'enabled' ? c.ids : [c.id])
      if (!ids.size) throw Error('missingSource')
      s.tracks = tracks.map((t) => {
        if (!t.clips.some((a) => ids.has(a.id))) return t
        if (t.locked) throw Error('trackLocked')
        return {
          ...t,
          clips: t.clips.map((a) => {
            if (!ids.delete(a.id)) return a
            return c.type === 'enabled'
              ? { ...a, enabled: c.enabled }
              : { ...a, transform: { ...a.transform, ...c.values } }
          })
        }
      })
      if (ids.size) throw Error('missingSource')
      break
    }
    case 'marker':
      s.markers = [...s.markers.filter((m) => m.id !== c.value.id), c.value].sort((a, b) => a.frame - b.frame)
      break
    case 'removeMarker':
      s.markers = c.id ? s.markers.filter((m) => m.id !== c.id) : []
      break
    case 'work':
      if (
        c.area &&
        (!contentLength(s) ||
          c.area.startFrame >= c.area.endFrameExclusive ||
          c.area.startFrame < 0 ||
          c.area.endFrameExclusive > contentLength(s))
      )
        throw Error('invalidRange')
      s.workArea = c.area
      break
  }
  if (s.id === before.id) {
    const frozen = before.tracks.flatMap((t) =>
      t.clips.filter((c) => c.type === 'text' && (c.text.design?.locked || c.text.motionGraphic?.locked))
    )
    if (frozen.length) {
      const lookup = new Map(s.tracks.flatMap((t) => t.clips.map((c) => [c.id, c] as const)))
      if (
        frozen.some((c) => c !== lookup.get(c.id) && JSON.stringify(c) !== JSON.stringify(lookup.get(c.id)))
      )
        throw Error('trackLocked')
    }
  }
  const n = contentLength(s)
  if (s.workArea && s.workArea.endFrameExclusive > n)
    s = {
      ...s,
      workArea: n
        ? { ...s.workArea, startFrame: Math.min(n - 1, s.workArea.startFrame), endFrameExclusive: n }
        : undefined
    }
  const next = reconcile(
    {
      ...p,
      activeSequenceId: s.id,
      sequences: sequences.map((x) => (x.id === s.id ? s : x)),
      updatedAt: now
    },
    before
  )
  if (!projectSchema.safeParse(next).success) throw Error('badSequence')
  const affected = s.tracks.filter((t) => !before.tracks.includes(t)).map((t) => t.id)
  const prior = new Map(before.tracks.flatMap((t) => t.clips.map((c) => [c.id, c] as const)))
  const after = new Map(s.tracks.flatMap((t) => t.clips.map((c) => [c.id, c] as const)))
  const transaction = {
    id: uuid(),
    time: now,
    sequenceId: s.id,
    type: c.type === 'edit' ? c.op.kind : c.type,
    affected: [
      ...affected,
      ...before.tracks.filter((t) => !s.tracks.some((v) => v.id === t.id)).map((t) => t.id)
    ],
    removed: Array.from(prior.keys()).filter((id) => !after.has(id)),
    created: Array.from(after.keys()).filter((id) => !prior.has(id)),
    changed: Array.from(after.values())
      .filter((c) => prior.get(c.id) !== c)
      .map((c) => c.id),
    valid: true
  }
  return { before: p, command, project: next, added, focus, transaction }
}
export function issue(error: unknown): Key {
  const keys = [
    'sequenceInUse',
    'badSequence',
    'trackLocked',
    'missingTarget',
    'clipOverlap',
    'missingSource',
    'invalidRange',
    'invalidDrop',
    'incompatibleTrack',
    'linkedConflict',
    'replaceWarning',
    'unlinkWarning',
    'speedLimit',
    'sourceLimit',
    'adjacentRequired',
    'minimumClip',
    'noGap',
    'noSlip',
    'confirmMultiple',
    'holdError',
    'rateHint'
  ] as const
  return keys.find((k) => error instanceof Error && error.message === k) ?? 'badSequence'
}
