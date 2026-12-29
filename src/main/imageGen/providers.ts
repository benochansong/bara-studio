import type { Settings } from '../../shared/ai/config'
import {
  capabilities,
  type ImageProviderCapabilities,
  type Provider
} from '../../shared/imageGen/capabilities'
import { providers, type Job, type Progress, type Status } from '../../shared/imageGen/model'
import { build, cloud, validate } from '../../shared/imageGen/workflow'
import type { Cloud } from '../ai/cloud/provider'
import { Comfy, type Notify } from './comfy'
import { endpoint, generate } from './cloud'
import { resize } from './storage'

export type Context = { settings: () => Settings; api: Cloud; ff: () => string | undefined }
type Delivery = {
  upload?: Buffer
  notify: Notify
  track: (id: string) => Promise<void>
  beforeCharge: () => Promise<void>
}
export interface ImageGenerationProvider {
  initialize(): Promise<Status | undefined>
  getProviderInfo(): { provider: Provider; version?: string }
  getCapabilities(): ImageProviderCapabilities
  checkAvailability(): boolean
  checkHealth(): Promise<void>
  listModels(): Record<string, string[]>
  getModelInfo(name: string): string[]
  validateRequest(job: Job): void
  generate(job: Job, delivery: Delivery): Promise<Buffer>
  cancel(): void
  getProgress(): Progress | undefined
  dispose(): void
}
class Adapter implements ImageGenerationProvider {
  private status?: Status
  private progress?: Progress
  private client?: Comfy
  constructor(
    private first: Job,
    private context: Context,
    private controller: AbortController
  ) {
    if (first.settings.provider === 'ComfyUI') this.client = new Comfy(first.settings.server)
  }
  getProviderInfo() {
    return { provider: this.first.settings.provider, version: this.status?.version }
  }
  getCapabilities() {
    return capabilities(this.first.settings.provider, this.status)
  }
  listModels() {
    if (this.client) return this.status?.models ?? {}
    const single: Record<Exclude<Provider, 'ComfyUI'>, string[]> = {
      Resize: ['FFmpeg'],
      OpenAI: ['gpt-image-2.6-flare'],
      Gemini: ['gemini-3.1-flash-image']
    }
    return { configured: single[this.first.settings.provider as keyof typeof single] }
  }
  getModelInfo(name: string) {
    return Object.keys(this.listModels()).filter((k) => this.listModels()[k].includes(name))
  }
  checkAvailability() {
    if (this.client) return !!this.status
    if (cloud(this.first.settings)) {
      try {
        this.context.api.vault.read(endpoint(this.first, this.context.settings()))
        return true
      } catch {
        return false
      }
    }
    return !!this.context.ff()
  }
  async checkHealth() {
    if (this.client) await this.client.info(this.controller.signal)
    else if (!this.checkAvailability())
      throw Error(this.first.settings.provider === 'Resize' ? 'ffmpeg' : 'auth')
  }
  async initialize() {
    if (this.client) this.status = await this.client.inspect(this.controller.signal)
    else await this.checkHealth()
    return this.status
  }
  validateRequest(j: Job) {
    const s = this.context.settings()
    if (j.settings.provider !== this.first.settings.provider) throw Error('provider')
    validate(j, s.mode === 'localOnly' || s.privacy === 'localOnly')
    if (this.client) {
      if (!this.status) throw Error('offline')
      build(j, this.status)
    } else if (cloud(j.settings)) endpoint(j, s)
  }
  async generate(j: Job, d: Delivery) {
    this.validateRequest(j)
    const { signal } = this.controller
    signal.throwIfAborted()
    const emit = (p: Progress) => {
      this.progress = p
      d.notify(p)
    }
    if (this.client && this.status)
      return this.client.generate(j, d.upload, this.status, signal, emit, d.track)
    if (j.settings.provider === 'Resize') {
      if (!d.upload) throw Error('reference')
      emit({ id: j.id, phase: 'Processing' })
      return resize(this.context.ff(), d.upload, j, signal)
    }
    emit({ id: j.id, phase: 'Generating' })
    await d.beforeCharge()
    return generate(j, this.context.settings(), this.context.api, signal)
  }
  cancel() {
    this.controller.abort()
  }
  getProgress() {
    return this.progress
  }
  dispose() {
    this.status = undefined
    this.progress = undefined
    this.cancel()
  }
}
export const registry = new Map<
  Provider,
  (job: Job, ctx: Context, controller: AbortController) => ImageGenerationProvider
>(providers.map((name) => [name, (j, ctx, controller) => new Adapter(j, ctx, controller)]))
export function provider(j: Job, ctx: Context, controller = new AbortController()) {
  const factory = registry.get(j.settings.provider)
  if (!factory) throw Error('provider')
  return factory(j, ctx, controller)
}
