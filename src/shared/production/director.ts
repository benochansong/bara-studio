import type { Project } from '../project'
import { locked } from '../storyboard/model'
import { outputKey } from './pipeline'

// A read-only projection for proposals. The editor remains the sole owner of edits.
export function directionBrief(p: Project) {
  const plan = p.ai?.production
  if (!plan || plan.sequence !== p.activeSequenceId) throw Error('stale')
  const k = plan.config,
    b = p.ai?.storyboard
  return {
    v: 1 as const,
    production: plan.id,
    revision: plan.rev,
    outputRevision: outputKey(p),
    topic: k.topic,
    audience: k.audience,
    channel: k.channel,
    look: k.look,
    tone: k.voice,
    preferences: {
      pace: k.pace,
      motion: k.motion,
      transition: k.transition,
      graphics: k.graphics,
      captions: k.caption
    },
    selections: (p.ai?.stock?.links ?? []).map((x) => ({ ...x })),
    scenes: (b?.scenes ?? []).map((s) => ({
      scene: s.id,
      chapter: s.chapter,
      start: s.start,
      end: s.end,
      importance: s.priority,
      roles: [...s.roles],
      protected: !!b && (s.manual || locked(b, s)),
      emotion: null as string | null,
      shots: s.shots.map((h) => ({
        shot: h.id,
        frames: h.frames,
        camera: h.camera,
        motion: h.motion,
        intensity: h.intensity,
        transition: h.transition,
        graphic: h.graphic,
        asset: h.asset,
        protected: h.manual || h.review === 'Approved'
      }))
    }))
  }
}
export type DirectionBrief = ReturnType<typeof directionBrief>
export interface DirectionPlanner {
  propose(
    input: Readonly<DirectionBrief>,
    signal: AbortSignal
  ): Promise<{
    production: string
    revision: number
    outputRevision: string
    suggestions: {
      scene: string
      reason: string
      intensity?: number
      emotion?: string
      transition?: string
    }[]
  }>
}
