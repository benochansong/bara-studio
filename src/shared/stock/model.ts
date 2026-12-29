import { z } from 'zod'
import type { MediaAsset } from '../project'
export const external = ['Pexels', 'Pixabay', 'Unsplash'] as const
export const providers = ['Local', 'Catalog', ...external] as const
export const kinds = ['All', 'Video', 'Photo', 'Illustration', 'Vector', 'Animation', 'AI'] as const
export type Remote = (typeof external)[number]
export type Provider = (typeof providers)[number]
const provider = z.enum(providers),
  remote = z.enum(external),
  key = z.string().min(1).max(320),
  str = z.string().max(1024),
  time = z.number().nonnegative().max(1e9),
  num = z.int().nonnegative()
export const terms = {
  Pexels: 'https://www.pexels.com/license/',
  Pixabay: 'https://pixabay.com/service/license-summary/',
  Unsplash: 'https://unsplash.com/api-terms',
  Local: '',
  Catalog: ''
}
export const roles = [
  'User Recorded Media',
  'Actual Event Footage',
  'Actual Location Footage',
  'Original Interview',
  'Generic Reference Footage',
  'Illustrative Stock Footage',
  'AI Generated Illustration',
  'Reconstruction',
  'Simulation',
  'Graphic Explanation'
] as const
export const statuses = [
  'Needs Review',
  'Confirmed for Intended Use',
  'Attribution Required',
  'Permission Required',
  'Restricted',
  'Unknown'
] as const
export const rights = [
  'commercial',
  'modification',
  'redistribution',
  'storage',
  'modelRelease',
  'propertyRelease',
  'sound'
] as const
export const modes = ['Mute', 'Keep', 'Ambient', 'Audio only', 'Volume'] as const
const verdict = z.enum(['Unknown', 'Allowed', 'Restricted', 'Not applicable'])
export const license = z.strictObject({
  name: str,
  url: str,
  version: str,
  checked: num,
  notes: z.string().max(3000),
  state: z.enum(statuses),
  rights: z.partialRecord(z.enum(rights), verdict),
  attribute: z.boolean(),
  evidence: str
})
export type License = z.infer<typeof license>
export const fresh = (p: Provider): License => ({
  name: p === 'Local' || p === 'Catalog' ? '' : p,
  url: terms[p],
  version: '',
  checked: 0,
  notes: '',
  state: 'Needs Review',
  rights: {},
  attribute: !!terms[p],
  evidence: ''
})
export const record = z.strictObject({
  id: key,
  provider,
  externalId: key,
  kind: z.enum(kinds),
  title: str,
  creator: str,
  author: str,
  page: str,
  at: num,
  media: str,
  license,
  acquired: num,
  hash: str,
  tags: z.array(key).max(100),
  memo: str
})
export type RecordItem = z.infer<typeof record>
export type Rendition = {
  id: string
  width?: number
  height?: number
  fps?: number
  format?: string
  bytes?: number
  quality: string
  url?: string
}
export type Candidate = RecordItem & {
  description: string
  files: Rendition[]
  duration?: number
  width?: number
  height?: number
  color?: string
  thumbnail?: string
  preview?: string
  video?: string
  offline?: boolean
  origin?: string
  token?: string
  query?: string
  expires?: number
  folder?: string
}
export const filter = z.strictObject({
  kind: z.enum(kinds),
  direction: z.enum(['Any', 'Landscape', 'Portrait', 'Square']),
  ratio: str,
  width: num.max(20000),
  height: num.max(20000),
  min: time,
  max: time,
  fps: time,
  color: z.string().max(32),
  category: z.string().max(50),
  format: z.string().max(30),
  include: str,
  exclude: str,
  sort: z.enum(['Relevant', 'Latest']),
  lang: z.enum(['en', 'ko', 'ja', 'zh']),
  safe: z.boolean()
})
export type Filter = z.infer<typeof filter>
export const defaults = (): Filter => ({
  kind: 'All',
  direction: 'Any',
  ratio: '',
  width: 0,
  height: 0,
  min: 0,
  max: 0,
  fps: 0,
  color: '',
  category: '',
  format: '',
  include: '',
  exclude: '',
  lang: 'en',
  safe: true,
  sort: 'Relevant'
})
export const selection = z.strictObject({
  id: key,
  shot: key,
  scene: key,
  item: key,
  media: key,
  start: time,
  end: time,
  role: z.enum(roles),
  audio: z.enum(modes),
  volume: z.number().min(0).max(1),
  repeat: z.boolean(),
  at: num,
  revision: num
})
export type Selection = z.infer<typeof selection>
const keyword = z.string().trim().max(100)
const folder = z.strictObject({ id: key, name: key, ids: z.array(key).max(10000) })
export const book = z
  .strictObject({
    v: z.literal(1),
    records: z.array(record).max(5000),
    links: z.array(selection).max(5000),
    history: z
      .array(
        z.strictObject({
          at: num,
          shot: str,
          providers: z.array(provider).max(6),
          query: keyword,
          filter,
          pin: z.boolean(),
          ids: z.array(key).max(100)
        })
      )
      .max(250),
    favorites: z.array(key).max(5000),
    collections: z.array(folder).max(256),
    catalog: z.array(key).max(10000),
    plan: z
      .strictObject({
        id: key,
        board: key,
        revision: num,
        at: num,
        scope: key,
        ratio: z.array(num).length(3),
        rows: z
          .array(
            z.strictObject({
              shot: key,
              scene: key,
              queries: z.array(str).max(12),
              ids: z.array(key).max(30),
              type: key
            })
          )
          .max(2500)
      })
      .optional()
  })
  .refine(
    (b) =>
      new Set(b.records.map((x) => x.id)).size === b.records.length &&
      new Set(b.links.map((x) => x.shot)).size === b.links.length
  )
export type Book = z.infer<typeof book>
export const empty = (): Book => ({
  v: 1,
  records: [],
  links: [],
  favorites: [],
  collections: [],
  catalog: [],
  history: []
})
const find = z.strictObject({
  action: z.literal('search'),
  id: z.uuid(),
  query: keyword.min(1),
  provider: remote,
  page: z.int().min(1).max(50),
  filter,
  ko: z.boolean()
})
export type Find = z.infer<typeof find>
export const request = z.discriminatedUnion('action', [
  find,
  z.strictObject({ action: z.literal('keys') }),
  z.strictObject({
    action: z.literal('credentials'),
    provider: remote,
    secret: z
      .string()
      .max(500)
      .regex(/^[A-Za-z0-9_+./=-]*$/),
    persist: z.boolean()
  }),
  z.strictObject({
    action: z.literal('control'),
    id: z.uuid(),
    operation: z.enum(['pause', 'resume', 'cancel'])
  }),
  z.strictObject({ action: z.literal('clear') }),
  z.strictObject({ action: z.literal('open'), provider: remote, url: str }),
  z.strictObject({
    action: z.literal('acquire'),
    id: z.uuid(),
    token: z.uuid(),
    file: str,
    license,
    ko: z.boolean(),
    custom: z.boolean()
  }),
  z.strictObject({
    action: z.literal('analyze'),
    asset: key,
    seconds: time,
    used: z.array(z.tuple([time, time])).max(2000),
    id: z.uuid()
  }),
  z.strictObject({
    action: z.literal('report'),
    text: z.string().max(4000000),
    format: z.enum(['json', 'txt', 'csv'])
  })
])
export type Command = z.infer<typeof request>
export const stockQuery = z.strictObject({ op: z.literal('stock'), value: request })
export type Stage =
  | 'Waiting'
  | 'Checking'
  | 'Downloading'
  | 'Paused'
  | 'Validating'
  | 'Importing'
  | 'Completed'
  | 'Cancelled'
  | 'Failed'
  | 'Restricted'
export type Progress = {
  id: string
  phase: Stage
  received: number
  bytes?: number
  speed?: number
  resume?: boolean
}
export type Range = {
  start: number
  end: number
  score: number
  dark?: number
  detail?: number
  change?: number
  repeat: boolean
}
export type Reply = {
  error?: string
  results?: Candidate[]
  total?: number
  calls?: number
  remaining?: number
  cached?: boolean
  wait?: number
  asset?: MediaAsset
  record?: RecordItem
  keys?: Partial<Record<Remote, string>>
  ranges?: Range[]
  secure?: boolean
  free?: number
  tracked?: boolean
  size?: number
}
export function clean(x: Candidate): RecordItem {
  return record.parse(Object.fromEntries(Object.keys(record.shape).map((k) => [k, x[k as keyof Candidate]])))
}
