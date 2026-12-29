import { z } from 'zod'
import type { Model } from '../../../shared/ai/models'
import { id, type Capability } from '../../../shared/ai/tasks'
import type { Client } from './client'
const remote = { remote_model: z.unknown().optional(), remote_host: z.unknown().optional() }
const tag = z.object({
  name: id,
  digest: id,
  size: z.int().nonnegative(),
  modified_at: z.string().optional(),
  ...remote
})
const tags = z.object({ models: z.array(tag).max(1000) })
const show = z.object({
  thinking: z.object({ values: z.array(z.unknown()).optional() }).optional(),
  capabilities: z.array(id).optional(),
  modelfile: z.string().optional(),
  details: z
    .object({
      family: id.optional(),
      format: id.optional(),
      parameter_size: id.optional(),
      quantization_level: id.optional()
    })
    .optional(),
  model_info: z.record(z.string(), z.unknown()).optional(),
  ...remote
})
const running = z.object({
  models: z.array(
    z.object({
      name: id,
      size: z.int().nonnegative(),
      size_vram: z.int().nonnegative().optional(),
      context_length: z.int().optional()
    })
  )
})
export const remoteTag = (s: string) =>
  s.includes('//') || s.startsWith('/') || /(?:^|[:/-])cloud(?:$|[-/])|[\\\s?#]|\.{2}/i.test(s)
export async function ps(c: Client, s: AbortSignal) {
  return running.parse(await c.json('ps', s)).models
}
export function memory(p?: z.infer<typeof running>['models'][number]) {
  return {
    memory: p?.size,
    device:
      p?.size_vram === undefined
        ? undefined
        : p.size_vram === 0
          ? 'CPU'
          : p.size_vram === p.size
            ? 'GPU'
            : 'CPU + GPU'
  }
}
export async function discover(c: Client, s: AbortSignal, only?: string) {
  const list = tags.parse(await c.json('tags', s)).models
  const loaded = await ps(c, s).catch(() => undefined)
  const models: Model[] = []
  for (const m of list) {
    if (only && m.name !== only) continue
    const candidate: Model = {
      name: m.name,
      model: m.name,
      provider: 'ollama',
      local: false,
      installed: false,
      online: false,
      capabilities: [],
      type: 'language',
      version: m.digest,
      evidence: 'unknown'
    }
    models.push(candidate)
    if (
      m.remote_model ||
      m.remote_host ||
      remoteTag(m.name) ||
      !m.size ||
      !/^(?:sha256:)?[0-9a-f]{64}$/i.test(m.digest)
    )
      continue
    const d = await c
      .json('show', s, { model: m.name })
      .then((x) => show.parse(x))
      .catch(() => undefined)
    s.throwIfAborted()
    if (
      !d ||
      d.remote_model ||
      d.remote_host ||
      !/^FROM\s+[^\r\n]*[/\\]sha256-[a-f0-9]{64}\s*$/im.test(d.modelfile ?? '')
    )
      continue
    const caps: Capability[] = ['local']
    const family = d.details?.family,
      meta = d.model_info
    const ctx = meta?.[String(meta?.['general.architecture'] ?? family) + '.context_length']
    const flags = d.capabilities ?? []
    if (flags.includes('completion'))
      caps.push(
        'text',
        'script',
        'chat',
        'summary',
        'keywords',
        'translation',
        'classification',
        'stream',
        'json',
        'structured'
      )
    if (flags.includes('tools')) caps.push('tools')
    if (flags.includes('vision')) caps.push('vision')
    if (flags.includes('embedding')) caps.push('embedding')
    if (typeof ctx === 'number' && ctx >= 32768) caps.push('longContext')
    const p = loaded?.find((x) => x.name === m.name)
    Object.assign(candidate, {
      local: true,
      installed: true,
      online: caps.includes('text') || caps.includes('embedding'),
      capabilities: caps,
      type: caps.includes('embedding') && !caps.includes('text') ? 'embedding' : 'language',
      evidence: 'reported',
      size: m.size,
      context: typeof ctx === 'number' ? ctx : undefined,
      quantization: d.details?.quantization_level,
      license: typeof meta?.['general.license'] === 'string' ? meta['general.license'] : undefined,
      ...memory(p),
      localInfo: {
        family,
        parameters: d.details?.parameter_size,
        modified: m.modified_at,
        format: d.details?.format,
        loaded: loaded ? !!p : undefined,
        gpu: p?.size_vram,
        activeContext: p?.context_length,
        canDisableThink: d.thinking?.values?.includes(false),
        thinking: flags.includes('thinking')
      }
    })
  }
  return models
}
export async function confirmModel(client: Client, m: Model, signal: AbortSignal) {
  const [now] = await discover(client, signal, m.model)
  if (!now?.online || !now.local || now.version !== m.version) throw Error('model')
  return now
}
