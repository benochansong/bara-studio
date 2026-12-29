import { z } from 'zod'
import { active, type Project, type TimelineClip } from '../project'
import { grade, uid, stats, type Grade, type Stats } from './model'
import { average } from './analysis'
import { automatic, stabilize, type Sample, type Match, type Targets } from './auto'
import { rebaseGrades } from './curves'
export const policies = ['preserve', 'replace', 'append', 'unedited', 'autoOnly'] as const
export const methods = ['auto', 'reference', 'average', 'selected', 'same', 'preset', 'lut'] as const
export interface Request {
  ids: string[]
  method: (typeof methods)[number]
  policy: (typeof policies)[number]
  style: number
  strength: number
  mode: Match
  ref?: Stats
  referenceAssetId?: string
  stack?: Grade[]
  custom?: Targets
}
const id = z.string().min(1).max(255)
const result = z.object({ id, frames: z.array(z.object({ frame: z.int().nonnegative(), stats })).max(32) })
const schema = z.object({
  planId: id,
  schemaVersion: z.literal(1),
  projectId: id,
  sequenceId: id,
  sourceRevision: z.int(),
  targetClipIds: z.array(id),
  referenceAssetId: id.optional(),
  colorStyle: z.int().min(0).max(14),
  strength: z.number().min(0).max(1),
  method: z.enum(methods),
  policy: z.enum(policies),
  analysisResults: z.array(result),
  generatedGrades: z.array(z.object({ id, stack: z.array(grade).min(1).max(32) })).max(5000),
  generatedKeyframes: z.int(),
  preservedGrades: z.array(id),
  warnings: z.array(z.string()),
  conflicts: z.array(id),
  validationResult: z.boolean(),
  existing: z.int()
})
export type ColorPlan = z.infer<typeof schema>
export function visual(p: Project) {
  return active(p)
    .tracks.filter((t) => t.kind === 'video')
    .flatMap((t) => t.clips.flatMap((c) => (c.type === 'video' || c.type === 'image' ? [{ c, t }] : [])))
}
function allowed(c: TimelineClip, policy: Request['policy']) {
  const a = c.grades ?? []
  if (
    policy !== 'append' &&
    a.some(
      (g) =>
        g.mask && (g.mask.kind === 'tracking' || ['cover', 'mosaic', 'blur'].includes(g.mask.operation ?? ''))
    )
  )
    return false
  if (policy === 'autoOnly') return a.some((g) => !!g.auto)
  return policy === 'append' || policy === 'replace' || !a.length
}
export function createColorPlan(p: Project, revision: number, q: Request, frames: Map<string, Sample[]>) {
  const all = new Map(visual(p).map((v) => [v.c.id, v]))
  const plan: ColorPlan = {
    planId: uid(),
    projectId: p.id,
    sequenceId: active(p).id,
    sourceRevision: revision,
    schemaVersion: 1,
    targetClipIds: [...new Set(q.ids)],
    method: q.method,
    policy: q.policy,
    colorStyle: q.style,
    strength: q.strength,
    referenceAssetId: q.referenceAssetId,
    analysisResults: [],
    generatedGrades: [],
    preservedGrades: [],
    conflicts: [],
    warnings: [],
    generatedKeyframes: 0,
    validationResult: false,
    existing: 0
  }
  const direct = ['same', 'preset', 'lut'].includes(q.method)
  const group = q.ids.flatMap((id) => frames.get(id)?.map((f) => f.stats) ?? [])
  const ref =
    q.method === 'average' && group.length ? average(group) : q.method === 'auto' ? undefined : q.ref
  if (!direct && q.method !== 'auto' && !ref) throw Error('reference')
  for (const id of plan.targetClipIds) {
    const v = all.get(id)
    if (v?.c.grades?.length) plan.existing++
    if (!v || v.t.locked || !allowed(v.c, q.policy)) {
      plan.preservedGrades.push(id)
      continue
    }
    const samples = frames.get(id) ?? []
    if (!direct && (!samples.length || samples.some((m) => !m.stats.count))) {
      plan.conflicts.push(id)
      continue
    }
    let stack: Grade[]
    if (direct) {
      if (!q.stack?.length) throw Error('empty')
      stack = rebaseGrades(q.stack, id)!.map((g) => ({ ...g, intensity: g.intensity * q.strength }))
    } else {
      plan.analysisResults.push({ id, frames: samples })
      const g = stabilize(samples, (s) => automatic(id, s, q.style, q.strength, q.mode, ref, q.custom))
      if (g.auto) g.auto.ref = q.referenceAssetId
      if (g.auto!.confidence < 0.45 || Math.abs(g.basic.exposure) > 1 || g.animationChannels.length)
        plan.warnings.push(id)
      stack = [g]
    }
    plan.generatedKeyframes += stack.reduce(
      (a, g) => a + g.animationChannels.reduce((s, k) => s + k.keys.length, 0),
      0
    )
    plan.generatedGrades.push({ id, stack })
  }
  plan.validationResult = !!plan.generatedGrades.length && !plan.conflicts.length
  return schema.parse(plan)
}
export function validateColorPlan(p: Project, revision: number, input: ColorPlan) {
  const plan = schema.parse(input)
  const all = new Map(visual(p).map((v) => [v.c.id, v]))
  if (
    !plan.validationResult ||
    plan.conflicts.length ||
    !plan.generatedGrades.length ||
    p.id !== plan.projectId ||
    active(p).id !== plan.sequenceId ||
    revision !== plan.sourceRevision
  )
    throw Error('stale')
  const seen = new Set<string>(),
    target = new Set(plan.targetClipIds)
  for (const { id, stack } of plan.generatedGrades) {
    const v = all.get(id)
    if (
      !target.has(id) ||
      seen.has(id) ||
      !v ||
      v.t.locked ||
      !allowed(v.c, plan.policy) ||
      stack.some((g) => g.clipId !== id || (g.lut.id && !p.colors?.luts.some((l) => l.id === g.lut.id)))
    )
      throw Error('stale')
    seen.add(id)
  }
  return plan
}
export function applyColorPlan(p: Project, revision: number, input: ColorPlan): Project {
  const q = validateColorPlan(p, revision, input)
  const map = new Map(q.generatedGrades.map((v) => [v.id, v.stack]))
  return {
    ...p,
    sequences: p.sequences.map((s) =>
      s.id !== q.sequenceId
        ? s
        : {
            ...s,
            tracks: s.tracks.map((t) => ({
              ...t,
              clips: t.clips.map((c) => {
                const v = map.get(c.id)
                if (!v) return c
                const base =
                  q.policy === 'append'
                    ? (c.grades ?? [])
                    : q.policy === 'autoOnly'
                      ? (c.grades?.filter((g) => !g.auto) ?? [])
                      : []
                if (base.length + v.length > 32) throw Error('large')
                return { ...c, grades: [...base, ...v] }
              })
            }))
          }
    )
  }
}
export const previewColorPlan = applyColorPlan
export const cancelColorPlan = (q: ColorPlan) => ({ ...q, validationResult: false, generatedGrades: [] })
export const regenerateColorPlan = createColorPlan
export const serializeColorPlan = (p: ColorPlan) => JSON.stringify(schema.parse(p))
