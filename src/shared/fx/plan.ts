import type { Sequence } from '../project'
import { rack, board, type Effect } from '../mixer/schema'
import { boardFor, writeBoard } from '../mixer/board'
import { compatible } from '../mixer/plan'
import { latency } from './model'
import { compile, tailSamples } from '../mixer/routing'
import type { Analysis } from './voice'

export const policies = ['preserve', 'append', 'empty', 'generated', 'replace', 'reset', 'bypass'] as const
export type Policy = (typeof policies)[number]
type Request = {
  clipIds: string[]
  channelIds: string[]
  effects: Effect[]
  policy: Policy
  name: string
  separate?: { id: string; analysis: Analysis; effects: Effect[] }[]
  analysis?: Analysis
  hz: number
}
export function createAudioEffectPlan(s: Sequence, sourceRevision: number, req: Request) {
  const b = boardFor(s),
    conflicts: string[] = [],
    warnings: string[] = []
  const targets = new Map(
    b.channels.map((c) => [
      c.id,
      { rack: c.inserts, locked: c.locked, isClip: false, bus: c.type !== 'track' }
    ])
  )
  for (const t of s.tracks)
    for (const c of t.clips)
      if (c.type === 'audio')
        targets.set(c.id, { rack: c.audio.rack ?? [], locked: t.locked, isClip: true, bus: false })
  const generatedEffectChains: { id: string; clip: boolean; effects: Effect[] }[] = [],
    parameterChanges: string[] = [],
    gainChanges: number[] = [],
    latencyChanges: number[] = []
  const time = (a: Effect[]) => a.reduce((n, f) => n + latency(f, req.hz), 0)
  const clipSet = new Set(req.clipIds)
  const individual = new Map(req.separate?.map((a) => [a.id, a]))
  for (const id of new Set([...req.clipIds, ...req.channelIds])) {
    const t = targets.get(id)
    if (!t || t.locked || t.isClip !== clipSet.has(id)) {
      conflicts.push(id)
      continue
    }
    const prev = t.rack,
      k = req.policy
    if (k === 'empty' && prev.length) {
      warnings.push(id)
      continue
    }
    const custom = individual.get(id)
    if (custom && !custom.effects.length) {
      warnings.push(id)
      continue
    }
    const added = (custom?.effects ?? req.effects).map((f) => ({
      ...f,
      id: crypto.randomUUID(),
      presetId: f.presetId ?? req.name
    }))
    const effects =
      k === 'reset'
        ? []
        : k === 'bypass'
          ? prev.map((f) => ({ ...f, bypass: true }))
          : k === 'replace'
            ? added
            : [...(k === 'generated' ? prev.filter((f) => !f.presetId) : prev), ...added]
    if (!rack.safeParse(effects).success) {
      conflicts.push(id)
      continue
    }
    parameterChanges.push(
      prev.map((f) => f.type).join(' → ') + ' / ' + effects.map((f) => f.type).join(' → ')
    )
    gainChanges.push(added.reduce((n, f) => n + (f.inputGainDb ?? 0) + (f.outputGainDb ?? 0), 0))
    latencyChanges.push(time(effects) - time(prev))
    generatedEffectChains.push({ id, clip: t.isClip, effects })
  }
  return {
    planId: crypto.randomUUID(),
    schemaVersion: 1,
    sequenceId: s.id,
    sourceRevision,
    targetClipIds: req.clipIds,
    targetChannelIds: req.channelIds.filter((id) => !targets.get(id)?.bus),
    targetBusIds: req.channelIds.filter((id) => targets.get(id)?.bus),
    analysisResults: req.separate?.map((a) => ({ id: a.id, analysis: a.analysis })) ?? req.analysis,
    selectedPreset: req.name,
    generatedEffectChains,
    parameterChanges,
    gainChanges,
    latencyChanges,
    warnings,
    conflicts,
    validationResult: !conflicts.length && !!generatedEffectChains.length,
    request: req
  }
}
export type AudioEffectPlan = ReturnType<typeof createAudioEffectPlan>
export function validateAudioEffectPlan(plan: AudioEffectPlan, s: Sequence, revision: number) {
  if (plan.sourceRevision !== revision || plan.sequenceId !== s.id || plan.schemaVersion !== 1)
    throw Error('stale')
  if (!plan.validationResult || plan.conflicts.length) throw Error('conflict')
  const next = createAudioEffectPlan(s, revision, plan.request)
  const signature = (p: AudioEffectPlan) =>
    JSON.stringify(
      p.generatedEffectChains.map((c) => [c.id, c.clip, c.effects.map((f) => ({ ...f, id: '' }))])
    )
  if (!next.validationResult || signature(next) !== signature(plan)) throw Error('stale')
}
export function previewAudioEffectPlan(plan: AudioEffectPlan, s: Sequence, revision: number) {
  validateAudioEffectPlan(plan, s, revision)
  const b = boardFor(s),
    edits = new Map(plan.generatedEffectChains.map((c) => [c.id, c.effects]))
  b.channels = b.channels.map((c) => {
    const inserts = edits.get(c.id)
    return inserts ? { ...c, inserts, lanes: compatible({ ...c, inserts }) } : c
  })
  const updated = plan.request.channelIds.length ? writeBoard(s, b) : s
  const result = {
    ...updated,
    tracks: updated.tracks.map((t) => ({
      ...t,
      clips: t.clips.map((c) =>
        c.type === 'audio' && edits.has(c.id)
          ? { ...c, audio: { ...c.audio, rack: rack.parse(edits.get(c.id)) } }
          : c
      )
    }))
  }
  tailSamples(compile(board.parse(boardFor(result))), plan.request.hz)
  return result
}
export const applyAudioEffectPlan = previewAudioEffectPlan
export const cancelAudioEffectPlan = () => null
export const regenerateAudioEffectPlan = (p: AudioEffectPlan, s: Sequence, r: number) =>
  createAudioEffectPlan(s, r, p.request)
export const serializeAudioEffectPlan = (p: AudioEffectPlan) => JSON.stringify(p)
