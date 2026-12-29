import { digest } from '../duck/model'
import { type ProductionJob } from './ipc'
import { type Request } from './model'
export const identity = (r: Request) =>
  digest([{ ...r, id: '', createdAt: 0, projectId: '', approved: false }])
export function createJob(r: Request, revision: string): ProductionJob {
  const request = { ...r, projectId: crypto.randomUUID(), id: crypto.randomUUID(), createdAt: Date.now() }
  return {
    id: request.id,
    request,
    revision,
    state: 'Queued',
    started: 0,
    completed: 0,
    progress: 0,
    attempts: 0,
    error: '',
    outputs: [],
    priority: 0,
    stage: 'plan',
    done: 0,
    total: 0
  }
}
export function restore(job: ProductionJob): ProductionJob {
  return ['Running', 'Rendering'].includes(job.state) ? { ...job, state: 'Paused', stage: 'recovered' } : job
}
export function pending(jobs: ProductionJob[]) {
  return jobs.filter((j) => j.state === 'Queued').sort((a, b) => b.priority - a.priority)
}
export function progress(done: number, total: number, render?: number) {
  return render === undefined
    ? Math.min(0.44, (0.44 * done) / Math.max(1, total))
    : 0.5 + 0.49 * Math.max(0, Math.min(1, render))
}
export function changed(a: Request, b: Request) {
  const out = new Set<string>()
  const add = (...x: string[]) => x.forEach((v) => out.add(v))
  if (a.script !== b.script || a.voice !== b.voice || a.speed !== b.speed) add('Voice', 'Captions', 'Timing')
  if (a.data !== b.data) add('Ranking', 'Charts', 'Voice', 'Captions', 'Timing')
  if (a.music !== b.music) add('Mix', 'Editing')
  if (digest(a.assets) !== digest(b.assets) || digest(a.overrides) !== digest(b.overrides))
    add('Media', 'Camera', 'Graphics', 'Captions')
  if (identity(a) !== identity(b)) add('Review', 'Export')
  return [...out]
}
