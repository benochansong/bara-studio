import { active, type Project } from '../../../shared/project'
import { type Request, type Shot } from '../../../shared/oneclick/model'
import { finish } from '../../../shared/oneclick/finish'
import { initial, style } from '../../../shared/rhythm/profiles'
import { generateEditingPlan } from '../../../shared/rhythm/director'
import { analyzeSequence } from '../../../shared/rhythm/context'
import { applyEditingPlan, checkpoint } from '../rhythm/compile'
export function post(
  p: Project,
  r: Request,
  sourceRevision: string,
  start: number,
  offline: string[] = [],
  scenes?: Shot[],
  notes: string[] = []
) {
  let result = p
  if (r.auto.includes('Editing')) {
    const opt = initial()
    opt.profile = style(r.editingStyle)
    opt.features = ['Transition', 'Quality', 'Rhythm']
    if (r.auto.includes('Camera')) opt.features.push('Camera')
    const x = analyzeSequence(p, opt, [], offline)
    // Creator's full-shot information cards sit above V1. Their timestamps
    // stay fixed during picture transitions. Keep titles, charts and locks protected.
    if (scenes && r.inputType !== 'Existing' && !active(p).ranking) {
      const ids = new Set(scenes.map((s) => s.id))
      const cards = active(p)
        .tracks.find((t) => t.id === 'V3')
        ?.clips.filter(
          (c) => c.type === 'text' && c.text.motionGraphic && ids.has(c.text.motionGraphic.sceneId ?? '')
        )
      const spans = new Set(cards?.map((c) => c.startFrame + '/' + (c.startFrame + c.durationFrames)))
      const chapters = new Set(
        scenes
          .filter((c, i) => !c.locked && (i === 0 || c.chapter !== scenes[i - 1].chapter))
          .map((c) => c.start + '/' + (c.start + c.frames))
      )
      x.regions = x.regions.filter((q) => {
        const span = q.start + '/' + q.end
        // tracks() also emits chapter markers. These are not user edit locks.
        if (q.reason === 'Manual' && chapters.has(span)) return false
        return q.locked || q.reason !== 'Title' || !spans.has(span)
      })
      for (const shot of scenes)
        if (shot.locked)
          x.regions.push({ start: shot.start, end: shot.start + shot.frames, reason: 'Locked', locked: true })
    }
    const q = generateEditingPlan(p, x, opt)
    if (r.inputType !== 'Existing' && q.decisions.length) {
      for (const d of q.decisions) d.state = 'Approved'
      result = applyEditingPlan(p, x, q)
    } else result = checkpoint(p, q)
  }
  return finish(result, r, sourceRevision, start, offline, scenes, notes)
}
