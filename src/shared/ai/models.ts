import type { AIRequest, Capability, Ref } from './tasks'
import { contract } from './tasks'
import type { Settings } from './config'
import { parts } from './context'
export type Model = Ref & {
  name: string
  type: 'tts' | 'asr' | 'language' | 'image' | 'embedding'
  online: boolean
  local: boolean
  installed?: boolean
  capabilities: Capability[]
  evidence: 'reported' | 'verified' | 'configured' | 'unknown'
  version?: string
  languages?: string[]
  context?: number
  max?: number
  size?: number
  memory?: number
  device?: string
  quantization?: string
  license?: string
  lastUsed?: number
  cost?: number
  speed?: number
  quality?: number
  controls?: string[]
  localInfo?: {
    family?: string
    parameters?: string
    modified?: string
    format?: string
    loaded?: boolean
    gpu?: number
    canDisableThink?: boolean
    thinking: boolean
    activeContext?: number
  }
}
export type Provider = {
  id: string
  name: string
  description: string
  kind: 'local' | 'cloud' | 'custom'
  connection: 'process' | 'http' | 'https'
  version?: string
  status: 'connected' | 'offline' | 'disabled' | 'unconfigured' | 'unimplemented' | 'error' | 'empty'
  capabilities: Capability[]
  enabled: boolean
  authentication: boolean
  stream: boolean
  cancel: boolean
  offline: boolean
  checked?: number
  models: Model[]
  error?: string
}
export function same(a: Ref, b?: Ref) {
  return a.model === b?.model && a.provider === b.provider
}
export function asRef({ model, provider }: Ref) {
  return { model, provider }
}
export function enabled(c: Settings, m: Model) {
  return m.online && !c.off.includes(m.provider) && !c.disabled.some((x) => same(m, x))
}
export function compatible(r: AIRequest, m: Model) {
  return (
    m.capabilities.includes(contract(r.task).capability) &&
    (r.format === 'text' || m.capabilities.includes('json')) &&
    (!r.options.stream || m.capabilities.includes('stream'))
  )
}
export function fit(r: AIRequest, m: Model, n = parts(r).estimate) {
  return (
    n + r.options.maxOutputTokens <= Math.min(r.options.contextLimit, m.context ?? Infinity) &&
    r.options.maxOutputTokens <= (m.max ?? Infinity)
  )
}

export function choose(r: AIRequest, c: Settings, models: Model[], free = Infinity) {
  const task = contract(r.task)
  const asked = r.model ?? c.defaults
  const local = c.privacy === 'localOnly' || c.mode === 'localOnly'
  if (!asked && (c.mode === 'manual' || c.privacy === 'manual')) throw Error('manual')
  const candidates = models.filter((m) => !asked || same(m, asked))
  if (!candidates.length) throw Error('model')
  if (local && candidates.every((m) => !m.local)) throw Error('privacy')
  const active = candidates.filter(
    (m) =>
      enabled(c, m) &&
      (m.local || (!local && !!asked && task.external && (c.externalContext || !r.context.length)))
  )
  if (!active.length) throw Error('offline')
  const ready = active.filter((m) => compatible(r, m))
  if (!ready.length) throw Error('capability')
  const n = parts(r).estimate
  const sized = ready.filter((m) => fit(r, m, n))
  if (!sized.length) throw Error('context')
  const usable = sized.filter((m) => {
    if (!m.local || !m.memory) return true
    if (m.memory > (c.memoryMB || Infinity) * 1048576) return false
    // /api/ps includes device memory already allocated by the active runner.
    const resident =
      m.provider === 'ollama' &&
      m.localInfo?.loaded &&
      (m.localInfo.activeContext ?? 0) >= r.options.contextLimit
    return free >= (resident ? Math.min(m.memory, 384 * 1048576) : m.memory)
  })
  if (!usable.length) throw Error('memory')
  const score = (m: Model) => {
    if (c.mode === 'quality' && m.quality != null) return -m.quality
    if (c.mode === 'performance' && m.speed != null) return -m.speed
    if (c.mode === 'saving') return m.local ? 0 : (m.cost ?? Infinity)
    const i = c.preferred.findIndex((p) => same(m, p))
    return i < 0 ? Infinity : i
  }
  const model = usable.sort((a, b) => score(a) - score(b))[0]
  return { model, reason: asked ? 'manual' : Number.isFinite(score(model)) ? c.mode : 'compatible' }
}
