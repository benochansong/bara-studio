import { resolve } from 'node:path'
import { inspectMedia } from '../../src/main/media/analysis'
import { newProject, active, type Project } from '../../src/shared/project'
import { applyCommand, type Command, type Placement } from '../../src/renderer/src/timeline/commands'
import { createPlacementPlan, type Request } from '../../src/renderer/src/timeline/placement'
import type { Edit } from '../../src/renderer/src/timeline/editing'
import { describe } from '../../src/renderer/src/history/labels'
import { record } from '../../src/renderer/src/history/core'
import { defaults, startHistory } from '../../src/renderer/src/history/model'
export const p = newProject()
for (const n of ['frames.mp4', 'alpha.png', 'tone.wav'])
  p.mediaAssets.push(await inspectMedia(resolve('tests/fixtures', n)))
Object.assign(p.mediaAssets[0].metadata, { hasAudio: true, frameRate: 30, duration: 5 })
export const clips = (q: Project, id = 'V1') => active(q).tracks.find((t) => t.id === id)!.clips
export const src = (i = 0, start = 0, video = 'V1'): Placement => ({
  payload: { kind: 'bara-media', projectId: p.id, assetIds: [p.mediaAssets[i].id] },
  start,
  video,
  audio: 'A1',
  seconds: 1,
  mode: 'bothAV'
})
export const cmd = (q: Project, c: Command) => applyCommand(q, c).project
export const place = (q: Project, request: Request): Command => ({
  type: 'placement',
  plan: createPlacementPlan(q, request),
  confirmed: true
})
export const edit = (q: Project, op: Edit): Command => ({
  type: 'edit',
  sequenceId: active(q).id,
  op,
  confirmed: true
})
export const cut = (q: Project, frame: number) =>
  edit(q, { kind: 'split', ids: clips(q).map((c) => c.id), frame, linked: true })
export const added = cmd(p, { type: 'place', input: src() })
clips(added)[0].effects = [{ id: 'fx', enabled: true, type: 'level', params: { amount: 0.4 } }]
clips(added)[0].keyframes = [{ frame: 12, property: 'x', value: 33 }]
const two = cmd(added, cut(added, 50))
export const three = cmd(two, cut(two, 100))
export function act(q: Project, c: Command, h = startHistory(q)) {
  const next = cmd(q, c)
  return { project: next, history: record(h, q, next, describe(q, c), defaults) }
}
