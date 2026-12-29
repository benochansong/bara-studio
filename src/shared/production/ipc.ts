import { z } from 'zod'
import { projectSchema } from '../project'
export const groups = [
  'Project',
  'Scripts',
  'Subtitles',
  'Storyboard',
  'Visual_Prompts',
  'Sources',
  'Reports',
  'Media',
  'Final_Video'
] as const
export const packageQuery = z.strictObject({
  op: z.literal('production'),
  action: z.enum(['package', 'inspect']),
  project: projectSchema,
  include: z.array(z.enum(groups)).max(groups.length),
  ko: z.boolean()
})
export type Request = z.infer<typeof packageQuery>
export type Receipt = { file: string; revision: string; frames: number; at: number }
export type Response = {
  free?: number
  ram: number
  cores: number
  output?: Receipt
  folder?: string
  files?: number
  skipped?: number
}
