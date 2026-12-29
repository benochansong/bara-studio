import { content, primary } from '../../../shared/i18n/model'
import { create } from 'zustand'
import { options, type AIRequest, type Ref } from '../../../shared/ai/tasks'
import { type Info, type Query, type Reply, type Result } from '../../../shared/ai/ipc'
import { type Settings, settings } from '../../../shared/ai/config'
import { empty, type Version } from '../../../shared/ai/project'
import { validate } from '../../../shared/ai/output'
import { system } from '../../../shared/ai/prompts'
import { useProjectStore, modify } from '../stores/editor'
import { begin } from '../audio/work'
import { openSpeech } from '../speech/jobs'
type Tab =
  | 'production'
  | 'director'
  | 'storyboard'
  | 'visualPrompts'
  | 'imageGen'
  | 'stock'
  | 'writer'
  | 'research'
  | 'cloud'
  | 'compare'
  | 'budget'
  | 'bench'
  | 'local'
  | 'chat'
  | 'assistant'
  | 'play'
  | 'models'
  | 'providers'
  | 'library'
  | 'history'
  | 'usage'
  | 'settings'
type Draft = Pick<
  AIRequest,
  | 'task'
  | 'attachment'
  | 'messages'
  | 'prompt'
  | 'system'
  | 'context'
  | 'options'
  | 'model'
  | 'format'
  | 'priority'
  | 'policy'
  | 'template'
>
const initial = (): Draft => ({
  task: 'CHAT',
  prompt: '',
  system: system(0),
  context: [],
  options: options.parse({}),
  format: 'text',
  priority: 'interactive',
  policy: 'use'
})
type Entry = { r: AIRequest; result?: Result; text: string; stage: string }
type State = {
  preview?: import('../../../shared/ai/cloud').Preview
  tab: Tab
  info: Info
  error: string
  checking: boolean
  ready: boolean
  draft: Draft
  entries: Entry[]
  current: string
  compare: string
}
export const useAI = create<State>(() => ({
  tab: 'play',
  checking: false,
  ready: false,
  error: '',
  info: {
    settings: settings.parse({}),
    history: [],
    cache: [],
    templates: [],
    conversations: [],
    providers: [],
    free: 0,
    cpu: 0
  },
  draft: initial(),
  entries: [],
  current: '',
  compare: ''
}))
export const set = useAI.setState
export const draft = (v: Partial<Draft>) => set((s) => ({ draft: { ...s.draft, ...v }, error: '' }))
export function openAI(tab: Tab = 'play') {
  set({ tab })
  openSpeech('ai')
}
export async function call(q: Query): Promise<Reply> {
  const reply: Reply = await window.studio!.ai(q).catch(() => ({ error: 'failed' }))
  if (reply.info) {
    const info = reply.info
    set((s) => ({
      info,
      ready: true,
      ...(!s.ready
        ? {
            draft: {
              ...s.draft,
              options: {
                ...info.settings.options,
                language: primary(content(useProjectStore.getState().project).scriptLanguage)
              }
            }
          }
        : {})
    }))
  }
  if (reply.error) set({ error: reply.error })
  return reply
}
export async function refresh() {
  if (useAI.getState().checking) return
  set({ checking: true, error: '' })
  if (!useAI.getState().ready) await call({ op: 'inspect' })
  await call({ op: 'refresh' })
  set({ checking: false })
}
export async function config(patch: Partial<Settings>) {
  set({ error: '' })
  const v = await call({ op: 'configure', settings: { ...useAI.getState().info.settings, ...patch } })
  if (!v.error && patch.options) draft({ options: patch.options })
  if (!v.error && patch.off) await refresh()
  return !v.error
}
const project = useProjectStore.getState
export function prepare(d: Draft): AIRequest {
  const { project: p, revision, history } = project()
  return {
    ...d,
    id: crypto.randomUUID(),
    projectId: p.id,
    sequenceId: p.activeSequenceId,
    sourceRevision: revision,
    session: history.sessionId,
    assetIds: p.mediaAssets.slice(0, 5000).map((a) => a.id),
    sourceIds: [],
    created: Date.now()
  }
}
export const stale = (r: AIRequest) =>
  r.session !== project().history.sessionId ||
  r.sourceRevision !== project().revision ||
  r.projectId !== project().project.id ||
  r.sequenceId !== project().project.activeSequenceId
export function update(id: string, fn: (e: Entry) => Partial<Entry>) {
  set((s) => ({ entries: s.entries.map((e) => (e.r.id === id ? { ...e, ...fn(e) } : e)) }))
}
export async function run(input: Partial<Draft> = {}) {
  const state = useAI.getState()
  const r = prepare({ ...state.draft, ...input }),
    id = r.id
  if (!r.prompt.trim()) {
    set({ error: 'invalid' })
    return
  }
  if (r.task !== 'CHAT' && r.attachment && !r.model) {
    set({ error: 'privacy' })
    return
  }
  const job = begin('ai', () => void call({ op: 'cancel', id }))
  const row: Entry = { r, text: '', stage: 'queued' }
  set({
    entries: [row, ...state.entries.filter((e, i) => i < 19 || (!e.result && e.stage !== 'failed'))],
    current: id,
    compare: state.entries.find((e) => e.result)?.text ?? '',
    error: ''
  })
  const off = window.studio!.onAI((e) => {
    if (e.id !== id || staleSession(r)) return
    if (e.preview) set({ preview: e.preview })
    update(id, (v) => ({ stage: e.stage, text: v.text + (e.text ?? '') }))
    if (!e.text) job.update(undefined, r.model?.model ?? r.task, e.stage === 'queued' ? 'waiting' : 'running')
  })
  try {
    const { result, error } = await call({ op: 'run', request: r })
    job.finish(
      result?.status === 'completed' ? 'completed' : result?.status === 'cancelled' ? 'cancelled' : 'failed',
      result?.model.model ?? error
    )
    if (!staleSession(r))
      update(id, (v) => ({ stage: result?.status ?? 'failed', result, text: result?.text ?? v.text }))
    await call({ op: 'inspect' })
    return result
  } finally {
    if (useAI.getState().preview?.id === id) set({ preview: undefined })
    off()
  }
}
const staleSession = (r: AIRequest) => r.session !== project().history.sessionId
useProjectStore.subscribe((next, prev) => {
  if (next.history.sessionId === prev.history.sessionId) return
  for (const { r, result } of useAI.getState().entries) if (!result) void call({ op: 'cancel', id: r.id })
  set({
    draft: {
      ...initial(),
      options: {
        ...useAI.getState().info.settings.options,
        language: primary(content(next.project).scriptLanguage)
      }
    },
    current: '',
    preview: undefined,
    entries: [],
    compare: '',
    error: ''
  })
})
const action = { type: 'ai', label: 'aiScript' } as const
export function saveRoute(model?: Ref) {
  const { task, template, options } = useAI.getState().draft
  const a = project().project.ai ?? empty()
  return modify(
    () => ({
      ai: { ...a, routes: [{ model, task, template, options }, ...a.routes.filter((t) => t.task !== task)] }
    }),
    action
  )
}
export function storeResult(e: Entry, status: Version['status']) {
  const { r, result, text } = e
  if (!result || result.status !== 'completed' || stale(r)) {
    set({ error: 'stale' })
    return
  }
  const a = project().project.ai ?? empty()
  if (a.versions.some((v) => v.requestId === r.id)) {
    set({ error: 'duplicate' })
    return
  }
  try {
    validate(r, text)
  } catch {
    set({ error: 'invalid' })
    return
  }
  const v: Version = {
    id: crypto.randomUUID(),
    requestId: r.id,
    sourceRevision: r.sourceRevision,
    task: r.task,
    sequenceId: r.sequenceId,
    settings: r.options,
    model: result.model,
    text,
    created: Date.now(),
    status,
    format: r.format,
    sourceIds: r.sourceIds,
    sceneIds: [],
    template: r.template
  }
  return modify(() => ({ ai: { ...a, versions: [v, ...a.versions] } }), action)
}
export function restore(v: Version) {
  const d = {
    ...initial(),
    model: v.model,
    task: v.task,
    options: v.settings,
    template: v.template,
    format: v.format
  }
  const r = prepare(d)
  const result: Result = {
    id: r.id,
    projectId: r.projectId,
    task: v.task,
    model: v.model,
    format: v.format,
    status: 'completed',
    text: v.text,
    created: v.created,
    elapsed: 0,
    cache: false,
    warnings: [],
    usage: { source: 'unknown' }
  }
  set((s) => ({
    tab: 'play',
    draft: d,
    current: r.id,
    entries: [{ r, result, text: v.text, stage: 'review' }, ...s.entries],
    compare: s.entries.find((e) => e.r.id === s.current)?.text ?? ''
  }))
}
