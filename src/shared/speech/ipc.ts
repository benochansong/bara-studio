import { z } from 'zod'
import { settingsSchema, clipSchema } from '../project'
import { board } from '../mixer/schema'
import { track } from '../audio/ipc'
import { id, model, source, options, type Model, type Result } from './model'
export const payload = z.strictObject({
  projectId: id,
  revision: id,
  source,
  items: z.array(z.object({ clip: clipSchema, track })).max(50000),
  board: board.optional(),
  settings: settingsSchema,
  options,
  force: z.boolean()
})
export type Payload = z.infer<typeof payload>
export const query = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('check') }),
  z.strictObject({ op: z.literal('run'), token: id, data: payload }),
  z.strictObject({ op: z.literal('cancel'), token: id }),
  z.strictObject({ op: z.literal(['register', 'download', 'verify']), token: id, model, ko: z.boolean() }),
  z.strictObject({
    op: z.literal('cache'),
    projectId: id,
    remove: z.union([z.literal(['all', 'old']), z.string().regex(/^[a-f0-9]{64}$/)]).optional()
  }),
  z.strictObject({
    op: z.literal('export'),
    format: z.enum(['txt', 'srt', 'vtt', 'json', 'ass', 'csv']),
    text: z.string().min(1).max(32000000)
  })
])
export type Query = z.infer<typeof query>
export const runtime = z.object({
  devices: z.object({ cpu: z.array(id), cuda: z.array(id).optional() }),
  version: id,
  languages: z.array(id)
})
export const progress = z.object({
  stage: z.enum([
    'extracting',
    'detecting',
    'transcribing',
    'loading',
    'words',
    'queued',
    'preparing',
    'download'
  ]),
  duration: z.number().nonnegative(),
  done: z.number().nonnegative(),
  index: z.int().optional(),
  total: z.int().optional(),
  elapsed: z.number().nonnegative(),
  device: id.optional(),
  hits: z.int().optional()
})
export type Progress = z.infer<typeof progress>
export type ModelInfo = {
  name: Model
  root: string
  bytes: number
  installed: boolean
  broken: boolean
  repo: string
  mb: number
  ram: number
}
export type Reply = {
  error?: string
  info?: z.infer<typeof runtime>
  hardware?: string
  models?: ModelInfo[]
  result?: Result
  cache?: { key: string; bytes: number; mtime: number }[]
  saved?: boolean
}
