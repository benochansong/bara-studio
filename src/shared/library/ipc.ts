import { z } from 'zod'
import {
  annotation,
  collection,
  preferences,
  recipe,
  folderOptions,
  type Catalog,
  type Analysis,
  type Item
} from './model'
import type { MediaAsset } from '../project'
const id = z.string().min(1).max(300),
  ids = z.array(id).max(50000),
  start = z.number().min(0).max(1e8)
export const request = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('load') }),
  z.strictObject({
    op: z.literal('import'),
    mode: z.enum(['files', 'folder', 'register']),
    options: folderOptions
  }),
  z.strictObject({ op: z.literal('folder'), id, action: z.enum(['scan', 'remove', 'watch', 'reveal']) }),
  z.strictObject({ op: z.literal('generate'), recipes: z.array(recipe).min(1).max(90) }),
  z.strictObject({ op: z.literal('detail'), id }),
  z.strictObject({ op: z.literal('peaks'), ids }),
  z.strictObject({ op: z.literal('analyze'), ids, start: start.optional() }),
  z.strictObject({ op: z.literal('listen'), id, start, length: z.number().positive().max(10) }),
  z.strictObject({ op: z.literal('link'), ids, copy: z.boolean() }),
  z.strictObject({ op: z.literal('info'), id, value: annotation }),
  z.strictObject({
    op: z.literal('item'),
    id,
    action: z.enum(['remove', 'relink', 'evidence', 'reveal', 'wav', 'collect'])
  }),
  z.strictObject({ op: z.literal('reference'), from: id, into: id }),
  z.strictObject({ op: z.literal('merge'), from: id, into: id }),
  z.strictObject({ op: z.literal('used'), ids }),
  z.strictObject({ op: z.literal('collections'), values: z.array(collection).max(500) }),
  z.strictObject({ op: z.literal('prefs'), value: preferences }),
  z.strictObject({
    op: z.literal('export'),
    format: z.enum(['csv', 'txt', 'public', 'collection']),
    content: z.string().max(4000000)
  }),
  z.strictObject({ op: z.literal('read') }),
  z.strictObject({ op: z.literal('cancel') }),
  z.strictObject({ op: z.literal('purge') })
])
export type Request = z.infer<typeof request>
export type Progress = { done: number; total: number; label: string }
export type Response = {
  catalog?: Catalog
  analysis?: Analysis
  peaks?: { id: string; peakTime: number }[]
  pcm?: Float32Array
  assets?: { id: string; asset: MediaAsset }[]
  selected?: string[]
  evidence?: string
  cache?: number
  error?: string
  cancelled?: boolean
  added?: number
  duplicates?: number
  issues?: string[]
  item?: Item
  unmatched?: number
}
export interface AudioProvider {
  getCapabilities(): string[]
  checkAvailability(id: string): Promise<boolean>
  searchAudio(term: string): Item[]
  getAudioMetadata(id: string): Promise<Item>
  getPreview(id: string, start: number, length: number): Promise<Float32Array>
  getLicenseInformation(id: string): Promise<Item['note']['rights']>
  importAuthorizedAudio(id: string, copy: boolean): Promise<MediaAsset>
  cancel(): void
  getProgress(): Progress
}
