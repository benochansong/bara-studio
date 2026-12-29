import { options } from '../engine'
import { z } from 'zod'
import { changes } from '../large/recovery'
import type { Project } from '../project'

export const policy = z.strictObject({
  enabled: z.boolean(),
  seconds: z.int().min(5).max(86400),
  background: z.boolean(),
  incremental: z.boolean(),
  versions: z.boolean(),
  beforeExport: z.boolean(),
  beforeAI: z.boolean(),
  major: z.boolean(),
  close: z.boolean(),
  crash: z.boolean(),
  notify: z.boolean(),
  keep: z.int().min(1).max(500),
  days: z.int().min(1).max(3650),
  gib: z.int().min(1).max(1000),
  minutes: z.int().min(1).max(120),
  steps: z.int().min(1).max(50),
  sessionDays: z.int().min(1).max(3650)
})
export type Policy = z.infer<typeof policy>
export const defaults: Policy = {
  enabled: true,
  seconds: 60,
  background: true,
  incremental: true,
  versions: true,
  beforeExport: true,
  beforeAI: true,
  major: true,
  close: true,
  crash: true,
  notify: true,
  keep: 30,
  days: 45,
  gib: 10,
  minutes: 15,
  steps: 20,
  sessionDays: 30
}
export const reason = z.enum([
  'auto',
  'manual',
  'checkpoint',
  'export',
  'ai',
  'major',
  'restore',
  'emergency',
  'close'
])
export type Reason = z.infer<typeof reason>
const id = z.uuid(),
  num = z.int().nonnegative()
export const job = z.strictObject({
  id: z.string().max(200),
  kind: z.enum(['ai', 'render', 'media']),
  status: z.enum(['running', 'queued', 'completed', 'failed', 'cancelled', 'unknown']),
  percent: z.number().min(0).max(100).optional()
})
export type Job = z.infer<typeof job>
const key = z.union([
  z
    .string()
    .min(1)
    .max(256)
    .refine((s) => !['__proto__', 'prototype', 'constructor'].includes(s)),
  z.int().min(0).max(500000)
])
export const patch = z
  .array(
    z.strictObject({
      path: z.array(key).min(1).max(64),
      value: z.unknown().optional(),
      remove: z.literal(true).optional()
    })
  )
  .max(20000)
export type Patch = z.infer<typeof patch>
export const entry = z.strictObject({
  schemaVersion: z.literal(1),
  id,
  projectId: z.string().min(1).max(255),
  session: id,
  instance: id,
  sequence: num,
  revision: num,
  state: id,
  base: id.nullable(),
  baseRevision: num.nullable(),
  created: num,
  reason,
  depth: num,
  fullAt: num,
  bytes: num,
  name: z.string().max(255),
  duration: z.number().nonnegative(),
  sequences: num,
  clips: num,
  cues: num,
  media: num,
  images: num,
  audio: num,
  checksum: z.string().regex(/^[a-f0-9]{64}$/),
  jobs: z.array(job).max(200),
  changed: num,
  added: num,
  removed: num
})
export type Entry = z.infer<typeof entry>
export type Item = Entry & {
  pinned: boolean
  label: string
  broken?: boolean
  interrupted?: boolean
  live?: boolean
}
export const delivery = z.strictObject({
  settings: options,
  start: num,
  end: num,
  sequence: z.string().max(255)
})
export type Delivery = z.infer<typeof delivery>
export const store = z.strictObject({
  delivery: delivery.optional(),
  op: z.literal('store'),
  kind: reason,
  session: id,
  changes,
  settings: policy,
  base: id.optional(),
  delta: patch.optional(),
  serialized: z
    .string()
    .max(64 * 1024 * 1024)
    .optional(),
  project: z.unknown().optional()
})
export type Save = Omit<z.infer<typeof store>, 'project'> & { project?: Project }
export const request = z.discriminatedUnion('op', [
  store,
  z.strictObject({ op: z.literal('list'), init: z.boolean().optional() }),
  z.strictObject({ op: z.literal('verify'), id, open: z.boolean(), ko: z.boolean() }),
  z.strictObject({ op: z.literal('mark'), id, pinned: z.boolean(), label: z.string().max(100) }),
  z.strictObject({ op: z.literal('remove'), id }),
  z.strictObject({ op: z.literal('ack'), id }),
  z.strictObject({ op: z.literal('report'), id, format: z.enum(['txt', 'json']) }),
  z.strictObject({ op: z.literal('location') }),
  z.strictObject({ op: z.literal('safe'), enable: z.boolean() }),
  z.strictObject({ op: z.literal('clean'), settings: policy })
])
export type Request = Exclude<z.infer<typeof request>, { op: 'store' }> | Save
export type Health = {
  free: number
  used: number
  writable: boolean
  root: string
  source: 'online' | 'unavailable' | 'changed' | 'untitled'
  temporary: number
  damaged: number
  fallback: boolean
}
export type Report = {
  status: 'review' | 'relink' | 'verified' | 'failed'
  started: string
  finished: string
  revision: number
  sequences: number
  clips: number
  cues: number
  images: number
  audio: number
  missing: number
  unresolvedJobs: number
  verifiedOutputs: number
  name?: string
}
export type Reply = {
  error?: 'failed' | 'space' | 'invalid' | 'busy' | 'dependency' | 'base' | 'storage' | 'conflict'
  items?: Item[]
  entry?: Entry
  health?: Health
  safe?: boolean
  project?: Project
  offline?: string[]
  report?: Report
  cancelled?: boolean
  removed?: number
  delivery?: Delivery
  source?: string
  interrupted?: Job[]
  sessionCount?: number
  emergency?: boolean
}
export type Internal = {
  q: Request
  instance: string
  time: number
  original: string
  jobs: Job[]
  live: string[]
  unclean: string[]
  allowed?: string[]
  destination?: string
}
