import { z } from 'zod'
import { active, type Project } from '../project'
import { freshGrade, mask } from './model'
import { visual } from './plan'
import type { Region } from './mask'
const id = z.string().min(1).max(255)
const intent = z.strictObject({
  schemaVersion: z.literal(1),
  projectId: id,
  sequenceId: id,
  sourceRevision: z.int().min(0),
  ids: z
    .array(id)
    .min(1)
    .max(5000)
    .refine((v) => v.length === new Set(v).size),
  mask,
  cancelled: z.boolean()
})
export type MaskPlan = z.infer<typeof intent>
export function createMaskPlan(p: Project, revision: number, ids: string[], region: Region): MaskPlan {
  return intent.parse({
    schemaVersion: 1,
    projectId: p.id,
    sequenceId: active(p).id,
    sourceRevision: revision,
    ids,
    mask: { ...region, reviewed: false },
    cancelled: false
  })
}
export function validateMaskPlan(p: Project, revision: number, input: MaskPlan) {
  const plan = intent.parse(input)
  if (
    plan.cancelled ||
    p.id !== plan.projectId ||
    active(p).id !== plan.sequenceId ||
    plan.sourceRevision !== revision
  )
    throw Error('stale')
  const index = new Map(visual(p).map((v) => [v.c.id, v]))
  for (const id of plan.ids) {
    const item = index.get(id)
    if (!item || item.t.locked || item.c.grades?.some((g) => g.mask)) throw Error('locked')
    if ((item.c.grades?.length ?? 0) >= 32) throw Error('large')
    if (plan.mask.kind === 'tracking' && (item.c.type !== 'video' || plan.ids.length !== 1))
      throw Error('maskSource')
  }
  return plan
}
export function previewMaskPlan(p: Project, revision: number, input: MaskPlan) {
  const plan = validateMaskPlan(p, revision, input)
  const targets = new Set(plan.ids)
  return {
    ...p,
    sequences: p.sequences.map((s) =>
      s.id !== plan.sequenceId
        ? s
        : {
            ...s,
            tracks: s.tracks.map((t) => ({
              ...t,
              clips: t.clips.map((c) =>
                !targets.has(c.id)
                  ? c
                  : {
                      ...c,
                      grades: [
                        ...(c.grades ?? []),
                        { ...freshGrade(c.id), mask: { ...plan.mask, reviewed: false } }
                      ]
                    }
              )
            }))
          }
    )
  }
}
export const applyMaskPlan = previewMaskPlan
export const cancelMaskPlan = (v: MaskPlan) => ({ ...v, cancelled: true })
export const serializeMaskPlan = (v: MaskPlan) => JSON.stringify(intent.parse(v))
export function restoreMaskPlan(p: Project, revision: number, json: string) {
  if (json.length > 4e6) throw Error('large')
  return validateMaskPlan(p, revision, intent.parse(JSON.parse(json)))
}

// Relink may select an entirely different subject at the same source time.
export function invalidateMaskReview(p: Project, asset: string) {
  return p.sequences.map((s) => {
    const affected = new Set(
      s.tracks.flatMap((t) =>
        t.clips.filter((c) => c.assetId === asset || c.camera?.layers.some((v) => v.assetId === asset))
      )
    )
    if (!affected.size) return s
    const clear = (g: import('./model').Grade) =>
      g.mask?.reviewed ? { ...g, mask: { ...g.mask, reviewed: false } } : g
    return {
      ...s,
      adjustments: s.adjustments?.map((a) => ({ ...a, grades: a.grades.map(clear) })),
      tracks: s.tracks.map((t) => ({
        ...t,
        clips: t.clips.map((c) => (affected.has(c) && c.grades ? { ...c, grades: c.grades.map(clear) } : c))
      }))
    }
  })
}
