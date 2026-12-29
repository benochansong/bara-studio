import { capture } from '../recovery/state'
import { type Project } from '../../../shared/project'
import { type Query, type Reply, type Library, type ProductionJob } from '../../../shared/oneclick/ipc'
import { progress } from '../../../shared/oneclick/queue'
import { gate } from '../../../shared/oneclick/gate'
import { outputKey, snapshot } from '../../../shared/production/pipeline'
import { useProjectStore } from '../stores/editor'
import { send, project } from '../tts/jobs'
import { ko, session } from '../components/engine/state'
import { produce } from './produce'
export async function call(q: Query): Promise<Reply> {
  const out = await window.studio?.creator(q)
  if (!out || out.error) throw Error(out?.error || 'access')
  return out
}
let writing = Promise.resolve()
export function saveLibrary(value: Library) {
  writing = writing
    .catch(() => {})
    .then(async () => {
      await call({ op: 'store', value })
    })
  return writing
}
export type Control = { paused: boolean; cancel: boolean; all: boolean }
export type Update = (patch: Partial<ProductionJob>, save?: boolean) => Promise<void>
const sleep = (n: number) => new Promise((ok) => setTimeout(ok, n))
export async function run(
  job: ProductionJob,
  ctl: Control,
  update: Update,
  show: (p: Project) => void,
  review?: Project,
  preview = false
) {
  const r = job.request,
    p = project(),
    offline = useProjectStore.getState().offline
  const source = () => {
    if (project() !== p || p.id !== r.sourceId || job.revision !== outputKey(p)) throw Error('stale')
  }
  source()
  await capture('ai')
  source()
  const pause = async () => {
    const waiting = ctl.paused
    if (waiting) await update({ state: 'Paused' }, true)
    while (ctl.paused && !ctl.cancel) await sleep(150)
    if (ctl.cancel) throw Error('cancelled')
    if (project() !== p) throw Error('stale')
    if (waiting) await update({ state: 'Running' }, true)
  }
  const start = Date.now()
  await update(
    {
      started: start,
      completed: 0,
      eta: undefined,
      attempts: job.attempts + 1,
      state: 'Running',
      stage: 'plan',
      error: '',
      progress: 0
    },
    true
  )
  let draft = review
  if (!draft && job.attempts) {
    const result = await call({ op: 'recover', id: job.id }).catch(() => undefined)
    if (result?.outputs) {
      await update(
        { state: 'Completed', stage: 'done', outputs: result.outputs, progress: 1, completed: Date.now() },
        true
      )
      return
    }
    if (
      result?.project?.ai?.production?.creator?.sourceRevision === job.revision &&
      result.project.ai.production.creator.request.narration !== 'Local'
    )
      draft = result.project
  }
  if (!draft) {
    const voice =
      r.narration === 'Local'
        ? (await send({ op: 'localVoices', ko: ko() })).voices?.find(
            (v) => v.voice === r.voice && v.provider !== 'azure'
          )
        : undefined
    if (r.narration === 'Local' && !voice) throw Error('voice')
    await pause()
    draft = await produce(p, r, {
      offline,
      voice,
      speak: async (input) => {
        await pause()
        const result = await send({
          op: 'generate',
          projectId: p.id,
          input,
          preview: false,
          force: false,
          ko: ko()
        })
        const a = result.assets?.find((v) => v.id === result.take?.asset)
        if (!a) throw Error('voice')
        return a
      },
      tick: async (i, n) => {
        await pause()
        await update(
          { state: 'Running', stage: voice ? 'voice' : 'board', done: i, total: n, progress: progress(i, n) },
          !!voice || i === n
        )
        if (i % 8 === 0) await sleep(0)
      }
    })
  }
  await pause()
  source()
  const ctx = draft.ai!.production!.creator!
  if (ctx.request.id !== job.id || ctx.sourceRevision !== job.revision || ctx.revision !== outputKey(draft))
    throw Error('stale')
  const result = gate(draft, offline)
  show(draft)
  await call({ op: 'draft', project: draft })
  if (!r.approved || result.blocked) {
    await update(
      { state: 'Review', stage: 'quality', progress: 0.5, error: result.blocked ? 'review' : '' },
      true
    )
    return
  }
  const accepted = structuredClone(draft)
  accepted.ai!.production!.creator!.request.approved = true
  accepted.ai!.production!.creator!.reviewed = ctx.revision
  const ready = snapshot(accepted, offline, 'approve', 0)
  show(ready)
  await update({ state: 'Rendering', stage: 'save', progress: 0.5 }, true)
  await pause()
  source()
  const launch = await call({ op: 'start', project: ready, ko: ko(), session: session(), preview })
  let outputs = launch.outputs,
    aborted = false
  while (!outputs) {
    if ((ctl.cancel || ctl.paused) && !aborted) {
      aborted = true
      await call({ op: 'cancel', id: job.id })
    }
    await sleep(450)
    let status: Reply
    try {
      status = await call({ op: 'status', id: job.id })
    } catch (e) {
      if (aborted && ctl.paused && !ctl.cancel) {
        await update({ state: 'Paused', stage: 'recovered', progress: 0.5 }, true)
        return
      }
      throw e
    }
    if (!status.outputs && status.progress === undefined) throw Error('verify')
    outputs = status.outputs
    await update({
      stage: 'render',
      eta: status.eta != null && Number.isFinite(status.eta) ? Math.max(0, status.eta) : undefined,
      progress: progress(0, 1, status.progress ?? 0)
    })
  }
  await update(
    {
      state: preview ? 'Review' : 'Completed',
      stage: preview ? 'preview' : 'done',
      completed: Date.now(),
      progress: preview ? 0.5 : 1,
      outputs
    },
    true
  )
}
