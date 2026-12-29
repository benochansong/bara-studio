import { endpoint } from './cloud'
import { conversation } from './ollama'
import { z } from 'zod'
import { ref, id, format, body, options, mode, privacy } from './tasks'
import { template } from './prompts'
const money = z.number().nonnegative().max(1e9)
export const settings = z.strictObject({
  keys: z
    .strictObject({
      chat: z.enum(['C', 'J', 'D']),
      models: z.enum(['M', 'P', 'B']),
      terms: z.enum(['K', 'E', 'Q'])
    })
    .default({ chat: 'J', models: 'M', terms: 'K' }),
  presets: z
    .array(
      z.strictObject({ index: z.int().min(0).max(9), model: ref.optional(), system: body, format, options })
    )
    .max(10)
    .default([]),
  port: z.int().min(1024).max(65535).default(11434),
  privacy: privacy.default('localOnly'),
  mode: mode.default('localFirst'),
  options: options.prefault({}),
  defaults: ref.optional(),
  favorites: z.array(ref).max(500).default([]),
  disabled: z.array(ref).max(500).default([]),
  off: z.array(id).max(100).default([]),
  preferred: z.array(ref).max(100).default([]),
  stars: z.array(id).max(500).default([]),
  cache: z.boolean().default(true),
  cacheMB: z.int().min(1).max(1024).default(32),
  saveChat: z.boolean().default(false),
  history: z.boolean().default(true),
  prompts: z.boolean().default(false),
  responses: z.boolean().default(false),
  retries: z.int().min(0).max(2).default(0),
  memoryMB: z.int().min(0).max(1048576).default(0),
  cloud: z.array(endpoint).max(5).default([]),
  uploads: z.boolean().default(false),
  weekly: money.default(0),
  byProvider: money.default(0),
  modelTokens: z.int().min(0).default(0),
  rpm: z.int().min(1).max(10000).default(10),
  tpm: z.int().min(1).max(100000000).default(100000),
  warn: z.int().min(1).max(100).default(75),
  krw: z.strictObject({ rate: z.number().positive(), date: z.iso.date(), source: id }).optional(),
  paid: z.boolean().default(false),
  externalContext: z.boolean().default(false),
  perRequest: money.default(0),
  daily: money.default(0),
  monthly: money.default(0),
  project: money.default(0)
})
export type Settings = z.infer<typeof settings>
export const preferences = z.strictObject({
  settings,
  conversations: z.array(conversation).max(100).default([]),
  templates: z.array(template).max(500)
})
export const usage = z.strictObject({
  input: z.int().nonnegative().optional(),
  output: z.int().nonnegative().optional(),
  total: z.int().nonnegative().optional(),
  cached: z.int().nonnegative().optional(),
  estimated: z.number().nonnegative().optional(),
  actual: z.number().nonnegative().optional(),
  currency: z.enum(['USD', 'KRW']).optional(),
  source: z.enum(['provider', 'estimate', 'unknown', 'cache'])
})
export type Usage = z.infer<typeof usage>
export const costs = ['perRequest', 'daily', 'monthly', 'project'] as const
export function checkCost(
  config: Settings,
  price: number | undefined,
  totals: { daily: number; monthly: number; project: number }
) {
  if (!config.paid || price === undefined || !Number.isFinite(price) || price < 0) throw Error('paid')
  for (const key of costs)
    if (!config[key] || price + (key === 'perRequest' ? 0 : totals[key]) > config[key]) throw Error('budget')
}
