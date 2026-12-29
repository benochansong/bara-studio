import { z } from 'zod'
import { book, brand, document, type Quality, type Asset, type Book, type Brand } from './model'
import { ink } from '../titles/model'
export const settings = z.strictObject({
  format: z
    .enum(['png', 'jpeg', 'webp', 'transparent', 'svg', 'package', 'comparison', 'mask'])
    .default('png'),
  width: z.int().min(64).max(8192).optional(),
  quality: z.int().min(1).max(100).default(92),
  compression: z.int().min(0).max(9).default(6),
  metadata: z.boolean().default(false),
  lossless: z.boolean().default(false),
  matte: ink.default('#ffffff'),
  targetKB: z.int().min(0).max(99999).default(0),
  name: z.string().max(200).default(''),
  auto: z.boolean().default(false)
})
export const scan = z.strictObject({
  count: z.int().min(1).max(40).default(5),
  interval: z.number().min(0).max(1e7).default(0),
  start: z.number().min(0).default(0),
  end: z.number().min(0).optional(),
  marks: z.array(z.number().nonnegative()).max(120).default([]),
  diversity: z.number().min(0).max(1).default(0.65),
  space: z.number().min(0).max(1).default(0.5),
  minimum: z.number().min(0).max(100).default(0)
})
export type Scan = z.infer<typeof scan>
export type Settings = z.infer<typeof settings>
const id = z.uuid()
export const command = z.discriminatedUnion('op', [
  z.strictObject({ op: z.enum(['open', 'pick', 'restore', 'reset', 'stop', 'brandIn', 'fonts', 'project']) }),
  z.strictObject({ op: z.literal('raster'), doc: document }),
  z.strictObject({
    op: z.literal('capture'),
    data: z.string().max(60000000).startsWith('data:image/png;base64,'),
    frame: z.int().nonnegative(),
    revision: z.string().max(500)
  }),
  z.strictObject({ op: z.literal('brandOut'), value: brand }),
  z.strictObject({
    op: z.literal('render'),
    doc: document,
    width: z.int().min(32).max(3840),
    only: id.optional(),
    mask: z.boolean().optional()
  }),
  z.strictObject({ op: z.literal('save'), value: book, draft: z.boolean() }),
  z.strictObject({
    op: z.literal('export'),
    value: book,
    settings,
    ids: z.array(id).min(1).max(120),
    only: id.optional()
  }),
  z.strictObject({ op: z.literal('asset'), id: z.string().max(320), job: z.boolean() }),
  z.strictObject({ op: z.literal('scan'), id, scan }),
  z.strictObject({ op: z.literal('frame'), id, seconds: z.number().min(0).max(1e8) })
])
export type Request = z.infer<typeof command>
export type Video = {
  id: string
  name: string
  width: number
  height: number
  duration: number
  fps: number
  revision: string
  chapters: number[]
}
export type Option = {
  video: string
  seconds: number
  frame: number
  score: number
  preview: string
  sharpness: number
  contrast: number
  exposure: number
  space: string
  bounds: Asset['bounds']
}
export type Response = {
  error?: string
  errors?: string[]
  data?: string
  path?: string
  files?: string[]
  quality?: Quality
  value?: Book
  brand?: Brand
  assets?: Asset[]
  videos?: Video[]
  options?: Option[]
  fonts?: string[]
  sources?: import('./model').Source[]
}
