import { z } from 'zod'
import type { Manifest } from '../../shared/exchange/model'
import { digest, invalid, checkSize } from './safe'
export const json = (b?: Buffer): unknown =>
  !b || b.length > 8 * 1024 * 1024 ? invalid() : JSON.parse(b.toString())
const info = z.object({
  format: z.literal('org.bara-canvas.project'),
  formatVersion: z.string(),
  applicationName: z.literal('BARA CANVAS'),
  applicationVersion: z.string(),
  projectId: z.uuid(),
  projectName: z.string(),
  requiredFeatures: z.array(z.string()),
  assetCount: z.int()
})
const doc = z.object({
  width: z.int(),
  height: z.int(),
  projectId: z.uuid(),
  colorMode: z.literal('RGB'),
  bitDepth: z.literal(8),
  revision: z.int(),
  createdAt: z.number(),
  modifiedAt: z.number()
})
const rows = z
  .array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      type: z.string(),
      resourceId: z.uuid().nullable(),
      color: z.unknown().optional(),
      x: z.number(),
      y: z.number(),
      order: z.int(),
      width: z.int(),
      height: z.int(),
      transform: z.array(z.number()).length(6),
      parentId: z.uuid().nullable().optional(),
      visible: z.boolean(),
      locked: z.boolean(),
      opacity: z.number().min(0).max(1),
      blendMode: z.string()
    })
  )
  .max(5000)
export function native(files: Map<string, Buffer>): Manifest {
  const m = info.parse(json(files.get('manifest.json')))
  if (m.formatVersion !== '1.0.0') invalid('version')
  if (m.requiredFeatures.some((x) => !['raster', 'rgb8', 'normal', 'layerTree'].includes(x)))
    invalid('rasterize')
  const sums = z.record(z.string(), z.string()).parse(json(files.get('checksums.json')))
  for (const [name, b] of files)
    if (name !== 'checksums.json' && sums[name] !== digest(b)) invalid('integrity')
  if (Object.keys(sums).some((x) => !files.has(x))) invalid('integrity')
  const d = doc.parse(json(files.get('document.json')))
  checkSize(d.width, d.height)
  if (d.projectId !== m.projectId) invalid()
  const layers: Manifest['layers'] = []
  const list = rows.parse(json(files.get('layers.json')))
  if (new Set(list.map((l) => l.id)).size !== list.length) invalid()
  for (const [order, l] of list.entries()) {
    if (l.type === 'background' && !l.resourceId && l.color === null) continue
    if (
      !['image', 'raster', 'background'].includes(l.type) ||
      !l.resourceId ||
      l.parentId ||
      l.blendMode !== 'normal' ||
      l.order !== order ||
      l.transform.join(',') !== '1,0,0,1,0,0'
    )
      invalid('rasterize')
    const file = 'assets/raster/' + l.resourceId + '.png'
    if (!files.has(file)) invalid('integrity')
    layers.push({
      layerId: l.id,
      parentId: null,
      type: 'image',
      file,
      name: l.name,
      order,
      visible: l.visible,
      locked: l.locked,
      opacity: l.opacity,
      blendMode: 'normal',
      effects: [],
      bounds: { x: l.x, y: l.y, width: l.width, height: l.height }
    })
  }
  if (
    !layers.length ||
    m.assetCount !== [...files.keys()].filter((f) => f.startsWith('assets/raster/')).length
  )
    invalid('rasterize')
  return {
    schemaVersion: 1,
    exchangeId: m.projectId,
    assetId: m.projectId,
    assetName: m.projectName,
    assetType: 'document',
    sourceApplication: m.applicationName,
    sourceApplicationVersion: m.applicationVersion,
    sourceDocumentId: m.projectId,
    sourceRevision: String(d.revision),
    createdAt: new Date(d.createdAt).toISOString(),
    modifiedAt: new Date(d.modifiedAt).toISOString(),
    width: d.width,
    height: d.height,
    pixelRatio: 1,
    colorSpace: 'sRGB',
    alphaMode: 'straight',
    layers,
    dependencies: [],
    artboards: [],
    checksums: sums,
    metadata: {}
  }
}
