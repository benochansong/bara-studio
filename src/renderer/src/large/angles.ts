import { active, sequenceSettings, type Project } from '../../../shared/project'
import { makeSequence } from '../timeline/commands'
import { catalog, place } from '../timeline/factory'
import { endOf, portion } from '../timeline/ranges'
export function cameras(p: Project, ids: string[], master: string, name: string) {
  if (
    new Set(ids).size !== ids.length ||
    ids.length < 2 ||
    ids.length > 4 ||
    !ids.includes(master) ||
    ids.some((id) => catalog(p).get(id)?.type !== 'video')
  )
    throw Error('invalidRange')
  const s = makeSequence(name, sequenceSettings(p), ids.length + 1, 1)
  const out = { ...p, activeSequenceId: s.id, sequences: [...p.sequences, s] }
  const [program, ...others] = s.tracks
  const audio = others.pop()!
  program.name = 'Program'
  for (const [i, track] of others.entries()) {
    const asset = ids[i]
    track.visible = false
    track.name = 'CAM ' + (i + 1)
    const clips = place(out, {
      payload: { kind: 'bara-media', projectId: p.id, assetIds: [asset] },
      video: track.id,
      audio: audio.id,
      start: 0,
      seconds: 0,
      mode: asset === master ? 'bothAV' : 'videoOnly'
    })
    for (const c of clips) {
      if (c.type === 'audio') audio.clips.push({ ...c, linkedGroupId: undefined })
      else track.clips.push({ ...c, linkedGroupId: undefined })
    }
  }
  program.clips.push({ ...others[0].clips[0], id: crypto.randomUUID(), trackId: program.id })
  s.angles = { program: program.id, sources: others.map((t) => t.id), master: audio.id }
  return { ...p, sequences: out.sequences }
}
export function switchAngle(p: Project, trackId: string, frame: number) {
  const s = active(p),
    group = s.angles
  if (!group || !group.sources.includes(trackId)) throw Error('invalidRange')
  const t = s.tracks.find((t) => t.id === group.program),
    source = s.tracks.find((t) => t.id === trackId)
  const clip = t?.clips.find((c) => c.startFrame <= frame && frame < endOf(c))
  const angle = source?.clips.find((c) => c.startFrame <= frame && frame < endOf(c))
  if (
    !t ||
    t.locked ||
    source?.visible ||
    clip?.type !== 'video' ||
    angle?.type !== 'video' ||
    clip.linkedGroupId ||
    endOf(angle) < endOf(clip) ||
    s.transitions?.some((t) => t.trackId === group.program)
  )
    throw Error('invalidRange')
  const right = { ...portion(p, angle, frame, endOf(clip), true), trackId: t.id, linkedGroupId: undefined }
  const clips = t.clips.flatMap((c) =>
    c !== clip ? [c] : frame === clip.startFrame ? [right] : [portion(p, c, c.startFrame, frame), right]
  )
  const tracks = s.tracks.map((x) => (x === t ? { ...x, clips } : x))
  return { ...p, sequences: p.sequences.map((a) => (a === s ? { ...s, tracks } : a)) }
}
