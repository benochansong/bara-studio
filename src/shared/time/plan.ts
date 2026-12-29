import { active, sequenceSettings, projectSchema, type TimelineClip as Clip, type Project } from '../project'
import { checkCollisions, followAudio } from '../subtitles/edit'
import { retime } from '../subtitles/timing'
import { reconcile, end, rate } from '../transitions/timing'
import { matchDuration, type Limit } from './match'
import { range, mapSourceTimeToTimelineRanges } from './mapping'
import { z } from 'zod'
import { mapping, matchOptions, defaults, type Mapping, type Match } from './model'
import { change, migrate, resize, source } from './controller'
import { preset } from './presets'
export type Action = {
  ids: string[]
  action: 'set' | 'preset' | 'match' | 'reset' | 'reverse' | 'interpolation' | 'audio' | 'images'
  settings: Mapping
  frames: number
  match?: Match
  repeats?: number
  ripple?: boolean
  protect?: boolean
  referenceAudioId?: string
  position?: number
  transition?: 'cancel' | 'shorten' | 'hold' | 'remove' | 'start' | 'end'
  subtitles?: 'keep' | 'video' | 'selected' | 'narration' | 'manual'
  rules?: Record<string, Partial<Pick<Limit, 'min' | 'max' | 'weight' | 'locked'>>>
  inPoint?: number
  outPoint?: number
}
type Edit = { before: Clip; after: Clip }
export function createTimeRemapPlan(p: Project, revision: number, a: Action) {
  const seq = active(p),
    fps = rate(p),
    all = seq.tracks.flatMap((t) => t.clips),
    byId = new Map(all.map((c) => [c.id, c]))
  const locks = new Set(seq.tracks.filter((t) => t.locked).map((t) => t.id))
  const durations = new Map(p.mediaAssets.map((x) => [x.id, x.metadata.duration]))
  const ids = new Set(a.ids),
    warnings: string[] = [],
    conflicts: string[] = [],
    edits: Edit[] = []
  const affectedTransitions: string[] = [],
    affectedSubtitles: string[] = [],
    affectedMasks: string[] = [],
    affectedAudio: string[] = []
  const plan = {
    schemaVersion: 1,
    projectId: p.id,
    planId: crypto.randomUUID(),
    sequenceId: seq.id,
    sourceRevision: revision,
    targetClipIds: a.ids,
    targetDuration: a.frames,
    referenceAudioId: a.referenceAudioId,
    timingStrategy: a.action,
    speedConstraints: a.match,
    action: a,
    affectedTransitions,
    affectedSubtitles,
    affectedMasks,
    affectedAudio,
    warnings,
    conflicts,
    edits,
    locked: 0,
    shortage: 0,
    validationResult: false,
    cancelled: false,
    preview: undefined as Project | undefined
  }
  try {
    const targets = a.ids.map((id) => byId.get(id)).filter((c): c is Clip => !!c && c.type !== 'text')
    const chosen = targets.filter((c) => {
      if (locks.has(c.trackId) || a.rules?.[c.id]?.locked) {
        plan.locked++
        return false
      }
      if (
        a.protect &&
        (c.remap || c.holdSeconds !== undefined || c.playbackRate !== undefined) &&
        !['interpolation', 'audio'].includes(a.action)
      ) {
        warnings.push('protected')
        return false
      }
      if (c.type === 'image') return a.action === 'match' || a.action === 'images'
      return (
        a.action !== 'images' &&
        !(
          c.type === 'audio' &&
          (a.action === 'match' ||
            (c.linkedGroupId &&
              targets.some((v) => v.type === 'video' && v.linkedGroupId === c.linkedGroupId)))
        )
      )
    })
    if (!chosen.length) throw Error('noTargets')
    const gapAfter = new Map<string, number>()
    for (const track of seq.tracks) {
      const sorted = track.clips.slice().sort((a, b) => a.startFrame - b.startFrame)
      for (let j = 1; j < sorted.length; j++)
        gapAfter.set(sorted[j - 1].id, sorted[j].startFrame - sorted[j - 1].startFrame)
    }
    const updates = new Map<string, Clip>(),
      groups = new Map<string, Clip[]>()
    for (const c of all)
      if (c.linkedGroupId) groups.set(c.linkedGroupId, [...(groups.get(c.linkedGroupId) ?? []), c])
    const limit = (c: Clip) => durations.get(c.assetId!) ?? range(c, fps).end
    const arrange = a.action === 'match' || a.action === 'images'
    if (a.action !== 'images') chosen.sort((x, y) => x.startFrame - y.startFrame)
    if (arrange && chosen.some((c) => c.trackId !== chosen[0].trackId)) throw Error('oneTrack')
    if (a.action === 'preset' && !a.settings.preset) throw Error('choosePreset')
    if (a.action === 'match' && !a.match) throw Error('durationLimit')
    if (a.repeats !== undefined && (!Number.isSafeInteger(a.repeats) || a.repeats < 1))
      throw Error('invalidRange')
    const match =
      a.action === 'match' && a.match
        ? matchDuration(
            chosen.map((c) => {
              const b = range(c, fps)
              return {
                id: c.id,
                source: c.type === 'image' ? c.durationFrames : (b.end - b.start) * fps,
                available: (limit(c) - b.start) * fps,
                frames: c.durationFrames,
                image: c.type === 'image',
                ...a.rules?.[c.id]
              }
            }),
            a.frames,
            a.match
          )
        : undefined
    if (match?.delta) {
      plan.shortage = match.delta
      throw Error('durationLimit')
    }
    let at = a.position ?? Math.min(...chosen.map((c) => c.startFrame))
    for (const [i, c] of chosen.entries()) {
      const segment = a.inPoint !== undefined || a.outPoint !== undefined
      const orig = segment
        ? source(c, fps, a.inPoint ?? range(c, fps).start, a.outPoint ?? range(c, fps).end)
        : c
      const b = range(orig, fps)
      let m = { ...a.settings, id: crypto.randomUUID() as string },
        n = a.frames,
        repeats = a.repeats
      let after: Clip
      const allocation = match?.result[i]
      if (c.type === 'image') after = resize(c, allocation?.frames ?? n)
      else if (allocation?.method === 'keep') after = c
      else {
        if (allocation) {
          n = allocation.frames
          m = { ...defaults(c.durationFrames), rate: allocation.rate, audio: m.audio, policy: 'target' }
          if (allocation.method === 'trim') {
            after = change(source(c, fps, b.start, b.start + n / fps), fps, limit(c), m, n)
          } else {
            if (allocation.method === 'hold' || allocation.method === 'loop') {
              const extra = n - Math.round(((b.end - b.start) * fps) / m.rate)
              if (allocation.method === 'hold')
                m.inserts = [
                  {
                    at: n - extra,
                    length: extra,
                    source: Math.max(0, b.end - b.start - 1 / b.sr),
                    replace: false
                  }
                ]
              else m.mode = 'loop'
            }
            after = change(c, fps, limit(c), m, n)
          }
        } else {
          if (a.action === 'preset') {
            const v = preset(m.preset!, b, c.durationFrames)
            m = v.mapping
            n = v.frames
            repeats = undefined
          } else if (a.action === 'reset') m = defaults(c.durationFrames)
          else if (a.action !== 'set') {
            const base = migrate(c, fps)
            m =
              a.action === 'reverse'
                ? { ...base, reverse: !base.reverse }
                : a.action === 'audio'
                  ? { ...base, audio: m.audio, reverseAudio: m.reverseAudio }
                  : { ...base, interpolation: m.interpolation }
            n = c.durationFrames
          }
          if ((m.audio === 'original' || m.audio === 'detach') && c.type === 'audio' && !c.linkedGroupId)
            throw Error('linkedConflict')
          after = change(orig, fps, limit(c), m, n, gapAfter.get(c.id), repeats)
          if (a.action === 'reset') after = { ...after, remap: undefined }
        }
        if (m.rate < 0.25 || m.rate > 4) warnings.push('extreme')
        if (m.rate * b.sr < fps || m.mode === 'speed' || m.mode === 'time') warnings.push('repeat')
        if (c.grades?.some((g) => g.mask)) affectedMasks.push(c.id)
      }
      if (arrange) {
        after = { ...after, startFrame: at }
        at += after.durationFrames
      }
      updates.set(c.id, after)
    }
    // Ripple within edited lanes. Never change narration/music just because they overlap.
    const ripple = a.ripple || a.settings.policy === 'ripple'
    const oldEnd = Math.max(...chosen.map(end))
    for (const t of seq.tracks) {
      let delta = 0
      for (const c of [...t.clips].sort((a, b) => a.startFrame - b.startFrame)) {
        const v = updates.get(c.id)
        if (arrange) {
          if (ripple && t.id === chosen[0].trackId && c.startFrame >= oldEnd)
            updates.set(c.id, { ...c, startFrame: c.startFrame + at - oldEnd })
        } else if (ripple) {
          if (delta) updates.set(c.id, { ...(v ?? c), startFrame: c.startFrame + delta })
          if (v) delta += v.durationFrames - c.durationFrames
        }
      }
    }
    for (const [id, v] of [...updates]) {
      const old = byId.get(id)!
      if (!old.linkedGroupId) continue
      const pair = groups.get(old.linkedGroupId)!
      if (pair.length !== 2 || pair.some((c) => locks.has(c.trackId))) throw Error('linkedConflict')
      const other = pair.find((c) => c.id !== id)!
      if (updates.has(other.id)) continue
      if (!ids.has(id)) {
        updates.set(other.id, { ...other, startFrame: other.startFrame + v.startFrame - old.startFrame })
        continue
      }
      if (other.startFrame !== old.startFrame || other.durationFrames !== old.durationFrames)
        throw Error('linkedConflict')
      const audio = v.remap?.audio
      if (a.referenceAudioId === other.id && audio !== 'original' && audio !== 'detach')
        throw Error('linkedConflict')
      if (audio === 'original' || audio === 'detach') {
        updates.set(id, { ...v, linkedGroupId: undefined })
        updates.set(other.id, { ...other, linkedGroupId: undefined })
      } else {
        const y = range(other, fps),
          x = range(old, fps),
          z = range(v, fps)
        const revised = source(other, fps, y.start + z.start - x.start, y.start + z.end - x.start)
        if (range(revised, fps).end > limit(other) + 0.001) throw Error('timeRange')
        updates.set(other.id, {
          ...resize(revised, v.durationFrames),
          startFrame: v.startFrame,
          remap: v.remap ? { ...v.remap, id: crypto.randomUUID() } : undefined,
          holdMode: undefined,
          holdSeconds: undefined,
          playbackRate: undefined,
          preservePitch: undefined
        })
      }
    }
    for (const [id, after] of updates) {
      const before = byId.get(id)!
      if (after.type === 'audio') affectedAudio.push(id)
      edits.push({ before, after })
    }
    const tracks = seq.tracks.map((t) => {
      const clips = t.clips.map((c) => updates.get(c.id) ?? c).sort((x, y) => x.startFrame - y.startFrame)
      for (const [i, c] of clips.entries()) {
        if (c.startFrame < 0 || end(c) > 1e9) throw Error('invalidRange')
        if (i && end(clips[i - 1]) > c.startFrame) throw Error('clipOverlap')
      }
      return { ...t, clips }
    })
    let captions = seq.captions ? { ...seq.captions } : undefined
    if (captions && a.subtitles && ['selected', 'video'].includes(a.subtitles)) {
      captions = checkCollisions(
        {
          ...captions,
          tracks: captions.tracks.map((t) => ({
            ...t,
            cues: t.cues.map((c) => {
              const e = edits.find(
                ({ before: x }) =>
                  x.type === 'video' &&
                  c.startFrame >= x.startFrame &&
                  c.endFrame <= end(x) &&
                  (a.subtitles === 'selected' ||
                    c.audioId === x.id ||
                    (!!x.linkedGroupId && groups.get(x.linkedGroupId)?.some((y) => y.id === c.audioId)))
              )
              if (!e) return c
              if (c.locked || t.locked) throw Error('locked')
              const { before: x, after: y } = e
              if (x.remap || !y.remap || y.durationFrames > 2000000) throw Error('subtitleRange')
              const b = range(x, fps),
                dest = range(y, fps)
              const spans = mapSourceTimeToTimelineRanges(
                y.remap,
                dest,
                y.durationFrames,
                b.start + ((c.startFrame - x.startFrame) * (x.playbackRate ?? 1)) / fps,
                b.start + ((c.endFrame - x.startFrame) * (x.playbackRate ?? 1)) / fps
              )
              if (!spans.length) throw Error('subtitleRange')
              if (spans.length > 1 || y.remap.reverse) warnings.push('firstOccurrence')
              affectedSubtitles.push(c.id)
              const changed = retime(
                c,
                sequenceSettings(p).frameRate,
                y.startFrame + spans[0].start,
                y.startFrame + spans[0].end
              )
              if (!c.wordTimings?.length) return changed
              if (c.wordTimings.length * spans[0].end > 4e6) throw Error('subtitleRange')
              const m = y.remap
              const origin = (v: number) => b.start + (v - x.startFrame / fps) * (x.playbackRate ?? 1)
              const words = c.wordTimings.map((word) => {
                const [span] = mapSourceTimeToTimelineRanges(
                  m,
                  dest,
                  spans[0].end,
                  origin(word.startTime),
                  origin(word.endTime)
                )
                if (!span || span.start < spans[0].start) throw Error('subtitleRange')
                return {
                  ...word,
                  startTime: (y.startFrame + span.start) / fps,
                  endTime: (y.startFrame + span.end) / fps
                }
              })
              return { ...changed, wordTimings: words.sort((a, b) => a.startTime - b.startTime) }
            })
          }))
        },
        captions
      )
    }
    const transitions = seq.transitions?.flatMap((t) => {
      if (!updates.has(t.outgoingClipId ?? '') && !updates.has(t.incomingClipId ?? '')) return [t]
      affectedTransitions.push(t.id)
      if (t.locked) throw Error('locked')
      if (a.transition === 'remove') return []
      return [
        {
          ...t,
          hold: t.hold || a.transition === 'hold',
          alignment: a.transition === 'start' || a.transition === 'end' ? a.transition : t.alignment
        }
      ]
    })
    const draft = {
      ...p,
      timing: a.match ? { ...p.timing, presets: p.timing?.presets ?? [], match: a.match } : p.timing,
      sequences: p.sequences.map((s) => (s === seq ? { ...s, tracks, transitions, captions } : s))
    }
    const result = reconcile(
      a.subtitles === 'narration'
        ? followAudio(p, {
            ...draft,
            sequences: draft.sequences.map((s) => (s.id === seq.id ? { ...s, captions: seq.captions } : s))
          })
        : draft
    )
    for (const t of transitions ?? []) {
      const next = active(result).transitions?.find((x) => x.id === t.id)
      if (!next || (next.durationFrames !== t.durationFrames && a.transition !== 'shorten'))
        throw Error('transitionRange')
    }
    if (!projectSchema.safeParse(result).success) throw Error('invalidRange')
    plan.preview = result
    plan.validationResult = true
  } catch (e) {
    conflicts.push(e instanceof Error ? e.message : 'invalidRange')
  }
  return plan
}
export type TimeRemapPlan = ReturnType<typeof createTimeRemapPlan>
export const validateTimeRemapPlan = (x: TimeRemapPlan, p: Project, revision: number) =>
  !x.cancelled &&
  x.validationResult &&
  p.id === x.projectId &&
  revision === x.sourceRevision &&
  active(p).id === x.sequenceId
export function previewTimeRemapPlan(x: TimeRemapPlan, p: Project, revision: number) {
  if (!validateTimeRemapPlan(x, p, revision) || !x.preview) throw Error('stale')
  return x.preview
}
export const applyTimeRemapPlan = (x: TimeRemapPlan, p: Project, revision: number) => ({
  ...previewTimeRemapPlan(x, p, revision),
  updatedAt: new Date().toISOString()
})
export function cancelTimeRemapPlan(x: TimeRemapPlan) {
  x.cancelled = true
  x.preview = undefined
}
export const regenerateTimeRemapPlan = (x: TimeRemapPlan, p: Project, revision: number) =>
  createTimeRemapPlan(p, revision, x.action)
export function serializeTimeRemapPlan(x: TimeRemapPlan) {
  const { preview, edits, ...rest } = x
  return JSON.stringify({
    ...rest,
    projectId: preview?.id,
    generatedMappings: edits.map((e) => e.after),
    generatedSpeedCurves: edits.map((e) => e.after.remap?.keys)
  })
}

const count = z.int().min(0).max(1e9)
const proposal = z.object({
  schemaVersion: z.literal(1),
  projectId: z.string(),
  sequenceId: z.string(),
  sourceRevision: count,
  cancelled: z.literal(false),
  action: z.strictObject({
    ids: z
      .array(z.string())
      .min(1)
      .max(10000)
      .refine((a) => new Set(a).size === a.length),
    action: z.enum(['set', 'preset', 'match', 'reset', 'reverse', 'interpolation', 'audio', 'images']),
    settings: mapping,
    frames: count.min(1),
    match: matchOptions.optional(),
    repeats: count.optional(),
    ripple: z.boolean().optional(),
    protect: z.boolean().optional(),
    referenceAudioId: z.string().optional(),
    position: count.optional(),
    transition: z.enum(['cancel', 'shorten', 'hold', 'remove', 'start', 'end']).optional(),
    subtitles: z.enum(['keep', 'video', 'selected', 'narration', 'manual']).optional(),
    rules: z
      .record(
        z.string(),
        z.object({
          min: count.optional(),
          max: count.optional(),
          weight: z.number().positive().optional(),
          locked: z.boolean().optional()
        })
      )
      .optional(),
    inPoint: count.optional(),
    outPoint: count.optional()
  })
})
// Rebuild on trusted project data. Never import generated clip records from the wire.
export function restoreTimeRemapPlan(json: string, p: Project, revision: number) {
  if (json.length > 16000000) throw Error('invalidRange')
  const t = proposal.parse(JSON.parse(json))
  if (t.projectId !== p.id || t.sequenceId !== active(p).id || revision !== t.sourceRevision)
    throw Error('stale')
  return createTimeRemapPlan(p, revision, t.action)
}
