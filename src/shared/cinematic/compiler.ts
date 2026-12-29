import { active, projectSchema, type Project, type Sequence } from '../project'
import { camera } from '../camera/model'
import { projectCameras } from '../camera/plan'
import { linkCopy } from '../director/duplicate'
import { digest, revision, mediaRevision } from '../duck/model'
import { validateAudioAutomationPlan } from '../duck/plan'
import { reflow } from '../graphics/layout'
import { analyzeSequence } from './analyze'
import { safety } from './safety'
import type { CinematicCameraPlan } from './planner'
import { clamp } from './schema'
export function applyPlans(
  p: Project,
  plans: CinematicCameraPlan[],
  offline: string[] = [],
  duplicate?: (s: Sequence) => Sequence,
  live?: import('../director/model').Version
) {
  const a = analyzeSequence(p, offline, live),
    ids = new Set<string>(),
    format = plans[0]?.format
  if (
    !plans.length ||
    !Number.isInteger(format.width) ||
    !Number.isInteger(format.height) ||
    format.width < 2 ||
    format.height < 2
  )
    throw Error('range')
  const resize = a.format.width !== format.width || a.format.height !== format.height
  if (resize && !duplicate) throw Error('duplicate')
  const changes = plans.map((q) => {
    const c = camera.parse(q.camera),
      d = c.direction,
      r = a.rows.find((y) => y.c.id === d?.clipId)
    if (
      !d ||
      !r ||
      d.projectId !== p.id ||
      d.sequenceId !== a.x.s.id ||
      d.sourceRevision !== a.revision ||
      d.sceneId !== r.sceneId ||
      ids.has(d.clipId) ||
      q.format.width !== format.width ||
      q.format.height !== format.height
    )
      throw Error('stale')
    const old = r.c.camera
    if (
      q.status !== 'Approved' ||
      r.missing ||
      r.locked ||
      (r.protected && !old?.direction) ||
      (old?.direction?.manual && !d.manual) ||
      old?.poses.some(
        (x) =>
          x.locked &&
          digest({ ...x, locked: false }) !==
            digest({ ...c.poses.find((y) => y.uid === x.uid), locked: false })
      ) ||
      old?.direction?.subjects.some(
        (s) =>
          s.locked &&
          digest({ ...s, locked: false }) !==
            digest({ ...d.subjects.find((x) => x.id === s.id), locked: false })
      )
    )
      throw Error('locked')
    if (
      d.depth &&
      (r.c.type !== 'image' ||
        c.layers.length ||
        (d.depth.asset &&
          (!p.mediaAssets.some((m) => m.id === d.depth!.asset && m.type === 'image') ||
            offline.includes(d.depth.asset))))
    )
      throw Error('depth')
    if (safety(r, c, format, a.fps).some((w) => w.severity === 'Error')) throw Error('unsafe')
    ids.add(d.clipId)
    return [d.clipId, c] as const
  })
  const out = projectCameras(p, new Map(changes)),
    s = active(out)
  if (duplicate) {
    const copy = duplicate(s)
    linkCopy(out, s, copy)
    copy.settings = { ...a.format, width: format.width, height: format.height }
    for (const t of copy.tracks)
      for (const c of t.clips) {
        if (resize && !t.locked && c.type === 'text' && c.text.motionGraphic && !c.text.motionGraphic.locked)
          c.text.motionGraphic = reflow(c.text.motionGraphic, format)
        if (c.camera?.direction)
          c.camera.direction = { ...c.camera.direction, sequenceId: copy.id, clipId: c.id }
        if (
          resize &&
          !t.locked &&
          c.type === 'text' &&
          c.text.design &&
          !c.animation &&
          !c.keyframes.length
        ) {
          const b = c.text.design.box
          b.w = Math.min(0.84, b.w)
          b.x = clamp(b.x, 0.08 + b.w / 2, 0.92 - b.w / 2)
          b.y = clamp(b.y, 0.12, 0.74)
          c.text.size = Math.max(1, Math.round(c.text.size * Math.min(1, format.width / a.format.width)))
        }
      }
    if (resize)
      for (const t of copy.captions?.tracks ?? [])
        if (!t.locked)
          for (const cue of t.cues)
            if (!cue.locked) cue.position = { x: 0.5, y: format.height > format.width ? 0.76 : 0.84 }
    out.sequences = [...p.sequences, copy]
    out.activeSequenceId = copy.id
    if (copy.autoMix?.config.enabled) {
      if (s.autoMix?.mediaRevision && s.autoMix.mediaRevision !== mediaRevision(p))
        throw Error('staleAutoMix')
      copy.autoMix = validateAudioAutomationPlan({ ...copy.autoMix, sourceRevision: revision(copy) }, copy)
    }
  }
  return projectSchema.parse({ ...out, updatedAt: new Date().toISOString() })
}
