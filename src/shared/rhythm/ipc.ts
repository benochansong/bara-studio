import { z } from 'zod'
const token = z.uuid()
export const query = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('stop'), token }),
  z.strictObject({
    op: z.literal('sample'),
    token,
    id: z.string().min(1).max(512),
    start: z.number().nonnegative().max(1e7),
    seconds: z.number().positive().max(24),
    kind: z.enum(['audio', 'video', 'image']),
    hz: z.number().min(1).max(60),
    stream: z.int().min(-1).max(4096)
  })
])
export type Request = z.infer<typeof query>
export type Chunk = Extract<Request, { op: 'sample' }>
export type Reply = { data?: Uint8Array; hit?: boolean; error?: string; revision?: string }
