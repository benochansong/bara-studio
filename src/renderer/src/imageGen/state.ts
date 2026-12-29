import { create } from 'zustand'
import {
  type Params,
  type Job,
  type Answer,
  type Progress,
  type Command,
  type Status,
  type Library,
  type Mask,
  type Result,
  defaults,
  empty,
  library
} from '../../../shared/imageGen/model'
import {
  make,
  register,
  retryJob,
  targets,
  inputs,
  recover,
  upsert,
  stale,
  type Scope
} from '../../../shared/imageGen/plan'
import { sources, type Source } from '../../../shared/visualPrompt/direction'
import { cloud } from '../../../shared/imageGen/workflow'
import { empty as emptyAI } from '../../../shared/ai/project'
import { stable } from '../../../shared/sync/model'
import { type Project } from '../../../shared/project'
import { useProjectStore, publish } from '../stores/editor'
import { ko } from '../components/engine/state'
import { begin } from '../audio/work'
import { call } from '../ai/state'
export const tabs = [
  'Generate',
  'Batch',
  'Character',
  'Edit',
  'Gallery',
  'Compare',
  'Queue',
  'Models',
  'Settings'
] as const
const store = useProjectStore.getState
export const project = () => store().project
export const data = () => project().ai?.images ?? empty()
export const rows = () => {
  const b = project().ai?.storyboard
  return b ? sources(b) : []
}
const initial = () => ({
  tab: 'Generate' as (typeof tabs)[number],
  p: defaults(),
  profile: 'Balanced',
  shot: '',
  scope: 'Planned' as Scope,
  selection: [] as string[],
  ref: '',
  parent: '',
  mask: undefined as Mask | undefined,
  character: '',
  prompt: '',
  negative: '',
  count: 1,
  limit: 0,
  parallel: 1,
  mode: 'Standard',
  chosen: '',
  compare: [] as string[],
  bulk: [] as string[],
  filter: '',
  full: false,
  status: undefined as Status | undefined,
  error: '',
  info: '',
  busy: false,
  paused: false,
  progress: {} as Record<string, Progress>,
  queue: [] as Job[],
  started: 0,
  preview: undefined as { list: Job[]; reply: Answer; session: string; signature: string } | undefined
})
export const ui = create(initial),
  set = ui.setState
export const t = (en: string, kr: string) => (ko() ? kr : en)
export const session = () => store().history.sessionId
export const toggle = (list: string[], id: string) =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id]
export function select(v?: Source) {
  const { a } = inputs(project(), v)
  set({
    shot: v?.h.id ?? '',
    prompt: a?.en ?? '',
    negative: a?.negative ?? '',
    parent: '',
    ref: '',
    mask: undefined,
    tab: 'Generate',
    error: '',
    character: '',
    p: {
      ...ui.getState().p,
      tool: 'Generate',
      ...(['Upscale', 'Resize'].includes(ui.getState().p.tool)
        ? {
            provider: 'ComfyUI' as const,
            model: ui.getState().status?.models.CheckpointLoaderSimple?.[0] ?? ''
          }
        : {})
    }
  })
}
export function init(shot = '') {
  const b = data()
  if (ui.getState().busy) {
    set({ tab: 'Queue' })
    return
  }
  set({ p: b.settings })
  select(rows().find((x) => x.h.id === shot) ?? rows()[0])
}
export function settings(p: Partial<Params>) {
  set((u) => ({ p: { ...u.p, ...p }, ...(p.server ? { status: undefined } : {}), preview: undefined }))
}
export function save(p: Project, key?: string) {
  if (p.ai?.images) library.parse(p.ai.images)
  if (new TextEncoder().encode(JSON.stringify(p)).length > 16500000) throw Error('size')
  if (!publish(p, { type: 'ai', label: 'aiScript', mergeKey: key })) throw Error('history')
}
export function write(images: Library, key?: string) {
  const p = project()
  save({ ...p, ai: { ...(p.ai ?? emptyAI()), images } }, key)
}
export function update(id: string, value: Partial<Result>) {
  const lib = data()
  write({ ...lib, results: lib.results.map((r) => (r.id === id ? { ...r, ...value } : r)) })
}
export async function ask(value: Command) {
  const start = session(),
    out = await call({ op: 'imageGen', value })
  if (start !== session()) throw Error('stale')
  if (!out.image || out.image.error) throw Error(out.image?.error ?? out.error ?? 'invalid')
  return out.image
}
export function safe(fn: () => unknown) {
  const s = session()
  const fail = (e: unknown) => {
    if (s === session()) set({ error: e instanceof Error ? e.message : 'invalid' })
  }
  set({ error: '', info: '' })
  try {
    const out = fn()
    if (out instanceof Promise) void out.catch(fail)
  } catch (e) {
    fail(e)
  }
}
export async function inspect() {
  const server = ui.getState().p.server
  set({ status: undefined, info: t('Connecting…', '연결 중…') })
  try {
    const { status } = await ask({ action: 'inspect', server })
    if (server === ui.getState().p.server) set({ status })
  } finally {
    set({ info: '' })
  }
}
export function draft(batch = false, custom?: string[]) {
  const p = project(),
    u = ui.getState(),
    v = rows().find((x) => x.h.id === u.shot),
    base = {
      params: u.p,
      prompt: u.prompt,
      negative: u.negative,
      ref: u.ref,
      parent: u.parent,
      mask: u.mask,
      character: u.character
    }
  if (custom) return custom.map((prompt, i) => make(p, { ...base, prompt }, undefined, i))
  if (v) {
    const x = inputs(p, v)
    if (x.d && x.a && (!x.fresh || x.d.manual.includes('sync'))) throw Error('stale')
  }
  if (!batch) return Array.from({ length: u.count }, (_, n) => make(p, base, v, n))
  const list = targets(p, u.scope, v, u.selection).slice(0, u.limit || 600)
  if (!['Generate'].includes(u.p.tool)) throw Error('batch')
  return list.flatMap((x, i) => {
    const { a, d } = inputs(p, x)
    const n =
      u.scope === 'Planned'
        ? (p.ai?.visualPrompts?.jobs.find((v) => v.shot === d!.shot)?.count ?? 1)
        : u.count
    return Array.from({ length: n }, (_, m) =>
      make(p, { ...base, prompt: a!.en, negative: a!.negative, parent: '', character: '' }, x, i * 100 + m)
    )
  })
}
export function scaleBatch() {
  const u = ui.getState(),
    p = project(),
    lib = data(),
    byId = new Map(lib.jobs.map((j) => [j.id, j])),
    v = rows()
  if (!['Resize', 'Upscale'].includes(u.p.tool)) throw Error('batch')
  return lib.results
    .filter((r) => u.bulk.includes(r.id))
    .map((r, n) => {
      const source = byId.get(r.job)!
      if (stale(p, source)) throw Error('stale')
      return make(
        p,
        { params: u.p, prompt: source.prompt, negative: source.negative, ref: r.media, parent: r.id },
        v.find((x) => x.h.id === source.shot),
        n
      )
    })
}
export async function preview(list: Job[]) {
  if (!store().path) throw Error('saveFirst')
  if (list.some((j) => stale(project(), j))) throw Error('stale')
  if (ui.getState().busy || !list.length || list.length > 600) throw Error('empty')
  const sig = stable(list.map((j) => [j.id, j.digest]))
  set({ info: t('Checking plan…', '계획 확인 중…') })
  try {
    const reply = await ask({ action: 'estimate', jobs: list, ko: ko() })
    set({
      preview: { list, reply, signature: sig, session: session() },
      ...(reply.status ? { status: reply.status } : {})
    })
  } finally {
    set({ info: '' })
  }
}
const active = new Set<string>()
export function cancel(id?: string) {
  for (const key of active)
    if (!id || id === key) void call({ op: 'imageGen', value: { action: 'cancel', id: key } })
  const u = ui.getState(),
    pending = new Set(u.queue.filter((j) => !id || j.id === id).map((j) => j.id))
  if (pending.size) {
    set({ queue: u.queue.filter((j) => !pending.has(j.id)), paused: false })
    const lib = data()
    write(
      { ...lib, jobs: lib.jobs.map((j) => (pending.has(j.id) ? { ...j, phase: 'Cancelled' } : j)) },
      'img' + u.started
    )
  }
  set({ preview: undefined })
}
export function move(id: string, n: number) {
  const list = [...ui.getState().queue],
    i = list.findIndex((j) => j.id === id)
  if (i < 0 || !list[i + n]) return
  list.splice(i + n, 0, ...list.splice(i, 1))
  set({ queue: list })
}
import { capture } from '../recovery/state'
export async function run() {
  const u = ui.getState(),
    q = u.preview
  if (!q || u.busy || q.session !== session() || q.list.some((j) => stale(project(), j))) throw Error('stale')
  const started = Date.now(),
    key = 'img' + started
  set({ busy: true, paused: false, preview: undefined, started, progress: {} })
  let ticket = '',
    done = 0,
    failed = 0,
    stopped = false
  const task = begin(
    'ai',
    () => cancel(),
    (paused) => set({ paused })
  )
  const off = window.studio!.onAI((e) => {
    if (!e.image || !active.has(e.id) || session() !== q.session) return
    const x = e.image
    set((u) => ({ progress: { ...u.progress, [e.id]: { ...u.progress[e.id], ...x } } }))
    task.update(
      ((done + (x.total ? (x.step ?? 0) / x.total : 0)) * 100) / q.list.length,
      x.phase + ' ' + done + ' / ' + q.list.length
    )
  })
  try {
    await capture('ai')
    if (q.session !== session() || q.list.some((j) => stale(project(), j))) throw Error('stale')
    ticket = (await ask({ action: 'reserve', jobs: q.list, ko: ko() })).ticket ?? ''
    if (!ticket) throw Error('approval')
    const ids = new Set(q.list.map((x) => x.id)),
      lib = data()
    write({ ...lib, settings: u.p, jobs: [...lib.jobs.filter((j) => !ids.has(j.id)), ...q.list] }, key)
    set({ queue: q.list, tab: 'Queue' })
    await capture('ai')
    if (q.session !== session()) throw Error('stale')
    async function worker() {
      while (!stopped && session() === q!.session && ui.getState().queue.length) {
        if (ui.getState().paused) {
          await new Promise((r) => setTimeout(r, 200))
          continue
        }
        const [j, ...rest] = ui.getState().queue
        set({ queue: rest })
        active.add(j.id)
        const reply = await call({ op: 'imageGen', value: { action: 'process', job: j, ticket } }).finally(
          () => active.delete(j.id)
        )
        if (session() !== q!.session) return
        const out = reply.image,
          reason = out?.error ?? reply.error ?? 'invalid'
        const next = { ...j, updated: Date.now(), remote: out?.remote ?? j.remote }
        if (out?.output) {
          save(register(project(), next, out.output), key)
          if ((done + 1) % 10 === 0 || done + 1 === q!.list.length) await capture('ai')
          set({ chosen: out.output.result.id })
        } else {
          failed++
          write(
            upsert(data(), {
              ...next,
              phase: reason === 'unknown' ? 'Unknown' : reason === 'cancelled' ? 'Cancelled' : 'Failed',
              reason
            }),
            key
          )
          if (['oom', 'disk', 'offline', 'budget', 'privacy', 'unknown', 'auth', 'storage'].includes(reason))
            set({ paused: true, error: reason })
        }
        done++
        set((u) => {
          const progress = { ...u.progress }
          delete progress[j.id]
          return { progress }
        })
      }
    }
    const completed = await Promise.allSettled(
      Array.from({ length: cloud(q.list[0].settings) ? 1 : u.parallel }, () =>
        worker().catch((e) => {
          stopped = true
          throw e
        })
      )
    )
    const rejected = completed.find((x) => x.status === 'rejected')
    if (rejected) throw rejected.reason
    task.finish(failed ? 'failed' : done < q.list.length ? 'cancelled' : 'completed')
    if (session() === q.session)
      set({
        info:
          t('Processed', '처리') +
          ' ' +
          done +
          ' / ' +
          q.list.length +
          ' · ' +
          t('Unsuccessful', '미완료') +
          ' ' +
          failed
      })
  } catch (e) {
    task.finish('failed')
    throw e
  } finally {
    off()
    if (ticket) void call({ op: 'imageGen', value: { action: 'release', ticket } })
    if (session() === q.session) set({ busy: false, queue: [], progress: {}, paused: false })
  }
}
export async function restore() {
  if (ui.getState().busy) throw Error('busy')
  const { found = [] } = await ask({ action: 'restore', project: project().id })
  const base = project()
  let p = base,
    lib = data(),
    n = 0
  for (const raw of found) {
    const old = lib.jobs.find((v) => v.id === raw.id)
    if (lib.results.some((r) => r.job === raw.id) || (old?.phase === 'Cancelled' && raw.phase === 'Queued'))
      continue
    const j = recover(raw)
    if (j.phase === 'Review') {
      const r = await ask({ action: 'process', job: j, ticket: '' })
      if (r.output) {
        p = register({ ...p, ai: { ...(p.ai ?? emptyAI()), images: lib } }, j, r.output)
        lib = p.ai!.images!
        n++
      }
    } else lib = upsert(lib, j)
  }
  if (project() !== base || ui.getState().busy) throw Error('stale')
  if (found.length) save({ ...p, ai: { ...(p.ai ?? emptyAI()), images: lib } })
  set({ info: t('Recovered', '복구') + ' ' + n, tab: 'Queue' })
}
export function retry(list: Job[]) {
  return preview(list.map(retryJob))
}
useProjectStore.subscribe((s, prev) => {
  if (s.history.sessionId === prev.history.sessionId) return
  for (const id of active) void call({ op: 'imageGen', value: { action: 'cancel', id } })
  active.clear()
  set(initial())
})
