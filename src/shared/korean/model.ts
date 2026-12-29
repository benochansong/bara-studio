import { z } from 'zod'
const id = z.string().trim().min(1).max(255),
  pos = z.int().nonnegative(),
  pause = z.int().min(0).max(5000)
const term = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .regex(/^[^<>\u0000-\u001F]+$/u)
export const entry = z
  .object({
    id: id.default(() => crypto.randomUUID()),
    original: term,
    spoken: term,
    alternatives: z.array(term).max(12).default([]),
    category: id.default('Custom'),
    priority: z.int().min(-100).max(100).default(0),
    sensitive: z.boolean().default(true),
    whole: z.boolean().default(true),
    context: z.string().max(255).default(''),
    enabled: z.boolean().default(true),
    scope: z.enum(['sentence', 'project', 'voice', 'global']).default('project'),
    target: id.optional(),
    notes: z.string().max(500).default(''),
    created: z.iso.datetime().default(() => new Date().toISOString()),
    updated: z.iso.datetime().optional()
  })
  .strict()
  .refine((x) => !['voice', 'sentence'].includes(x.scope) || !!x.target)
export type Entry = z.infer<typeof entry>
export const dictionary = z.array(entry).max(10000)
export const options = z.object({
  numbers: z.enum(['auto', 'sino', 'native', 'digits', 'keep']).default('auto'),
  english: z.enum(['dictionary', 'letters', 'keep']).default('dictionary'),
  units: z.boolean().default(true),
  g2p: z.boolean().default(false),
  profile: z.int().min(0).max(29).default(0),
  smart: z.boolean().default(false),
  rank: pause.default(1000),
  amount: pause.default(400),
  important: pause.default(600),
  short: pause.default(150)
})
export type Options = z.infer<typeof options>
export const token = z.object({
  original: z.string().min(1),
  spoken: z.string(),
  start: pos,
  end: pos,
  from: pos,
  to: pos,
  rule: id,
  type: id,
  alternatives: z.array(z.string()).optional(),
  value: z.string().optional(),
  review: z.boolean().optional(),
  entry: id.optional(),
  locked: z.boolean().optional(),
  emphasis: z.boolean().optional(),
  before: pause.optional(),
  after: pause.optional()
})
export type Token = z.infer<typeof token>
export const reading = z
  .object({
    schema: z.literal(1),
    original: z.string().max(2000),
    spoken: z.string().max(2000),
    display: z.string().max(2000),
    tokens: z.array(token).max(2000),
    revision: id,
    dictionaryVersion: id,
    flags: z.array(z.string()),
    prosody: id,
    reviewed: z.boolean().optional(),
    phonetic: z.string().optional()
  })
  .refine(
    (r) =>
      r.tokens.map((t) => t.original).join('') === r.original &&
      r.tokens.map((t) => t.spoken).join('') === r.spoken
  )
export type Reading = z.infer<typeof reading>
export const config = z.object({ schema: z.literal(1), entries: dictionary, options })
export type Config = z.infer<typeof config>
export const defaults = (): Config => ({ schema: 1, entries: [], options: options.parse({}) })
export type Match = {
  n: number
  say: string
  type: string
  rule?: string
  alternatives?: string[]
  value?: string
  review?: boolean
  entry?: string
  locked?: boolean
}
