import { z } from 'zod'
import { preferences } from '../cinematic/schema'
import { custom, type Info, type Lut, type Custom } from './model'
export const cameraStyle = z.strictObject({
  name: z.string().trim().min(1).max(64),
  settings: preferences,
  route: z.int().min(0).max(49)
})
export const request = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('saveCamera'), style: cameraStyle }),
  z.strictObject({ op: z.literal('openCamera') }),
  z.strictObject({ op: z.literal('saveDepth'), grid: z.string().regex(/^[a-f0-9]{4608}$/) }),
  z.object({ op: z.literal('open'), kind: z.enum(['cube', 'json', 'image']) }),
  z.object({ op: z.literal('info'), id: z.string().max(255) }),
  z.object({ op: z.literal('saveCube'), data: z.string().max(16000000) }),
  z.object({ op: z.literal('saveLook'), look: custom })
])
export type Request = z.infer<typeof request>
export type Reply = {
  style?: z.infer<typeof cameraStyle>
  info?: Info
  look?: Custom
  lut?: Lut
  image?: string
  name?: string
  error?: string
  saved?: boolean
} | null
