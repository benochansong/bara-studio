import { defaults } from '../time/model'
import { createTimeRemapPlan } from '../time/plan'
import { reconcile } from '../transitions/timing'
import { active, sequenceSettings, type Project, type TimelineClip } from '../project'
import { bounds, frameToSample, sampleToFrame } from '../audio/clock'
import { move, allowedOverlap } from '../audio/edit'
import { roleOf, type AudioMarker } from '../audio/model'
import type { Beat } from './model'
export const modes = ['Markers', 'Start', 'Cut', 'Transition', 'Title', 'Camera', 'Effect', 'Remove'] as const
export function syncBeats(
  p: Project,
  rev: number,
  ids: string[],
  beats: Beat[],
  mode: (typeof modes)[number],
  offset: number,
  every: number,
  strong: boolean
) {
  const s = active(p),
    k = sequenceSettings(p),
    hz = k.sampleRate
  const points = beats
    .filter((b, i) => !(i % every) && (!strong || b.strong) && b.at + offset >= 0)
    .map((b) => Math.round((offset + b.at) * hz))
  if (!points.length && mode !== 'Remove') throw Error('BPM')
  const nearest = (frame: number) => {
    const n = frameToSample(frame, k.frameRate, hz)
    return points.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a))
  }
  const snap = (frame: number) => Math.round(sampleToFrame(nearest(frame), k.frameRate, hz))
  const old = (s.audioMarkers ?? []).filter(
    (m) => m.kind !== 'beat' || m.scope !== 'sequence' || m.target !== 'library'
  )
  if (mode === 'Markers' || mode === 'Remove') {
    const markers: AudioMarker[] =
      mode === 'Remove'
        ? []
        : points.map((sample, i) => ({
            id: crypto.randomUUID(),
            name: 'Beat ' + (i + 1),
            scope: 'sequence',
            target: 'library',
            kind: 'beat',
            hz,
            sample,
            color: '#22c55e'
          }))
    if (markers.length + old.length > 50000) throw Error('limit')
    return {
      ...p,
      sequences: p.sequences.map((v) => (v !== s ? v : { ...v, audioMarkers: [...old, ...markers] }))
    }
  }
  const selected = new Set(ids),
    end = (c: TimelineClip) => c.startFrame + c.durationFrames
  const updates = new Map<string, TimelineClip>()
  for (const t of s.tracks) {
    const clips = t.clips.filter((c) => selected.has(c.id)).sort((a, b) => a.startFrame - b.startFrame)
    if (!clips.length) continue
    if (t.locked || clips.some((c) => c.linkedGroupId)) throw Error('locked')
    for (const [i, c] of clips.entries()) {
      if (c.type === 'audio') {
        if (
          mode !== 'Effect' ||
          !['soundEffects', 'foley', 'effects', 'design'].includes(roleOf(t)) ||
          c.audio.edit?.locked ||
          c.audio.edit?.crossIn ||
          c.audio.edit?.crossOut ||
          c.audio.edit?.group
        )
          throw Error('locked')
        updates.set(c.id, move(c, k, nearest(c.startFrame)))
        continue
      }
      if (mode === 'Cut' || mode === 'Transition') {
        if (c.type === 'text' || c.remap || c.holdSeconds !== undefined || c.playbackRate)
          throw Error('protected')
        const cut = (f: number) =>
          mode === 'Transition' && !s.transitions?.some((v) => v.trackId === t.id && v.cutFrame === f)
            ? f
            : snap(f)
        const from = i && end(clips[i - 1]) === c.startFrame ? cut(c.startFrame) : c.startFrame
        const to = i === clips.length - 1 && i > 0 ? end(c) : cut(end(c))
        if (to <= from) throw Error('range')
        if (from === c.startFrame && to === end(c)) continue
        // Validate one source in isolation. All adjacent edges are then checked together.
        const isolate = {
          ...p,
          sequences: p.sequences.map((v) =>
            v === s
              ? { ...s, transitions: [], tracks: s.tracks.map((x) => (x !== t ? x : { ...x, clips: [c] })) }
              : v
          )
        }
        const plan = createTimeRemapPlan(isolate, rev, {
          action: 'match',
          ids: [c.id],
          frames: to - from,
          position: from,
          settings: defaults(c.durationFrames),
          match: {
            min: 0.5,
            max: 2,
            style: 0,
            minimum: 1,
            maximum: 1e8,
            strategy: c.type === 'image' ? 'image' : 'speed',
            allocation: 'equal',
            priority: ['image', 'speed']
          },
          subtitles: 'keep',
          protect: true
        })
        if (!plan.validationResult || !plan.preview) throw Error('speed')
        updates.set(c.id, active(plan.preview).tracks.find((x) => x.id === t.id)!.clips[0])
      } else if (
        mode === 'Start' ||
        (mode === 'Title' && c.type === 'text') ||
        (mode === 'Camera' && c.camera)
      )
        updates.set(c.id, { ...c, startFrame: snap(c.startFrame) })
    }
  }
  if (!updates.size) throw Error('range')
  const tracks = s.tracks.map((t) => {
    const clips = t.clips
      .map((c) => updates.get(c.id) ?? c)
      .sort((a, b) =>
        a.type === 'audio' && b.type === 'audio'
          ? bounds(a, k).start - bounds(b, k).start
          : a.startFrame - b.startFrame
      )
    for (let i = 1; i < clips.length; i++) {
      const a = clips[i - 1],
        b = clips[i]
      if (a.type === 'audio' && b.type === 'audio' ? !allowedOverlap(a, b, k) : end(a) > b.startFrame)
        throw Error('collision')
    }
    return { ...t, clips }
  })
  const next = reconcile({ ...p, sequences: p.sequences.map((v) => (v === s ? { ...s, tracks } : v)) })
  for (const t of s.transitions ?? []) {
    const n = active(next).transitions?.find((v) => v.id === t.id)
    if (!n || n.durationFrames !== t.durationFrames || (t.locked && n.cutFrame !== t.cutFrame))
      throw Error('locked')
  }
  return next
}
