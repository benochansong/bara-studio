import { directorExport } from '../director/model'
import { packageQuery, type Response as Delivered } from '../production/ipc'
import { stockQuery, type Progress as StockProgress, type Reply as StockReply } from '../stock/model'
import { imageQuery, type Answer, type Progress } from '../imageGen/model'
import { storyboardFile } from '../storyboard/files'
import { researchQuery, type Report } from '../research/ipc'
import { fileQuery } from '../script/files'
import { localQuery, conversation, type Conversation, type LocalStatus } from './ollama'
import { action, type CloudStatus, type Preview } from './cloud'
import { z } from 'zod'
import { id, ref, request, priority, task, format, options } from './tasks'
import { usage, settings } from './config'
import { template } from './prompts'
import type { Provider } from './models'
export const result = z.strictObject({
  id: z.uuid(),
  projectId: id,
  task,
  model: ref,
  version: id.optional(),
  created: z.int(),
  elapsed: z.int(),
  metrics: z
    .strictObject({
      first: z.number().optional(),
      load: z.number().optional(),
      prompt: z.number().optional(),
      generation: z.number().optional(),
      total: z.number().optional(),
      tps: z.number().optional(),
      memory: z.number().optional(),
      device: id.optional(),
      warm: z.boolean().optional()
    })
    .optional(),
  status: z.enum(['completed', 'cancelled', 'failed', 'partial', 'invalid', 'timeout', 'blocked', 'review']),
  format,
  text: z.string().max(512000).optional(),
  reason: id.optional(),
  error: id.optional(),
  warnings: z.array(id).default([]),
  usage,
  finish: id.optional(),
  cache: z.boolean().default(false),
  estimate: z.int().optional(),
  template: id.optional(),
  options: options.optional(),
  input: request.optional()
})
export type Result = z.infer<typeof result>
export const query = z.discriminatedUnion('op', [
  z.strictObject({ op: z.enum(['inspect', 'refresh', 'import', 'exportHistory']) }),
  fileQuery,
  storyboardFile,
  directorExport,
  imageQuery,
  stockQuery,
  packageQuery,
  researchQuery,
  localQuery,
  action,
  z.strictObject({ op: z.literal('consent'), token: z.uuid(), allow: z.boolean() }),
  z.strictObject({ op: z.literal('conversation'), value: conversation, remove: z.boolean() }),
  z.strictObject({ op: z.literal('configure'), settings }),
  z.strictObject({ op: z.enum(['saveTemplate', 'exportTemplate']), template, copy: z.boolean().optional() }),
  z.strictObject({ op: z.enum(['removeTemplate', 'removeHistory', 'clearCache', 'cancel']), id }),
  z.strictObject({ op: z.literal('run'), request }),
  z.strictObject({ op: z.literal('priority'), id, priority })
])
export type Query = z.infer<typeof query>
export type Event = {
  stock?: StockProgress
  image?: Progress
  id: string
  preview?: Preview
  stage:
    | 'queued'
    | 'loading'
    | 'running'
    | 'streaming'
    | 'validating'
    | 'warning'
    | 'usage'
    | 'cancelled'
    | 'completed'
    | 'failed'
  text?: string
  usage?: Result['usage']
}
export type CacheEntry = { id: string; project: string; size: number; time: number }
export type Info = {
  cloud?: CloudStatus
  settings: z.infer<typeof settings>
  templates: z.infer<typeof template>[]
  conversations: Conversation[]
  providers: Provider[]
  history: Result[]
  cache: CacheEntry[]
  free: number
  cpu: number
}
export type Reply = {
  production?: Delivered
  stock?: StockReply
  image?: Answer
  research?: Report
  file?: { id?: string; text?: string; image?: string }
  local?: LocalStatus
  error?: string
  info?: Info
  result?: Result
  saved?: boolean
}
