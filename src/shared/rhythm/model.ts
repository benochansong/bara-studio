import { z } from 'zod'
const id = z.string().min(1).max(512),
  frame = z.int().nonnegative(),
  unit = z.number().min(0).max(1)
export const modes = [
  'Manual',
  'Analysis Only',
  'Suggestion',
  'Assisted',
  'Semi Automatic',
  'Full Automatic',
  'Custom'
] as const
export const features = [
  'Scene',
  'Smart',
  'Silence',
  'Beat',
  'Transition',
  'Match',
  'J',
  'L',
  'BRoll',
  'Ramp',
  'Camera',
  'Audio',
  'Rhythm',
  'Quality'
] as const
export const emotions = [
  'Neutral',
  'Calm',
  'Hope',
  'Sadness',
  'Tension',
  'Surprise',
  'Inspiration',
  'Nostalgia',
  'Determination',
  'Resolution'
] as const
export const profile = z
  .object({
    id,
    name: id,
    shot: z.number().min(0.2).max(300),
    minimum: z.number().min(0.03).max(30),
    maximum: z.number().min(1).max(600),
    sensitivity: unit,
    threshold: z.number().min(-90).max(-12),
    strength: unit,
    transitions: z.array(z.int().min(1).max(60)).min(1).max(60),
    frequency: unit,
    camera: unit,
    bRoll: unit,
    graphic: unit,
    reading: z.number().min(0.1).max(60),
    fade: z.number().min(1).max(500),
    emotion: z.enum(emotions),
    motion: unit,
    arc: frame.max(9),
    points: z.array(z.tuple([unit, unit])).max(256),
    pause: z.number().min(0.1).max(60),
    before: unit,
    after: unit,
    shift: frame.max(300),
    interval: z.literal([0, 1, 2, 4, 8]),
    offset: z.int().min(1).max(300),
    duration: frame.max(600),
    ramp: z.int().min(1).max(40)
  })
  .refine((v) => v.minimum <= v.shot && v.shot <= v.maximum)
export type Profile = z.infer<typeof profile>
export const region = z
  .object({ start: frame, end: frame, reason: id, locked: z.boolean() })
  .refine((x) => x.start < x.end)
export type Region = z.infer<typeof region>
export const config = z.object({
  profile,
  mode: z.enum(modes),
  features: z.array(z.enum(features)).max(14),
  regions: z.array(region).max(10000),
  scope: z.array(id).max(50000),
  allowed: z.array(id).max(10000),
  pip: z.boolean(),
  speech: id.optional(),
  music: id.optional(),
  gridLocked: z.boolean()
})
export type Config = z.infer<typeof config>
const beat = z.object({ at: frame, strong: z.boolean(), confidence: unit })
export type Beat = z.infer<typeof beat>
export const decision = z.object({
  id,
  kind: z.enum([...features, 'Marker']),
  target: id,
  other: id.optional(),
  track: id,
  at: frame,
  to: frame,
  delta: z.int(),
  preset: frame.max(60),
  score: unit,
  reason: id,
  warning: z.string().max(512),
  state: z.enum(['Pending', 'Approved', 'Rejected', 'Applied']),
  locked: z.boolean(),
  priority: frame
})
export type EditingDecision = z.infer<typeof decision>
export const plan = z.object({
  version: z.literal(1),
  id,
  sequenceId: id,
  revision: id,
  settings: config,
  duration: frame,
  beats: z.array(beat).max(50000),
  decisions: z.array(decision).max(50000),
  warnings: z.array(id).max(50000),
  applied: id.optional(),
  final: frame.optional()
})
export type EditingPlan = z.infer<typeof plan>
export const rhythmSchema = z.object({
  version: z.literal(1),
  profiles: z.array(profile).max(100),
  checkpoint: plan
})
export type Signal = {
  id: string
  boundaries: { at: number; score: number; type: string }[]
  beats: Beat[]
  silence: Region[]
  bpm: number
  floor: number
  energy: number[]
  frames: number
  heads?: { offset: number; value: Signature }[]
  first?: Signature
  last?: Signature
}
export type Signature = {
  luma: number
  rgb: number[]
  edge: number
  center: number
  shape: number[]
  motion: number
}
export type EditingContext = {
  sequenceId: string
  revision: string
  duration: number
  fps: number
  regions: Region[]
  signals: Signal[]
  notes: { at: number; reason: string; target: string }[]
  stats: {
    shots: number
    mean: number
    median: number
    cpm: number
    transitions: number
    repeated: number
    reading: number
    ranked: number
    density: number[]
  }
}
