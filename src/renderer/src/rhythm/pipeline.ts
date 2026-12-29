import { active, contentLength, projectSchema, type Project } from '../../../shared/project'
import { analyzeSequence, revision } from '../../../shared/rhythm/context'
import { generateEditingPlan } from '../../../shared/rhythm/director'
import { initial } from '../../../shared/rhythm/profiles'
import {
  config,
  type EditingPlan,
  type EditingContext,
  type Profile,
  type Config,
  type Region,
  type Signal
} from '../../../shared/rhythm/model'
import { checkLinks } from '../../../shared/transitions/timing'
import { applyEditingPlan, previewEditingPlan } from './compile'
import { AnalysisJob, validateEditingPlan } from './jobs'
export {
  analyzeSequence,
  generateEditingPlan,
  applyEditingPlan,
  previewEditingPlan,
  AnalysisJob,
  validateEditingPlan
}
export type AutoEditingRequest = {
  projectId: string
  sequenceId: string
  sourceRevision: string
  contentType: string
  targetDuration: number
  targetAudience: string
  editingProfile: Profile
  automationMode: Config['mode']
  narrationPriority: boolean
  beatSyncEnabled: boolean
  silenceRemovalEnabled: boolean
  autoTransitionEnabled: boolean
  autoBRollEnabled: boolean
  rhythmOptimizationEnabled: boolean
  protectedRegions: Region[]
  qualityRequirements: string[]
  allowed?: string[]
  scope?: string[]
}
export function optimizeRhythm(
  p: Project,
  r: AutoEditingRequest,
  signals: Signal[] = [],
  offline: string[] = []
) {
  if (p.id !== r.projectId || active(p).id !== r.sequenceId || revision(p) !== r.sourceRevision)
    throw Error('Stale')
  const c = initial()
  c.mode = r.automationMode
  c.profile = r.editingProfile
  c.regions = r.protectedRegions
  c.allowed = r.allowed ?? []
  c.scope = r.scope ?? []
  c.features = ['Scene', 'Smart', 'Quality']
  if (r.beatSyncEnabled) c.features.push('Beat')
  if (r.silenceRemovalEnabled) c.features.push('Silence')
  if (r.autoTransitionEnabled) c.features.push('Transition')
  if (r.autoBRollEnabled) c.features.push('BRoll')
  if (r.rhythmOptimizationEnabled) c.features.push('Rhythm')
  const opt = config.parse(c)
  const x = analyzeSequence(p, opt, signals, offline)
  return { x, q: generateEditingPlan(p, x, opt) }
}
export function validateFinalSequence(p: Project, offline: string[] = []) {
  const s = active(p)
  return [
    !contentLength(s) && 'Empty',
    !projectSchema.safeParse(p).success && 'Invalid',
    !checkLinks(p) && 'Conflict',
    s.tracks.some((t) => t.clips.some((c) => c.assetId && offline.includes(c.assetId))) && 'Offline'
  ].filter((x): x is string => !!x)
}
export function prepareExport(p: Project, x: EditingContext, q: EditingPlan, offline: string[] = []) {
  const s = active(p),
    checkpoint = s.rhythm?.checkpoint
  const saved = checkpoint?.id === q.id && checkpoint.applied === revision(p) ? checkpoint : q
  const applied = saved.decisions.filter((d) => d.state === 'Applied'),
    rejected = saved.decisions.filter((d) => d.state === 'Rejected')
  const unresolvedIssues = saved.decisions
    .filter((d) => d.state === 'Pending' || d.state === 'Approved')
    .map((d) => d.id)
  const validationResults = validateFinalSequence(p, offline)
  if (s.id !== q.sequenceId || revision(p) !== (saved.applied ?? q.revision) || x.revision !== q.revision)
    validationResults.push('Stale')
  return {
    editingPlanId: q.id,
    sequenceId: s.id,
    appliedDecisions: applied.map((v) => v.id),
    rejectedDecisions: rejected.map((v) => v.id),
    originalDuration: x.duration,
    finalDuration: contentLength(s),
    addedCuts: applied.filter((v) => ['Scene', 'Smart'].includes(v.kind)).length,
    removedSilence: -applied.reduce((sum, v) => sum + v.delta, 0),
    addedTransitions: applied.filter((v) => v.kind === 'Transition').length,
    addedBRoll: applied.filter((v) => v.kind === 'BRoll').length,
    adjustedScenes: [...new Set(applied.map((v) => v.target))],
    validationResults,
    warnings: q.warnings,
    unresolvedIssues,
    readyForExport: !validationResults.length && !unresolvedIssues.length && !q.warnings.includes('Offline')
  }
}
export type AutoEditingResult = ReturnType<typeof prepareExport>
