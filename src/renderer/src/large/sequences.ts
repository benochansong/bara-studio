import {
  active,
  contentLength,
  sequenceSettings,
  type Project,
  type Sequence,
  type TimelineClip
} from '../../../shared/project'
import { emptyBook } from '../../../shared/subtitles/model'
import { cloneSequence } from '../timeline/commands'
import { verifyLane } from '../timeline/ranges'
type Instance = NonNullable<Sequence['instances']>[number]
const uid = () => crypto.randomUUID()
const check = (ok: unknown) => {
  if (!ok) throw Error('badSequence')
}
function remove(s: Sequence, i: Instance, keep = false): Sequence {
  const owner = new Set(i.tracks)
  const tracks = keep
    ? s.tracks.map((t) => (owner.has(t.id) ? { ...t, locked: false } : t))
    : s.tracks.filter((t) => !owner.has(t.id))
  const cc = s.captions?.tracks
    .filter((t) => keep || !i.captions.includes(t.id))
    .map((t) => (keep && i.captions.includes(t.id) ? { ...t, locked: false } : t))
  const captions = s.captions && cc?.length ? { ...s.captions, tracks: cc } : undefined
  return {
    ...s,
    tracks,
    captions,
    instances: s.instances?.filter((x) => x !== i),
    transitions: keep ? s.transitions : s.transitions?.filter((t) => !i.transitions.includes(t.id))
  }
}
function insert(
  s: Sequence,
  sub: Sequence,
  p: Project,
  at: number,
  compound: boolean,
  old?: Instance
): Sequence {
  check(sub.id !== s.id && contentLength(sub) > 0 && Number.isInteger(at) && at >= 0)
  const from = sub.settings ?? p.settings,
    to = s.settings ?? p.settings
  const ratio = (to.frameRate.num * from.frameRate.den) / (to.frameRate.den * from.frameRate.num)
  const time = (f: number) => at + Math.round(f * ratio)
  check(
    !sub.angles && !sub.mixer && !sub.mastering && !sub.adjustments?.length && !sub.autoMix?.config.enabled
  )
  check(from.width === to.width && from.height === to.height && from.sampleRate === to.sampleRate)
  check(
    sub.tracks.every(
      (t) =>
        !t.automation?.length &&
        !t.strip &&
        !t.solo &&
        t.clips.every((c) => !(c.type === 'audio' && c.audio.edit))
    )
  )
  if (ratio !== 1)
    check(
      !sub.transitions?.length &&
        sub.tracks.every((t) =>
          t.clips.every(
            (c) =>
              !c.animation && !c.camera && !c.grades && !c.remap && !c.keyframes.length && c.type !== 'text'
          )
        )
    )
  const used = sub.tracks.filter((t) => t.clips.length)
  check(used.length + s.tracks.length <= 1000)
  const source = cloneSequence({ ...sub, tracks: used, instances: undefined })
  const tracks = source.tracks.map((t) => ({
    ...t,
    locked: true,
    name: (sub.name + ' · ' + t.name).slice(0, 255),
    clips: t.clips.map((c): TimelineClip => {
      const startFrame = time(c.startFrame),
        durationFrames = time(c.startFrame + c.durationFrames) - startFrame
      check(durationFrames > 0)
      if (c.type === 'text' && c.text.motionGraphic) c.text.motionGraphic.sequenceId = s.id
      return { ...c, startFrame, durationFrames, sourceRate: c.sourceRate ?? from.frameRate }
    })
  }))
  for (const track of tracks) verifyLane(track.clips, to)
  const transitions =
    source.transitions?.map((t) => ({
      ...t,
      sequenceId: s.id,
      cutFrame: time(t.cutFrame),
      startFrame: time(t.startFrame),
      endFrame: time(t.endFrame)
    })) ?? []
  const cc =
    source.captions?.tracks
      .filter((t) => t.cues.length)
      .map((t) => {
        const id = uid()
        return {
          ...t,
          id,
          sequenceId: s.id,
          locked: true,
          cues: t.cues.map((c) => ({
            ...c,
            id: uid(),
            trackId: id,
            startFrame: time(c.startFrame),
            endFrame: time(c.endFrame),
            linkedCueIds: undefined
          }))
        }
      }) ?? []
  const base = s.captions ?? emptyBook(s)
  const captions = cc.length ? { ...base, tracks: [...(s.captions?.tracks ?? []), ...cc] } : s.captions
  const instance = {
    id: old?.id ?? uid(),
    source: sub.id,
    at,
    compound,
    tracks: tracks.map((t) => t.id),
    captions: cc.map((t) => t.id),
    transitions: transitions.map((t) => t.id)
  }
  const all = [...tracks, ...s.tracks]
  return {
    ...s,
    tracks: [...all.filter((t) => t.kind === 'video'), ...all.filter((t) => t.kind === 'audio')],
    captions,
    transitions: [...(s.transitions ?? []), ...transitions],
    instances: [...(s.instances ?? []), instance]
  }
}
export function updateParents(before: Project, p: Project): Project {
  if (!p.sequences.some((s) => s.instances?.length)) return p
  const done = new Map<string, Sequence>(),
    visiting = new Set<string>()
  const byId = new Map(p.sequences.map((s) => [s.id, s])),
    prev = new Map(before.sequences.map((s) => [s.id, s]))
  function visit(id: string): Sequence {
    const ready = done.get(id)
    if (ready) return ready
    const seq = byId.get(id)
    if (!seq || visiting.has(id)) throw Error('badSequence')
    visiting.add(id)
    let s = seq
    const changed = (s.instances ?? []).map((i) => ({ i, child: visit(i.source) }))
    if (changed.some(({ child }) => prev.get(child.id) !== child)) {
      for (const { i } of changed) s = remove(s, i)
      for (const { i, child } of changed) s = insert(s, child, p, i.at, i.compound, i)
    }
    visiting.delete(id)
    done.set(id, s)
    return s
  }
  return { ...p, sequences: p.sequences.map((s) => visit(s.id)) }
}
function set(p: Project, s: Sequence): Project {
  return { ...p, sequences: p.sequences.map((x) => (x.id === s.id ? s : x)) }
}
export function nest(p: Project, source: string, at: number, compound = false): Project {
  const child = p.sequences.find((s) => s.id === source)
  if (!child) throw Error('badSequence')
  const n = set(p, insert(active(p), child, p, at, compound))
  return updateParents(p, n)
}
export function instanceEdit(p: Project, id: string, action: 'expand' | 'move' | 'remove', at = 0) {
  const s = active(p),
    i = s.instances?.find((x) => x.id === id)
  if (!i) throw Error('badSequence')
  const base = remove(s, i, action === 'expand')
  return updateParents(
    p,
    set(
      p,
      action === 'move'
        ? insert(
            base,
            p.sequences.find((x) => x.id === i.source)!,
            p,
            at,
            i.compound,
            i
          )
        : base
    )
  )
}
export function compound(p: Project, selection: string[], name: string) {
  const s = active(p),
    ids = new Set(selection)
  const selected = s.tracks.flatMap((t) => t.clips.filter((c) => ids.has(c.id)))
  check(selected.length >= 2 && ids.size === selected.length && name.trim())
  const linked = new Set(selected.map((c) => c.linkedGroupId).filter(Boolean))
  const at = Math.min(...selected.map((c) => c.startFrame))
  const id = uid(),
    tracks = [],
    rest = []
  for (const t of s.tracks) {
    const clips = t.clips.filter((c) => ids.has(c.id))
    if (!clips.length) {
      rest.push(t)
      continue
    }
    check(!t.locked && !t.strip && !t.automation?.length && !t.solo)
    check(t.clips.every((c) => ids.has(c.id) || !linked.has(c.linkedGroupId)))
    tracks.push({ ...t, clips: clips.map((c) => ({ ...c, startFrame: c.startFrame - at })) })
    rest.push({ ...t, clips: t.clips.filter((c) => !ids.has(c.id)) })
  }
  const cuts =
    s.transitions?.filter((t) => ids.has(t.incomingClipId ?? '') || ids.has(t.outgoingClipId ?? '')) ?? []
  check(
    cuts.every(
      (t) =>
        (!t.incomingClipId || ids.has(t.incomingClipId)) &&
        (!t.outgoingClipId || ids.has(t.outgoingClipId)) &&
        t.startFrame >= at
    )
  )
  const child: Sequence = {
    id,
    name: name.trim(),
    markers: [],
    settings: sequenceSettings(p),
    tracks,
    transitions: cuts.map((t) => ({
      ...t,
      sequenceId: id,
      startFrame: t.startFrame - at,
      endFrame: t.endFrame - at,
      cutFrame: t.cutFrame - at
    }))
  }
  const next = set(p, { ...s, tracks: rest, transitions: s.transitions?.filter((t) => !cuts.includes(t)) })
  return nest({ ...next, sequences: [...next.sequences, child] }, id, at, true)
}
