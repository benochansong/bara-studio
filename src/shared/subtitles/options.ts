import { z } from 'zod'
import { settings, profile } from './segment'

export const policies = ['preserve', 'range', 'generated', 'new', 'empty'] as const
export const modes = ['fixed', 'proportional', 'reading', 'timed'] as const
const index = z.int().min(0).max(1e9)
export const config = z
  .object({
    start: index,
    end: index,
    mode: z.enum(modes),
    policy: z.enum(policies),
    fixed: z.number().positive().max(600),
    options: settings,
    estimate: z.boolean(),
    keywords: z.boolean()
  })
  .refine((s) => !s.end || s.end > s.start)
export type Config = z.infer<typeof config>
export function defaults(): Config {
  return {
    start: 0,
    end: 0,
    mode: 'reading',
    policy: 'preserve',
    fixed: 3,
    options: profile(),
    estimate: false,
    keywords: false
  }
}
