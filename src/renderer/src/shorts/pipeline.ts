import { active, type Project, type MediaAsset } from '../../../shared/project'
import type { Options, Candidate } from '../../../shared/shorts/schema'
import { build } from '../../../shared/shorts/compile'
import type { Context, Analysis } from '../../../shared/shorts/context'
import { scan, focusImages } from '../../../shared/shorts/analyze'
import { nameFor, quality } from '../../../shared/shorts/report'
import { settings, type Voice } from '../../../shared/tts/model'
import { speak } from '../../../shared/ranking/script'
import { balanced } from '../../../shared/speech/model'
import { payload } from '../speech/jobs'
import { send } from '../tts/jobs'
import { ko } from '../components/engine/state'
import type { ShortState, ProductionJob } from '../../../shared/oneclick/ipc'
import { createJob } from '../../../shared/oneclick/queue'
import { outputKey } from '../../../shared/production/pipeline'
import { call, run, type Control } from '../oneclick/runner'
export async function analyze(
  p: Project,
  o: Options,
  fps: number,
  signal: AbortSignal,
  stt: boolean,
  progress: (n: number) => void
): Promise<Analysis | undefined> {
  const media = p.mediaAssets.find((m) => m.id === o.asset)
  if (!media && ['Auto', 'Subject'].includes(o.layout) && !['Quiz', 'Table', 'Script'].includes(o.mode)) {
    const focus = await focusImages(p.mediaAssets, (q) => window.studio!.rhythm(q), signal)
    return {
      focus,
      boundaries: [],
      energy: [],
      beats: [],
      tracking: [],
      hits: 0,
      blocks: Object.keys(focus).length,
      elapsed: 0
    }
  }
  if (!media || ['Quiz', 'Script', 'Images', 'Table'].includes(o.mode)) return
  const a = await scan(
    media,
    o,
    fps,
    (q) => window.studio!.rhythm(q),
    signal,
    (v) => progress(stt ? v * 0.65 : v)
  )
  if (stt && (media.type === 'audio' || media.metadata.hasAudio)) {
    const data = payload(p, 'media', media.id, { ...balanced, language: o.language }, false),
      token = crypto.randomUUID()
    const cancel = () => void window.studio!.asr({ op: 'cancel', token })
    signal.addEventListener('abort', cancel, { once: true })
    try {
      signal.throwIfAborted()
      const resp = await window.studio!.asr({ op: 'run', token, data })
      signal.throwIfAborted()
      if (!resp.result?.parts.length) throw Error(resp.error || 'speech')
      a.transcript = resp.result.parts.map((x) => ({
        start: Math.round(x.start * fps),
        end: Math.round(x.end * fps),
        text: x.text,
        confidence: x.log === null ? undefined : Math.min(1, Math.exp(x.log))
      }))
    } finally {
      signal.removeEventListener('abort', cancel)
    }
  }
  return a
}
export async function create(
  a: Context,
  c: Candidate,
  i: number,
  offline: string[],
  voices: Voice[],
  ctl: Control
) {
  const extra: MediaAsset[] = [],
    v = structuredClone(c),
    o = v.options ?? a.r.options
  if (o.audio === 'Local') {
    const voice = voices.find((x) => x.voice === o.voice && x.provider !== 'azure')
    if (!voice) throw Error('voice')
    for (const row of v.segments) {
      if (ctl.cancel || ctl.paused) throw Error('cancelled')
      row.voice = ''
      const text = row.text.trim()
      if (!text) continue
      const result = await send({
        op: 'generate',
        projectId: a.p.id,
        preview: false,
        force: false,
        input: {
          text,
          spoken: speak(text, o.language === 'ko'),
          settings: settings.parse({ ...voice, profile: 'Natural' })
        },
        ko: ko()
      })
      const asset = result.assets?.find((m) => m.id === result.take?.asset)
      if (!asset) throw Error('voice')
      if (!extra.some((m) => m.id === asset.id)) extra.push(asset)
      row.voice = asset.id
    }
    if (!extra.length) throw Error('voice')
  }
  const p = build(a, v, nameFor(o, v, i), offline, extra),
    check = quality(p)
  if (check.errors.length) throw Error(check.errors[0])
  return p
}
export type Item = ShortState['jobs'][number]
export async function exportOne(
  p: Project,
  c: Candidate,
  old: ProductionJob | undefined,
  ctl: Control,
  prepare: () => Promise<Project>,
  save: (item: Item, persist: boolean) => Promise<void>
) {
  let job = old
  const update = async (patch: Partial<ProductionJob>, persist = false) => {
    if (!job) throw Error('missing')
    job = { ...job, ...patch }
    await save({ candidateId: c.id, value: job }, persist)
  }
  try {
    let draft: Project | undefined
    if (old) {
      const found = await call({ op: 'recover', id: old.id }).catch(() => undefined)
      if (found?.outputs) {
        await update(
          { state: 'Completed', progress: 1, outputs: found.outputs, completed: Date.now(), error: '' },
          true
        )
        return
      }
      if (found?.project && active(found.project).shorts?.candidate.id === c.id) draft = found.project
    }
    if (!draft) {
      draft = await prepare()
      const r = draft.ai!.production!.creator!.request
      job = { ...createJob(r, outputKey(p)), request: r, id: r.id }
      await call({ op: 'draft', project: draft })
    }
    await run(job!, ctl, update, () => {}, draft)
  } catch (e) {
    const error = e instanceof Error ? e.message : 'verify'
    if (job)
      await update(
        {
          state: ctl.paused ? 'Paused' : ctl.cancel || error === 'cancelled' ? 'Cancelled' : 'Failed',
          error: error.slice(0, 140)
        },
        true
      )
    throw e
  }
}
