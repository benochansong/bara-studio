import { compile } from '../../../shared/ranking/compile'
import { plan, type Scope } from '../../../shared/ranking/planning'
import { type RankingProject } from '../../../shared/ranking/model'
import type { Project } from '../../../shared/project'
export type Work = {
  p: Project
  r: RankingProject
  scope: Scope
  selected: string
  offline: string[]
  apply: boolean
}
self.onmessage = ({ data: q }: MessageEvent<Work>) => {
  try {
    self.postMessage(
      q.apply
        ? { project: compile(q.p, q.r, q.offline) }
        : { draft: plan(q.p, q.r, q.scope, q.selected, q.offline) }
    )
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'error' })
  }
}
