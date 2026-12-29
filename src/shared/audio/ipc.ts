import { plan as autoPlan, profile as autoProfile, timestamps } from '../duck/model'
import type { Analysis } from '../fx/voice'
import { fxPreset, type FxPreset } from '../mixer/schema'
import { profile, type Profile } from '../fx/model'
import { pickoff, snapshot, board, stage, type Snapshot } from '../mixer/schema'
import type { Frame } from '../mixer/meter'
import { z } from 'zod'
import { clipSchema, settingsSchema } from '../project'
import { trackFields, stream, markers } from './model'
import type { Stats } from './wave'
const id = z.string().min(1).max(255),
  sample = z.int().min(0).max(2e12),
  n = z.number().min(0).max(3600000)
export const track = z.object({
  id,
  name: id,
  kind: z.literal('audio'),
  ...trackFields,
  pan: z.number().min(-100).max(100).optional(),
  volume: z.number().min(-120).max(24).optional(),
  locked: z.boolean(),
  muted: z.boolean(),
  solo: z.boolean(),
  visible: z.boolean(),
  enabled: z.boolean().optional()
})
const cfg = z.strictObject({
  threshold: z.number().min(-120).max(0),
  minimum: n,
  padding: n,
  pre: n,
  post: n,
  attack: n,
  release: n,
  sound: n,
  channel: z.enum(['both', 'left', 'right', 'average'])
})
const asset = { id, stream: z.int().min(-1).max(4096), token: id }
export const request = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('autoProfile'), value: autoProfile.optional() }),
  z.strictObject({ op: z.literal('timestamps'), value: timestamps.optional() }),
  z.strictObject({
    op: z.literal('duck'),
    token: id,
    settings: settingsSchema,
    items: z.array(z.strictObject({ clip: clipSchema, track })).max(50000),
    board,
    seed: autoPlan,
    extra: autoPlan.shape.voiceRegions,
    convert: z.boolean(),
    range: z.tuple([sample, sample]).optional()
  }),
  z.strictObject({
    op: z.literal('audition'),
    token: id,
    settings: settingsSchema,
    items: z.array(z.strictObject({ clip: clipSchema, track })).max(50000),
    board,
    start: sample,
    count: z.int().min(1).max(1152000),
    tap: pickoff.optional(),
    listen: id.optional()
  }),
  z.strictObject({ op: z.literal('cancel'), token: id }),
  z.strictObject({ op: z.literal('reset') }),
  z.strictObject({ op: z.literal('budget'), mb: z.int().min(8).max(256) }),
  z.strictObject({ op: z.literal('fxPreset'), value: fxPreset.optional() }),
  z.strictObject({ op: z.literal('noiseProfile'), value: profile.optional() }),
  z.strictObject({ op: z.literal('impulse'), ...asset, hz: z.literal([44100, 48000, 96000]) }),
  z.strictObject({
    op: z.literal('fxInput'),
    summarize: z.boolean().optional(),
    token: id,
    start: sample,
    count: z.int().min(1).max(768000),
    settings: settingsSchema,
    items: z.array(z.strictObject({ clip: clipSchema, track })).max(2000),
    board,
    channel: id,
    clip: id.optional()
  }),
  z.strictObject({ op: z.literal('snapshot'), value: snapshot.optional() }),
  z.strictObject({
    op: z.literal('loudness'),
    hz: z.literal([8000, 16000, 22050, 32000, 44100, 48000, 96000]).optional(),
    token: id,
    start: sample,
    count: z.int().positive().max(2e12),
    settings: settingsSchema,
    items: z.array(z.strictObject({ clip: clipSchema, track })).max(50000),
    board,
    options: z
      .strictObject({
        ignoreSolo: z.boolean().optional(),
        includeMuted: z.boolean().optional(),
        mixerTap: pickoff.optional(),
        raw: z.boolean().optional(),
        clipGain: z.boolean().optional(),
        trackGain: z.boolean().optional(),
        preFader: z.boolean().optional(),
        clipEffects: z.boolean().optional(),
        trackAutomation: z.boolean().optional()
      })
      .optional()
  }),
  z.strictObject({ op: z.literal('markers'), items: markers.optional() }),
  z.strictObject({ op: z.literal('inspect'), id, token: id }),
  z.strictObject({
    op: z.literal('tile'),
    ...asset,
    start: sample,
    size: z.int().positive(),
    count: z.int().positive().max(32768)
  }),
  z.strictObject({
    op: z.literal('cache'),
    ...asset,
    action: z.enum(['clear', 'generate', 'rebuild', 'info'])
  }),
  z.strictObject({ op: z.literal('analyse'), ...asset, start: n, end: n, settings: cfg, loud: z.boolean() }),
  z.strictObject({
    op: z.literal('zero'),
    ...asset,
    at: sample,
    radius: z.int().max(96000).nonnegative(),
    hz: z.int().min(8000).max(192000),
    direction: z.int().min(-1).max(1)
  }),
  z.strictObject({
    op: z.literal('mix'),
    board: board.optional(),
    stage: stage.optional(),
    watch: z.strictObject({ id, owner: id }).optional(),
    token: id,
    start: sample,
    count: z.int().positive().max(192000),
    settings: settingsSchema,
    items: z.array(z.strictObject({ clip: clipSchema, track })).max(2000),
    selected: id.optional(),
    solo: id.optional()
  })
])
export type Request = z.infer<typeof request>
export type Stream = z.infer<typeof stream>
export type Loudness = {
  clips?: number
  clipTimes?: number[]
  silenceSeconds?: number
  history?: { at: number; peak: number; momentary: number | null; short: number | null }[]
  range?: number | null
  peak?: number
  rms?: number
  integrated: number | null
  truePeak: number | null
  short: number | null
  momentary: number | null
}
export type Meters = {
  duck?: import('../duck/runtime').ReductionMeter[]
  watch?: import('../fx/engine').Watch
  channels?: Frame
  track: Stats
  clip: Stats
  mix: Stats
}
export type Reply = {
  autoProfile?: z.infer<typeof autoProfile>
  timestamps?: z.infer<typeof timestamps>
  autoPlan?: z.infer<typeof autoPlan>
  readings?: import('../duck/runtime').ReductionMeter[]
  analysis?: Analysis
  fxPreset?: FxPreset
  noiseProfile?: Profile
  snapshot?: Snapshot
  error?: string
  cancelled?: boolean
  streams?: Stream[]
  tile?: Float32Array
  pcm?: Float32Array
  peak?: Stats
  meters?: Meters
  windows?: Meters[]
  loud?: Loudness
  silences?: [number, number][]
  zero?: number
  cache?: { bytes: number; hit: boolean; seconds: number; memory: number; hits: number }
  markers?: z.infer<typeof markers>
}
