import { z } from 'zod'
import { active, sequenceSettings, type Project } from '../project'
import { isSound, curve, channels, type Clip } from './model'
import { bounds, sampleToFrame, frameToSample, sourceAt } from './clock'
import { cutRanges, edit, move, setFade, crossfade } from './edit'
import { retime } from '../subtitles/timing'
import { timingEdit } from '../subtitles/edit'
const id = z.string().min(1).max(255),
  n = z.int().min(0).max(2e12),
  db = z.number().min(-60).max(24)
const change = z.strictObject({
  clipId: id,
  gainDb: db.optional(),
  mute: z.boolean().optional(),
  mode: z.enum(channels).optional(),
  reset: z.boolean().optional(),
  fadeIn: n.optional(),
  fadeOut: n.optional(),
  curve: curve.optional(),
  normalization: z
    .strictObject({
      method: z.enum(['peak', 'rms', 'lufs']),
      target: z.number().min(-120).max(0),
      maxGain: db,
      ceiling: db
    })
    .optional(),
  cut: z
    .strictObject({
      mode: z.enum(['mark', 'remove', 'shorten', 'natural', 'mute', 'lift']),
      ranges: z.array(z.tuple([n, n])).max(50000),
      keep: n
    })
    .optional(),
  cross: z
    .strictObject({
      samples: n,
      curve,
      align: z.enum(['center', 'start', 'end']),
      incoming: db.optional(),
      outgoing: db.optional(),
      policy: z.enum(['cancel', 'skip', 'adjust', 'shorten'])
    })
    .optional()
})
export type Change = z.infer<typeof change>
const intent = z.object({
  planId: id,
  schemaVersion: z.literal(1),
  sequenceId: id,
  sourceRevision: n,
  operations: z.array(change).min(1).max(50000)
})
export function createAudioEditPlan(p: Project, revision: number, changes: Change[]) {
  const s = active(p),
    clock = sequenceSettings(p),
    ops = intent.parse({
      planId: crypto.randomUUID(),
      schemaVersion: 1,
      sequenceId: s.id,
      sourceRevision: revision,
      operations: changes
    })
  const targets = new Map(ops.operations.map((o) => [o.clipId, o]))
  const warnings: string[] = [],
    conflicts: string[] = [],
    affectedVideoClips: string[] = [],
    affectedSubtitles: string[] = [],
    targetTrackIds: string[] = [],
    targetClipIds: string[] = []
  const gainChanges: { id: string; delta: number }[] = [],
    timingChanges: { id: string; samples: number }[] = []
  let locked = 0
  const known = new Set<string>()
  for (const t of s.tracks)
    for (const c of t.clips) {
      const op = targets.get(c.id)
      if (!op || !isSound(c)) continue
      known.add(c.id)
      if (t.locked || c.audio.edit?.locked) {
        locked++
        continue
      }
      targetClipIds.push(c.id)
      targetTrackIds.push(t.id)
      if (op.gainDb !== undefined) gainChanges.push({ id: c.id, delta: op.gainDb - c.audio.gainDb })
      if (op.cut) {
        let prev = 0,
          delta = 0
        for (const [a, z] of op.cut.ranges) {
          if (a < prev || z <= a || z > bounds(c, clock).length) {
            conflicts.push('range')
            break
          }
          prev = z
          if (['remove', 'shorten', 'natural'].includes(op.cut.mode))
            delta += Math.max(
              0,
              z -
                a -
                (op.cut.mode === 'natural'
                  ? Math.round(clock.sampleRate * ((z - a) / clock.sampleRate >= 2 ? 0.5 : 0.4))
                  : op.cut.mode === 'remove'
                    ? 0
                    : op.cut.keep)
            )
        }
        if (delta) {
          timingChanges.push({ id: c.id, samples: -delta })
          for (const u of s.tracks)
            for (const v of u.clips)
              if (v.type === 'video' && v.linkedGroupId && v.linkedGroupId === c.linkedGroupId)
                affectedVideoClips.push(v.id)
          for (const row of s.captions?.tracks ?? [])
            for (const q of row.cues) if (q.endFrame > c.startFrame) affectedSubtitles.push(q.id)
          if (c.linkedGroupId || c.remap || c.audio.edit?.crossIn || c.audio.edit?.crossOut)
            conflicts.push('detach')
        }
      }
    }
  if (known.size !== changes.length) conflicts.push('missing')
  if (locked) warnings.push('locked')
  if (affectedSubtitles.length) warnings.push('review')
  if (!targetClipIds.length) conflicts.push('empty')
  if (gainChanges.some((g) => g.delta > 0)) warnings.push('peak')
  return {
    ...ops,
    targetClipIds,
    targetTrackIds: [...new Set(targetTrackIds)],
    gainChanges,
    timingChanges,
    locked,
    affectedVideoClips,
    affectedSubtitles: [...new Set(affectedSubtitles)],
    warnings,
    conflicts: [...new Set(conflicts)],
    validationResult: !conflicts.length,
    fadeChanges: changes.filter((o) => o.fadeIn !== undefined || o.fadeOut !== undefined || o.cross),
    silenceRanges: changes.flatMap((o) => o.cut?.ranges ?? [])
  }
}
export type AudioEditPlan = ReturnType<typeof createAudioEditPlan>
export const serializeAudioEditPlan = (plan: AudioEditPlan) => JSON.stringify(plan)
export const cancelAudioEditPlan = () => null
export function regenerateAudioEditPlan(p: Project, revision: number, value: unknown) {
  const q = intent.parse(value)
  if (q.sequenceId !== p.activeSequenceId) throw Error('stale')
  return createAudioEditPlan(p, revision, q.operations)
}
export function validateAudioEditPlan(p: Project, revision: number, value: unknown) {
  const q = intent.parse(value)
  if (q.sourceRevision !== revision) throw Error('stale')
  const plan = regenerateAudioEditPlan(p, revision, q)
  if (plan.conflicts.length) throw Error(plan.conflicts[0])
  return plan
}
export function previewAudioEditPlan(p: Project, revision: number, value: unknown) {
  const plan = validateAudioEditPlan(p, revision, value)
  const s = active(p),
    k = sequenceSettings(p),
    r = k.frameRate,
    hz = k.sampleRate
  const targets = new Map(plan.operations.map((x) => [x.clipId, x]))
  const byId = new Map(p.mediaAssets.map((x) => [x.id, x]))
  const shifts = new Map<string, { prev: Clip; next: Clip[] }>()
  const tracks = s.tracks.map((t) => {
    if (!plan.targetTrackIds.includes(t.id)) return t
    const list = t.clips.filter(isSound).sort((a, b) => bounds(a, k).start - bounds(b, k).start)
    const out: Clip[] = []
    let delta = 0
    for (const c of list) {
      const op = targets.get(c.id)
      if (c.audio.edit?.locked && delta) throw Error('locked')
      if (c.linkedGroupId && delta) throw Error('detach')
      let v = delta ? move(c, k, bounds(c, k).start - delta) : c
      if (!op || c.audio.edit?.locked) {
        out.push(v)
        if (delta) shifts.set(c.id, { prev: c, next: [v] })
        continue
      }
      v = edit(v, k)
      if (op.gainDb !== undefined) v.audio.gainDb = op.gainDb
      if (op.mute !== undefined) v.audio.muted = op.mute
      if (op.normalization) v.audio.edit!.normalization = op.normalization
      if (op.reset) v.audio.edit!.points = []
      if (op.mode) v.audio.edit!.mode = op.mode
      if (op.fadeIn !== undefined) v = setFade(v, k, 'in', op.fadeIn, op.curve)
      if (op.fadeOut !== undefined) v = setFade(v, k, 'out', op.fadeOut, op.curve)
      if (op.cut) {
        if (op.cut.mode === 'mark') v.audio.edit!.silences = op.cut.ranges
        else {
          if (c.linkedGroupId || c.audio.edit?.crossIn || c.audio.edit?.crossOut) throw Error('detach')
          const z = cutRanges(v, k, op.cut.ranges, op.cut.mode, op.cut.keep)
          out.push(...z.clips)
          delta += z.skip
          shifts.set(c.id, { prev: c, next: z.clips })
          continue
        }
      }
      if (delta) shifts.set(c.id, { prev: c, next: [v] })
      out.push(v)
    }
    for (let i = 0; i < out.length - 1; i++) {
      const a = out[i],
        b = out[i + 1],
        cross = targets.get(a.id)?.cross
      if (!cross || !targets.has(b.id) || a.audio.edit?.locked || b.audio.edit?.locked) continue
      if (bounds(a, k).end !== bounds(b, k).start && cross.policy === 'skip') continue
      const pair = crossfade(a, b, k, byId.get(a.assetId)?.metadata.duration ?? 0, cross)
      if (pair.length) out.splice(i, 2, ...pair)
    }
    return { ...t, clips: out }
  })
  let captions = s.captions
  if (captions && shifts.size) {
    const edits = captions.tracks.flatMap((row) =>
      row.cues.flatMap((q) => {
        const pair = q.audioId && shifts.get(q.audioId)
        if (!pair || q.locked || row.locked || q.timingSource === 'Manual') return []
        const rel = frameToSample(q.startFrame, r, hz) - bounds(pair.prev, k).start
        const base = sourceAt(pair.prev, k)
        const c = pair.next.find((v) => {
          const source = v.sourceSeconds
          return !source || (source.start <= base + rel / hz && source.end > base + rel / hz)
        })
        if (!c) return []
        const offset = Math.round(
          sampleToFrame(
            bounds(c, k).start - bounds(pair.prev, k).start - ((c.sourceSeconds?.start ?? base) - base) * hz,
            r,
            hz
          )
        )
        if (q.startFrame + offset < 0) return []
        return [{ ...retime(q, r, q.startFrame + offset, q.endFrame + offset), audioId: c.id }]
      })
    )
    if (edits.length) captions = timingEdit(captions, r, edits, false)
  }
  return { ...p, sequences: p.sequences.map((v) => (v === s ? { ...s, tracks, captions } : v)) }
}
export const applyAudioEditPlan = previewAudioEditPlan
