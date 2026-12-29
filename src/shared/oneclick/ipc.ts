import { z } from 'zod'
import { projectSchema, type Project } from '../project'
import { request } from './model'
const title = z.string().max(150),
  id = z.uuid()
export const job = z.strictObject({
  id,
  request,
  previewOnly: z.boolean().optional(),
  revision: z.string().max(180),
  state: z.enum(['Queued', 'Running', 'Paused', 'Review', 'Rendering', 'Completed', 'Cancelled', 'Failed']),
  error: title,
  priority: z.int().min(0).max(9),
  progress: z.number().min(0).max(1),
  started: z.int().nonnegative(),
  completed: z.int().nonnegative(),
  outputs: z.array(z.string().max(4096)).max(8),
  stage: title,
  eta: z.number().nonnegative().optional(),
  attempts: z.int().nonnegative(),
  done: z.int().nonnegative(),
  total: z.int().nonnegative()
})
export type ProductionJob = z.infer<typeof job>
export const library = z.strictObject({
  v: z.literal(1),
  jobs: z.array(job).max(40),
  profiles: z.array(z.strictObject({ id, name: title, channel: z.boolean(), request })).max(60),
  last: request.optional()
})
export type Library = z.infer<typeof library>
import {
  point,
  candidate as shortCandidate,
  settings as shortOptions,
  input as shortInput
} from '../shorts/schema'
export const shortState = z.strictObject({
  version: z.literal(1),
  request: shortInput,
  candidates: z.array(shortCandidate).max(60),
  jobs: z.array(z.strictObject({ candidateId: z.uuid(), value: job })).max(60),
  focus: z.record(z.uuid(), z.number().min(0).max(1)).optional(),
  tracking: z.array(point).max(50000).optional(),
  options: shortOptions,
  selected: z.int().nonnegative()
})
export type ShortState = z.infer<typeof shortState>
export const shortStyles = z
  .array(z.strictObject({ name: z.string().min(1).max(100), options: shortOptions }))
  .max(80)
export const action = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('load') }),
  z.strictObject({ op: z.literal('shortLoad'), source: z.string().min(1).max(512) }),
  z.strictObject({ op: z.literal('shortSave'), value: shortState }),
  z.strictObject({ op: z.literal('shortStyles'), value: shortStyles }),
  z.strictObject({ op: z.literal('shortReport'), ids: z.array(id).min(1).max(60) }),
  z.strictObject({ op: z.literal('store'), value: library }),
  z.strictObject({ op: z.literal('document'), data: z.boolean(), ko: z.boolean() }),
  z.strictObject({ op: z.literal('draft'), project: projectSchema }),
  z.strictObject({ op: z.literal('recover'), id }),
  z.strictObject({
    op: z.literal('start'),
    project: projectSchema,
    session: z.string().min(1).max(256),
    ko: z.boolean(),
    preview: z.boolean()
  }),
  z.strictObject({ op: z.literal('status'), id }),
  z.strictObject({ op: z.literal('cancel'), id }),
  z.strictObject({ op: z.literal('reveal'), id })
])
export type Query = z.infer<typeof action>
export type Reply = {
  error?: string
  library?: Library
  shortState?: ShortState
  shortStyles?: z.infer<typeof shortStyles>
  project?: Project
  caps?: {
    ram: number
    cores: number
    disk: number
    writable: boolean
    ffmpeg: boolean
    ffprobe: boolean
    h264: boolean
    runtime: Record<string, string>
  }
  file?: { name: string; type: string; body: string }
  render?: string
  progress?: number
  eta?: number
  outputs?: string[]
  detail?: string
}
