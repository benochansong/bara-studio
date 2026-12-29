import { z } from 'zod'
import { asset, depths, type Asset, type Result } from './model'
export const providers = ['Wikipedia', 'Crossref', 'Brave', 'RSS', 'Custom', 'World Bank'] as const
export const search = z.strictObject({
  provider: z.enum(providers),
  term: z.string().trim().min(1).max(500),
  language: z.enum(['ko', 'en']),
  country: z.string().max(60),
  from: z.string().max(40),
  to: z.string().max(40),
  depth: z.enum(depths),
  limit: z.int().min(1).max(20),
  domains: z.string().max(500),
  omit: z.string().max(500),
  exclude: z.string().max(500),
  endpoint: z.string().max(2048),
  token: z.string().max(300).optional()
})
export type Search = z.infer<typeof search>
export const action = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('search'), query: search }),
  z.strictObject({ kind: z.literal('web'), url: z.string().max(4096), official: z.boolean() }),
  z.strictObject({ kind: z.literal('pick'), count: z.int().min(1).max(100) }),
  z.strictObject({ kind: z.literal('load'), asset }),
  z.strictObject({ kind: z.literal('backup'), assets: z.array(asset).min(1).max(1500) }),
  z.strictObject({ kind: z.literal('restore') }),
  z.strictObject({
    kind: z.literal('ocr'),
    image: z
      .string()
      .max(18000000)
      .regex(/^[a-zA-Z0-9+/]+=*$/),
    lang: z.enum(['en', 'ko'])
  }),
  z.strictObject({ kind: z.literal('cancel') })
])
export const researchQuery = z.strictObject({
  op: z.literal('research'),
  job: z.uuid(),
  lang: z.enum(['ko', 'en']),
  seconds: z.int().min(5).max(120),
  action
})
export type Query = z.infer<typeof researchQuery>
export type Report = {
  assets?: Asset[]
  final?: string
  results?: Result[]
  data?: Uint8Array
  ocr?: string
  failed?: string[]
  count?: number
}
