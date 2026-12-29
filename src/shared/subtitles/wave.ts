import { z } from 'zod'
import { formats } from './formats'
export const request = z.discriminatedUnion('op', [
  z.object({ op: z.literal('open'), encoding: z.enum(['utf-8', 'euc-kr']) }),
  z.object({ op: z.literal('save'), format: z.enum(formats), data: z.string().max(16000000) }),
  z.object({
    op: z.literal('wave'),
    asset: z.string().max(255),
    channel: z.enum(['left', 'right', 'both']),
    start: z.number().nonnegative().max(86400),
    duration: z.number().positive().max(7200)
  }),
  z.object({ op: z.literal('cancel') })
])
export type Wave = { peaks: Float32Array; step: number }
export type Reply =
  'cancelled' | 'failed' | 'saved' | Wave | { format: (typeof formats)[number]; text: string }
export type Request = z.infer<typeof request>
export function silence(w: Wave, db: number, min: number) {
  const threshold = Math.pow(10, db / 20),
    regions: { start: number; end: number }[] = []
  let start = -1
  for (let i = 0; i <= w.peaks.length; i++) {
    if (w.peaks[i] <= threshold) {
      if (start < 0) start = i
    } else if (start >= 0) {
      if ((i - start) * w.step >= min) regions.push({ start: start * w.step, end: i * w.step })
      start = -1
    }
  }
  return regions
}
