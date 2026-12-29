import { z } from 'zod'
import { createHash } from 'node:crypto'
import { type Endpoint, official } from '../../../shared/ai/cloud'
import type { Capability } from '../../../shared/ai/tasks'
import type { Model } from '../../../shared/ai/models'
import type { Settings } from '../../../shared/ai/config'
import { lines } from '../ollama/client'
import { httpError } from './network'
export function permitted(c: Settings, e?: Endpoint) {
  if (!e?.enabled || c.off.includes(e.id) || c.privacy === 'localOnly' || c.mode === 'localOnly')
    throw Error('privacy')
  if (official[e.id] && (e.base !== official[e.id] || e.auth !== 'bearer')) throw Error('config')
  return e
}
export async function check(res: Response, signal: AbortSignal) {
  if (res.ok) return
  let detail = ''
  for await (const line of lines(res, signal, 256000)) detail += line
  throw Error(httpError(res.status, detail))
}
const model = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
  supportedGenerationMethods: z.array(z.string()).optional(),
  inputTokenLimit: z.int().positive().optional(),
  outputTokenLimit: z.int().positive().optional()
})
export async function catalog(e: Endpoint, res: Response, signal: AbortSignal, account: string) {
  await check(res, signal)
  let raw = ''
  for await (const line of lines(res, signal, 4000000)) raw += line
  const list = z
    .array(model)
    .max(10000)
    .parse(JSON.parse(raw)[e.id === 'gemini' ? 'models' : 'data'])
  const rows = list
    .map((x) => ({ ...x, id: e.id === 'gemini' ? x.name?.replace(/^models\//, '') : x.id }))
    .filter((x) => x.id && /^[a-zA-Z0-9:._/-]{1,240}$/.test(x.id))
  const ids = rows.map((x) => x.id!)
  const models: Model[] = []
  for (const p of e.profiles) {
    const row = rows.find((x) => x.id === p.model)
    if (
      !row ||
      (row.supportedGenerationMethods && !row.supportedGenerationMethods.includes('generateContent'))
    )
      continue
    const capabilities: Capability[] = ['chat', 'text', 'summary', 'keywords', 'translation', 'script']
    if (p.vision) capabilities.push('vision')
    if (p.json) capabilities.push('json', 'structured')
    if (p.stream) capabilities.push('stream')
    if (p.embedding && e.id === 'openai') capabilities.splice(0, capabilities.length, 'embedding')
    const version = createHash('sha256')
      .update(JSON.stringify([e.base, account, p]))
      .digest('hex')
    models.push({
      model: p.model,
      provider: e.id,
      name: p.model,
      type: capabilities.includes('embedding') ? 'embedding' : 'language',
      local: false,
      online: true,
      capabilities,
      evidence: 'configured',
      version,
      context: Math.min(p.context, row.inputTokenLimit ?? Infinity),
      max: Math.min(p.max, row.outputTokenLimit ?? Infinity),
      cost: p.pricing?.input,
      controls: [
        'timeout',
        'contextLimit',
        'maxOutputTokens',
        ...(p.stream ? ['stream'] : []),
        ...(p.sampling ? ['temperature', 'topP'] : [])
      ]
    })
  }
  return { ids, models }
}
