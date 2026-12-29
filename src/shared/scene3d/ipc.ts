import { z } from 'zod'
import { appOps, type AppInfo } from '../exchange/model'
import { hash, id, rate, edit, f, type Load } from './model'
import type { MediaAsset } from '../project'
export const job = z
  .strictObject({
    digest: hash,
    edit,
    from: f,
    to: f,
    width: z.int().min(32).max(4096).multipleOf(2),
    height: z.int().min(32).max(4096).multipleOf(2),
    rate,
    backend: id,
    version: z.literal(1),
    mode: z.enum(['movie', 'image', 'sequence'])
  })
  .refine((v) => v.from < v.to && v.to - v.from <= 36000 && v.width * v.height <= 8847360)
export type Job = z.infer<typeof job>
const handle = z.uuid()
export const request = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('app'), action: z.enum(appOps) }),
  z.strictObject({ op: z.literal('pick') }),
  z.strictObject({ op: z.literal('refresh'), handle }),
  z.strictObject({ op: z.literal('open'), digest: hash }),
  z.strictObject({ op: z.literal('watch'), stamps: z.record(handle, z.iso.datetime()) }),
  z.strictObject({ op: z.literal('sequence'), rate }),
  z.strictObject({ op: z.literal('movie'), rate }),
  z.strictObject({ op: z.literal('texture'), assetId: id }),
  z.strictObject({ op: z.literal('start'), job }),
  z.strictObject({
    op: z.literal('frame'),
    handle,
    frame: f,
    png: z.instanceof(Uint8Array).refine((b) => b.length > 0 && b.length < 48 * 1024 * 1024)
  }),
  z.strictObject({ op: z.literal('finish'), handle }),
  z.strictObject({ op: z.literal('cancel'), handle })
])
export type Request = z.infer<typeof request>
export type Reply = {
  error?: string
  app?: AppInfo
  load?: Load
  assets?: MediaAsset[]
  signature?: string
  handle?: string
  done?: number[]
  uri?: string
  frames?: number
}
