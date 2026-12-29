import { z } from 'zod'
import { id, ref, task } from './tasks'
export const cloudId = z.enum(['openai', 'anthropic', 'gemini', 'compatible', 'custom'])
export type CloudId = z.infer<typeof cloudId>
export const names = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  gemini: 'Google Gemini',
  compatible: 'OpenAI compatible',
  custom: 'Custom'
}
const unit = z.number().nonnegative().max(1e8)
export const rate = z.strictObject({
  input: unit,
  output: unit,
  cached: unit.optional(),
  extra: unit.default(0),
  date: z.iso.date(),
  source: id
})
export type Rate = z.infer<typeof rate>
export const profile = z.strictObject({
  model: id,
  context: z.int().min(512).max(10000000),
  max: z.int().positive().max(1000000),
  stream: z.boolean(),
  json: z.boolean(),
  sampling: z.boolean(),
  vision: z.boolean(),
  embedding: z.boolean().optional(),
  pricing: rate.optional()
})
export type Profile = z.infer<typeof profile>
export const endpoint = z.strictObject({
  id: cloudId,
  enabled: z.boolean(),
  name: id,
  base: z.string().max(300),
  auth: z.enum(['bearer', 'none']),
  profiles: z.array(profile).max(128)
})
export type Endpoint = z.infer<typeof endpoint>
export const official: Partial<Record<CloudId, string>> = {
  openai: 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta'
}
export const initial = (id: CloudId): Endpoint => ({
  id,
  enabled: false,
  name: names[id],
  base: official[id] ?? '',
  auth: 'bearer',
  profiles: []
})
export const action = z.strictObject({
  op: z.literal('cloud'),
  action: z.enum(['connect', 'disconnect', 'save', 'remove', 'clear', 'file', 'csv']),
  provider: cloudId,
  ko: z.boolean(),
  key: z
    .string()
    .regex(/^[!-~]{4,2048}$/)
    .optional(),
  persist: z.boolean().optional()
})
export type CloudAction = z.infer<typeof action>
export type CloudStatus = {
  secure: boolean
  keys: Partial<Record<CloudId, 'session' | 'encrypted'>>
  models: Partial<Record<CloudId, string[]>>
  charges: Charge[]
  blocked: boolean
}
export const charge = z.strictObject({
  id: z.uuid(),
  model: ref,
  project: id,
  task,
  at: z.int(),
  amount: unit,
  reserved: unit,
  tokens: z.int(),
  state: z.enum(['reserved', 'uncertain', 'estimated']),
  input: z.int().optional(),
  output: z.int().optional(),
  cached: z.int().optional()
})
export type Charge = z.infer<typeof charge>
export type Preview = {
  token: string
  id: string
  provider: string
  model: string
  destination: string
  body: string
  input: number
  max: number
  estimate: number
  remaining: number
  project: number
  task: string
  warnings: string[]
  image?: string
}
export function estimateCost(p: Rate, input: number, output: number, cached = 0) {
  const reuse = Math.min(input, cached)
  return ((input - reuse) * p.input + reuse * (p.cached ?? p.input) + output * p.output) / 1e6 + p.extra
}
export const sensitive =
  /[^\s@]{1,128}@[^\s@]{1,128}\.[^\s@]{1,64}|\b\d{6}-[1-4]\d{6}\b|(?:\+?\d[\d ()-]{7,}\d)/g
export function redact(text: string, terms: string[] = []) {
  for (const term of terms) if (term.trim()) text = text.replaceAll(term.trim(), '[•••]')
  return text.replace(sensitive, '[•••]')
}
export const workflow = z.strictObject({
  id: z.uuid(),
  name: id,
  mode: z.enum(['compare', 'chain']),
  steps: z
    .array(
      z.strictObject({
        model: ref,
        task,
        instruction: z.string().max(2000),
        score: z.int().min(0).max(5),
        resultId: z.uuid().optional(),
        output: z.string().max(512000).optional()
      })
    )
    .min(2)
    .max(4)
})
export type Workflow = z.infer<typeof workflow>
