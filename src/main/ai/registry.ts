import type { Model, Provider } from '../../shared/ai/models'
import type { AIRequest } from '../../shared/ai/tasks'
import type { Usage, Settings } from '../../shared/ai/config'
import type { Event } from '../../shared/ai/ipc'
export type Job = {
  request: AIRequest
  model: Model
  signal: AbortSignal
  emit: (s: string) => void
  update: (stage: Event['stage'], usage?: Usage) => void
}
export type Output = {
  metrics?: import('../../shared/ai/ipc').Result['metrics']
  text: string
  finish?: string
  partial?: boolean
  usage?: Usage
  warnings?: string[]
}
export interface TextProvider {
  generate(job: Job): Promise<Output>
}
export interface Adapter extends Partial<TextProvider> {
  info: Provider
  check(signal: AbortSignal): Promise<Partial<Provider> & { models: Model[] }>
  dispose?(): void
}
export function base(
  id: string,
  name: string,
  description: string,
  kind: Provider['kind'] = 'local'
): Provider {
  return {
    id,
    name,
    description,
    kind,
    connection: kind === 'local' ? 'process' : 'https',
    status: 'unimplemented',
    capabilities: [],
    enabled: false,
    authentication: kind !== 'local',
    stream: false,
    cancel: false,
    offline: kind === 'local',
    models: []
  }
}
export class Registry {
  private entries = new Map<string, Adapter>()
  register(a: Adapter) {
    if (this.entries.has(a.info.id)) throw Error('duplicate')
    this.entries.set(a.info.id, a)
  }
  remove(id: string) {
    this.get(id).dispose?.()
    this.entries.delete(id)
  }
  get(id: string) {
    const a = this.entries.get(id)
    if (!a) throw Error('provider')
    return a
  }
  list() {
    return [...this.entries.values()].map((a) => a.info)
  }
  async refresh(c: Settings, signal: AbortSignal) {
    await Promise.all(
      [...this.entries.values()].map(async (a) => {
        const p = a.info
        if (p.status === 'unimplemented') return
        p.enabled = !c.off.includes(p.id)
        if (p.kind !== 'local') {
          p.enabled = p.enabled && !!c.cloud.find((v) => v.id === p.id)?.enabled
          if (!p.enabled || c.mode === 'localOnly' || c.privacy === 'localOnly') {
            p.models = []
            p.status = 'disabled'
          }
          return
        }
        if (!p.enabled) {
          p.models = []
          p.status = p.enabled ? 'unconfigured' : 'disabled'
          return
        }
        try {
          const patch = await a.check(signal)
          signal.throwIfAborted()
          Object.assign(
            p,
            { error: undefined, status: patch.models.some((x) => x.online) ? 'connected' : 'empty' },
            patch
          )
        } catch {
          Object.assign(p, { status: 'offline', models: [], error: 'offline' })
        }
        p.checked = Date.now()
      })
    )
  }
  close() {
    for (const id of this.entries.keys()) this.remove(id)
  }
}
