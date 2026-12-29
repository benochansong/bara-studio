import { dictionary, type Entry } from '../korean/model'
import { z } from 'zod'
import { input, type Voice, type Take } from './model'
import type { MediaAsset } from '../project'
const id = z.string().min(1).max(255)
export const formats = {
  wav: 'pcm_s24le',
  wav16: 'pcm_s16le',
  wav32: 'pcm_f32le',
  flac: 'flac',
  mp3: 'libmp3lame',
  aac: 'aac',
  m4a: 'aac',
  ogg: 'libvorbis'
}
export const rates = [16000, 22050, 24000, 44100, 48000, 96000] as const
export const query = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('getDictionary') }),
  z.strictObject({ op: z.literal('importDictionary') }),
  z.strictObject({ op: z.literal('saveDictionary'), entries: dictionary, base: z.string().max(255) }),
  z.strictObject({
    op: z.literal('exportDictionary'),
    entries: dictionary,
    format: z.enum(['json', 'csv', 'txt'])
  }),
  z.strictObject({
    op: z.enum([
      'voices',
      'localVoices',
      'cancel',
      'clear',
      'open',
      'import',
      'piper',
      'unload',
      'folder',
      'disconnect'
    ]),
    ko: z.boolean().optional()
  }),
  z.strictObject({
    op: z.literal('azure'),
    region: z.string().regex(/^[a-z][a-z0-9]{2,31}$/),
    key: z.string().min(1).max(1024),
    price: z.number().positive().max(1e6),
    budget: z.number().positive().max(1e6),
    ko: z.boolean()
  }),
  z.strictObject({
    op: z.literal('generate'),
    projectId: id.optional(),
    input,
    preview: z.boolean(),
    force: z.boolean(),
    ko: z.boolean()
  }),
  z.strictObject({
    op: z.literal('export'),
    rate: z.number().refine((n) => rates.some((r) => r === n)),
    format: z.enum(['wav', 'wav16', 'wav32', 'flac', 'mp3', 'aac', 'm4a', 'ogg']),
    items: z
      .array(z.strictObject({ id, before: z.int().min(0).max(960000) }))
      .min(1)
      .max(5000)
  })
])
export type Query = z.infer<typeof query>
export type Reply = {
  entries?: Entry[]
  error?: string
  voices?: Voice[]
  bytes?: number
  take?: Take
  assets?: MediaAsset[]
  text?: string
  path?: string
  price?: number
  remaining?: number
  modelBytes?: number
  formats?: (keyof typeof formats)[]
}
