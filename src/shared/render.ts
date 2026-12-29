import { pickoff, type Board, type Tap } from './mixer/schema'
import { z } from 'zod'
import {
  active,
  contentLength,
  projectSchema,
  sequenceSettings,
  type ProjectSettings,
  type TimelineClip,
  type TimelineTrack
} from './project'
import { options } from './engine'
export const renderRange = z
  .strictObject({ start: z.int().nonnegative(), end: z.int().positive() })
  .refine((v) => v.end > v.start)
export const renderRequest = z.strictObject({
  project: projectSchema,
  range: renderRange,
  output: options,
  revision: z.int().nonnegative().default(0),
  tracks: z.array(z.string().max(255)).max(512).default([]),
  clips: z.array(z.string().max(255)).max(50000).default([]),
  autoMode: z.enum(['original', 'processed', 'duck']).optional(),
  mixerTap: pickoff.optional(),
  tail: z.strictObject({ seconds: z.number().min(0).max(32), fade: z.boolean() }).optional(),
  ignoreSolo: z.boolean().optional(),
  includeMuted: z.boolean().default(false),
  preFader: z.boolean().optional(),
  clipEffects: z.boolean().optional(),
  trackAutomation: z.boolean().optional(),
  trackGain: z.boolean().default(true),
  clipGain: z.boolean().default(true),
  raw: z.boolean().default(false),
  thorough: z.boolean().default(false),
  openFolder: z.boolean().default(false),
  profile: z.enum(['auto', 'main', 'high', 'baseline']).default('auto'),
  level: z.enum(['auto', '4.0', '4.1', '4.2', '5.0', '5.1', '5.2']).default('auto'),
  bFrames: z.int().min(-1).max(8).default(-1)
})
export const exportIPC = z.union([
  z.strictObject({ op: z.literal('preflight'), input: renderRequest, projectFolder: z.boolean() }),
  z.strictObject({
    op: z.literal('export'),
    input: renderRequest,
    session: z.string().min(1).max(256),
    projectFolder: z.boolean(),
    ko: z.boolean(),
    start: z.boolean()
  }),
  z.strictObject({ op: z.enum(['duplicate', 'reportJSON', 'reportText']), id: z.uuid() })
])
export type ExportRequest = z.input<typeof exportIPC>
export type Check = {
  warnings: string[]
  errors: string[]
  folder: string
  free: number
  frames: number
  duration: number
}
export type RenderInput = z.infer<typeof renderRequest>
export type RenderItem = {
  follow?: import('./titles/renderer').Link
  sides?: import('./transitions/timing').Side[]
  plane?: import('./camera/model').Plane
  clip: TimelineClip
  track: Omit<TimelineTrack, 'clips'>
  layer: number
  start: number
  end: number
}
export type RenderPlan = {
  mixer?: Board
  mixerTap?: Tap
  tailFade?: number
  ignoreSolo?: boolean
  includeMuted?: boolean
  timeStats?: Record<
    string,
    {
      method: string
      first: number
      last: number
      frames: number
      fallback: number
      confidence: number
      reason?: string
    }[]
  >
  managed?: boolean
  adjustments?: import('./color/model').Adjustment[]
  luts?: import('./color/model').Lut[]
  captions?: import('./subtitles/model').Book
  sequenceId: string
  settings: ProjectSettings
  range: RenderInput['range']
  video: RenderItem[]
  audio: RenderItem[]
  warnings: string[]
  errors: string[]
  sound: boolean
  duration: number
  frames: number
  samples: number
  output: RenderInput['output']
}
export function snapshotForRender(value: unknown): RenderInput {
  const input = renderRequest.parse(value)
  const sequence = active(input.project),
    settings = sequenceSettings(input.project)
  if (
    input.range.end > contentLength(sequence) ||
    input.range.end - input.range.start > (86400 * settings.frameRate.num) / settings.frameRate.den
  )
    throw Error('range')
  const freeze = (data: unknown) => {
    if (data && typeof data === 'object') {
      Object.freeze(data)
      Object.values(data).forEach(freeze)
    }
  }
  freeze(input)
  return input
}
