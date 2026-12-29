import { z } from 'zod'
import type { MediaAsset } from '../project'

export const extensions = ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'svg', 'bcanvas', 'json', 'zip', 'baraasset']
const id = z.string().trim().min(1).max(255)
const hash = z.string().regex(/^[0-9a-f]{64}$/)
const size = z.int().positive().max(16384)
export const dimensions = z.object({ width: size, height: size })
export const point = z.object({ x: z.number().min(-65536).max(65536), y: z.number().min(-65536).max(65536) })
const rel = z
  .string()
  .min(1)
  .max(300)
  .regex(/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\.(?:png|jpg|webp)$/i)
export const layer = z.strictObject({
  layerId: id,
  parentId: id.nullable().default(null),
  name: id,
  type: z.enum(['image', 'raster', 'text', 'vector', 'shape', 'group', 'background', 'mask', 'adjustment']),
  file: rel.optional(),
  order: z.int().nonnegative(),
  visible: z.boolean().default(true),
  locked: z.boolean().default(false),
  opacity: z.number().min(0).max(1).default(1),
  blendMode: z.enum(['normal', 'multiply', 'screen', 'overlay']).default('normal'),
  bounds: point.extend(dimensions.shape),
  transform: z.tuple([z.number(), z.number(), z.number(), z.number(), z.number(), z.number()]).optional(),
  anchor: point.optional(),
  mask: rel.optional(),
  sourceAssetId: id.optional(),
  effects: z.array(id).max(64).default([]),
  artboard: id.optional()
})
export const manifest = z
  .strictObject({
    schemaVersion: z.literal(1),
    exchangeId: id,
    assetId: id,
    assetName: id,
    assetType: id,
    sourceApplication: id,
    sourceApplicationVersion: id,
    sourceDocumentId: id,
    sourceRevision: id,
    createdAt: z.iso.datetime(),
    modifiedAt: z.iso.datetime(),
    ...dimensions.shape,
    pixelRatio: z.number().positive().max(16),
    colorSpace: z.enum(['sRGB', 'Rec.709']),
    alphaMode: z.enum(['straight', 'opaque']),
    previewFile: rel.optional(),
    compositeFile: rel.optional(),
    layers: z.array(layer).max(5000),
    artboards: z
      .array(z.object({ id, name: id, file: rel }))
      .max(256)
      .default([]),
    dependencies: z.array(rel).max(5000).default([]),
    checksums: z.record(rel, hash),
    metadata: z.record(id, z.string().max(1000)).default({})
  })
  .refine((m) => {
    const parents = new Map(m.layers.map((l) => [l.layerId, l.parentId]))
    if (parents.size !== m.layers.length || new Set(m.artboards.map((a) => a.id)).size !== m.artboards.length)
      return false
    return m.layers.every((l) => {
      let cursor = l.parentId,
        n = 0
      while (cursor !== null) {
        if (++n > 64 || !parents.has(cursor)) return false
        cursor = parents.get(cursor)!
      }
      return l.layerId !== 'composite' && !l.layerId.startsWith('board:')
    })
  })
export type Manifest = z.infer<typeof manifest>
export const modes = ['ask', 'auto', 'manual', 'locked'] as const
export const fits = ['visual', 'scale', 'fit', 'fill', 'original', 'custom'] as const
export type Fit = (typeof fits)[number]
export const roles = [
  'overlay',
  'background',
  'brand',
  'character',
  'graphic',
  'thumbnailA',
  'thumbnailB',
  'thumbnailC'
] as const
export const version = z.object({
  id: z.uuid(),
  assetId: id,
  hash,
  revision: id,
  partHash: hash,
  ...dimensions.shape,
  at: z.iso.datetime(),
  modified: z.iso.datetime(),
  name: id,
  order: z.int(),
  layerId: id,
  origin: id,
  parent: id.nullable(),
  visible: z.boolean(),
  locked: z.boolean(),
  blend: layer.shape.blendMode.optional(),
  affected: z.array(id).max(100000).default([]),
  source: z.string().max(4096)
})
export const link = z.object({
  id: z.uuid(),
  handle: z.uuid().nullable(),
  documentId: id,
  application: id,
  role: z.enum(roles),
  mode: z.enum(modes),
  current: version,
  versions: z.array(version).max(5000),
  ignored: hash.optional()
})
export type Version = z.infer<typeof version>
export type Link = z.infer<typeof link>
export type Role = Link['role']
export type Part = Pick<
  Version,
  'layerId' | 'name' | 'parent' | 'order' | 'partHash' | 'visible' | 'locked' | 'width' | 'height'
> & { thumb: string; alpha: boolean; blend: 'normal' | 'multiply' | 'screen' | 'overlay' }
export type Sheet = {
  handle: string
  source: string
  hash: string
  modified: string
  application: string
  appVersion: string
  documentId: string
  revision: string
  name: string
  parts: Part[]
  warning?: string
  colorSpace: string
}
export type Material = { part: Part; asset: MediaAsset }
export type AppInfo = {
  state: 'notConfigured' | 'available' | 'incompatible' | 'disconnected' | 'missing' | 'failed'
  path?: string
  version?: string
  lastLaunch?: string
}
export const appOps = [
  'status',
  'detect',
  'locate',
  'test',
  'launch',
  'disconnect',
  'reset',
  'reconnect'
] as const
export const request = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('app'), action: z.enum(appOps) }),
  z.strictObject({ op: z.literal('pick') }),
  z.strictObject({ op: z.literal('inspect'), handle: z.uuid() }),
  z.strictObject({
    op: z.literal('watch'),
    handles: z.array(z.uuid()).max(10000),
    stamps: z.record(z.uuid(), z.iso.datetime()).optional()
  }),
  z.strictObject({ op: z.literal('locate'), hashes: z.array(hash).min(1).max(10000) }),
  z.strictObject({ op: z.literal('apply'), handle: z.uuid(), hash, ids: z.array(id).min(1).max(256) }),
  z.strictObject({ op: z.literal('edit'), assetId: id, handle: z.uuid().optional(), launch: z.boolean() }),
  z.strictObject({ op: z.literal('reveal'), handle: z.uuid() }),
  z.strictObject({
    op: z.literal('package'),
    assets: z
      .array(
        z.strictObject({
          assetId: id,
          partHash: hash,
          layerId: id,
          name: id,
          blend: layer.shape.blendMode.optional(),
          visible: z.boolean(),
          locked: z.boolean()
        })
      )
      .min(1)
      .max(256),
    name: id,
    original: z.strictObject({ handle: z.uuid(), hash }).optional()
  }),
  z.strictObject({
    op: z.literal('frame'),
    bytes: z.instanceof(Uint8Array).refine((v) => v.length > 0 && v.length <= 67108864),
    projectId: id,
    sequenceId: id,
    frame: z.int().nonnegative(),
    revision: z.int().nonnegative(),
    timecode: id,
    monitor: z.enum(['source', 'program', 'thumbnail']),
    launch: z.boolean()
  })
])
export type Request = z.infer<typeof request>
export type Found = Pick<Sheet, 'source' | 'hash' | 'handle' | 'documentId' | 'modified'> & {
  layers: Record<string, string>
}
export type Reply = {
  matches?: Found[]
  error?: string
  app?: AppInfo
  sheet?: Sheet
  assets?: Material[]
  saved?: string
  cancelled?: boolean
  launched?: boolean
}
