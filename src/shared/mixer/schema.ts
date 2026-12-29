import { advanced, isAdvanced } from '../fx/registry'
import { extras, validEffect, makeFX, paramLimits } from '../fx/model'
import { z } from 'zod'
import { roles, points, interpolations } from '../audio/model'
const id = z.string().min(1).max(255)
const color = z.string().regex(/^#[a-f0-9]{6}$/i)
const fader = z.number().min(-120).max(24),
  pan = z.number().min(-100).max(100)
const hz = z.int().positive().max(384000)
export const modes = ['off', 'read', 'write', 'touch', 'latch'] as const
export const types = ['gain', 'pan', 'balance', 'width', 'invert', 'delay', ...advanced] as const
export const stages = [
  'preGain',
  'postGain',
  'preFX',
  'postFX',
  'preFader',
  'postFader',
  'postPan',
  'postBus',
  'master'
] as const
export const stage = z.enum(stages)
export type Stage = z.infer<typeof stage>
export const parameter = z.enum(['fader', 'input', 'pan', 'width', 'balance', 'mute', 'duck'])
export const paramPath = z.union([parameter, z.string().regex(/^(send|fx)\/.{1,255}$/)])
const point = z.strictObject({
  id,
  sample: z.int().min(0).max(2e12),
  valueDb: z.number().min(-120).max(48000),
  mode: z.enum(interpolations),
  handleIn: z.number().min(0).max(1).optional(),
  handleOut: z.number().min(0).max(1).optional()
})
export const lane = z.strictObject({
  path: paramPath,
  hz,
  points: z
    .array(point)
    .max(100000)
    .refine((a) => a.every((p, i) => !i || p.sample > a[i - 1].sample))
})
export type Lane = z.infer<typeof lane>
export type Dot = Lane['points'][number]
export const effect = z
  .strictObject({
    ...extras,
    id,
    type: z.enum(types),
    value: z.number().min(-120).max(2000),
    wet: z.number().min(0).max(100),
    enabled: z.boolean(),
    bypass: z.boolean(),
    latencySamples: z.literal(0),
    schemaVersion: z.literal(1)
  })
  .refine(validEffect)
export type Effect = z.infer<typeof effect>
export const rack = z
  .array(effect)
  .max(8)
  .refine((a) => new Set(a.map((f) => f.id)).size === a.length)
export const fxPreset = z.strictObject({
  schemaVersion: z.literal(1),
  id,
  name: id,
  category: id,
  favorite: z.boolean(),
  effects: rack
})
export type FxPreset = z.infer<typeof fxPreset>
export const send = z.strictObject({
  id,
  target: id,
  gainDb: fader,
  pan,
  enabled: z.boolean(),
  muted: z.boolean(),
  mode: z.enum(['pre', 'post']),
  slot: z.int().min(0).max(15)
})
export type Send = z.infer<typeof send>
const detail = {
  schemaVersion: z.literal(1),
  inputGainDb: z.number().min(-60).max(24),
  balance: pan,
  width: z.number().min(0).max(200),
  swap: z.boolean(),
  phaseInvert: z.boolean(),
  dual: z.boolean(),
  left: pan,
  right: pan,
  soloSafe: z.boolean(),
  bypass: z.boolean(),
  output: id.nullable(),
  inserts: rack,
  sends: z.array(send).max(16),
  lanes: z.array(lane).max(40),
  mode: z.enum(modes)
}
export const strip = z.strictObject(detail)
export type Strip = z.infer<typeof strip>
export const channel = z.strictObject({
  ...detail,
  id,
  name: id,
  role: z.enum(roles),
  type: z.enum(['track', 'bus', 'submix', 'return', 'master']),
  color,
  enabled: z.boolean(),
  locked: z.boolean(),
  muted: z.boolean(),
  solo: z.boolean(),
  faderDb: fader,
  pan,
  automation: points.optional(),
  automationHz: z.literal([44100, 48000, 96000]).optional()
})
export type Channel = z.infer<typeof channel>
export const group = z.strictObject({
  id,
  name: id,
  color,
  members: z.array(id).min(1).max(512),
  links: z.array(z.enum(['pan', 'faderDb', 'muted', 'solo'])).max(4),
  suspended: z.boolean()
})
export type Group = z.infer<typeof group>
export const sidechain = z.strictObject({
  source: id,
  target: id,
  threshold: fader,
  reduction: z.number().min(0).max(60),
  attack: z.number().min(0).max(60000),
  hold: z.number().min(0).max(60000),
  release: z.number().min(0).max(60000),
  tap: stage,
  writePath: paramPath
})
const common = {
  schemaVersion: z.literal(1),
  bypass: z.boolean(),
  target: z.number().min(-60).max(0),
  groups: z.array(group).max(128),
  sidechains: z.array(sidechain).max(128)
}
import { program } from '../duck/model'
import { mastering } from './mastering'
export const board = z.strictObject({
  mastering: mastering.optional(),
  autoMix: program.optional(),
  ...common,
  clipTail: z.number().min(0).max(65).optional(),
  channels: z.array(channel).min(1).max(1024)
})
export type Board = z.infer<typeof board>
export const snapshot = z.strictObject({
  schemaVersion: z.literal(1),
  id,
  name: id,
  description: z.string().max(1000),
  createdAt: z.iso.datetime(),
  includeAutomation: z.boolean(),
  data: board
})
export type Snapshot = z.infer<typeof snapshot>
export const mixer = z.strictObject({
  ...common,
  master: channel,
  buses: z.array(channel).max(64),
  snapshots: z.array(snapshot).max(64)
})
export const pickoff = z.strictObject({ ids: z.array(id).max(1024), stage })
export type Tap = z.infer<typeof pickoff>
export const silence = -120
export function makeStrip(): Strip {
  return {
    schemaVersion: 1,
    inputGainDb: 0,
    balance: 0,
    width: 100,
    swap: false,
    phaseInvert: false,
    dual: false,
    left: -100,
    right: 100,
    soloSafe: false,
    bypass: false,
    output: 'MASTER',
    inserts: [],
    sends: [],
    lanes: [],
    mode: 'read'
  }
}
export function makeChannel(id: string, name: string, type: Channel['type'] = 'bus'): Channel {
  const main = type === 'master'
  return {
    ...makeStrip(),
    id,
    name,
    type,
    role: 'custom',
    color: main ? '#E5E7EB' : type === 'return' ? '#06B6D4' : '#64748B',
    enabled: true,
    locked: false,
    muted: false,
    solo: false,
    faderDb: 0,
    pan: 0,
    output: main ? null : 'MASTER'
  }
}
export function makeEffect(type: Effect['type']): Effect {
  if (isAdvanced(type)) return makeFX(type)
  return {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    type,
    latencySamples: 0,
    value: type === 'width' ? 100 : type === 'delay' ? 180 : type === 'invert' ? 1 : 0,
    wet: 100,
    enabled: true,
    bypass: false
  }
}
export function limits(path: string, c: Channel): [number, number] {
  if (path.startsWith('fx/') && path.includes(':')) {
    const f = c.inserts.find((x) => path.startsWith('fx/' + x.id + ':'))
    if (!f) throw Error('missing')
    return paramLimits(f, path.slice(f.id.length + 4))
  }
  const type = path.startsWith('fx/') ? c.inserts.find((f) => 'fx/' + f.id === path)?.type : path
  switch (type) {
    case 'duck':
      return [-40, 0]
    case 'mute':
    case 'solo':
    case 'invert':
      return [0, 1]
    case 'pan':
    case 'balance':
      return [-100, 100]
    case 'width':
      return [0, 200]
    case 'input':
      return [-60, 24]
    case 'delay':
      return [0, 2000]
    default:
      return [-120, 24]
  }
}
