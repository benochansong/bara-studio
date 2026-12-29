import { createCanvas, loadImage } from '@napi-rs/canvas'
import type { Request } from '../../shared/exchange/model'
import { app } from 'electron'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { MediaSession } from '../media/session'
import { manifest, type Manifest } from '../../shared/exchange/model'
import { safeDirectory } from '../services/files'
import { digest, stable, invalid, picture } from './safe'
import { prepare } from './decode'
export async function collectExchange(
  folder: string,
  media: MediaSession,
  ids: Extract<Request, { op: 'package' }>['assets'],
  name: string,
  original?: Buffer
) {
  const exchangeId = randomUUID(),
    path = join(folder, 'BaraAsset-' + exchangeId),
    now = new Date().toISOString()
  await safeDirectory(folder)
  await mkdir(path)
  await mkdir(join(path, 'layers'))
  const m: Manifest = {
    schemaVersion: 1,
    assetId: exchangeId,
    assetType: 'layers',
    exchangeId,
    assetName: name,
    sourceApplication: 'BARA STUDIO',
    sourceApplicationVersion: app.getVersion(),
    sourceDocumentId: exchangeId,
    sourceRevision: '1',
    createdAt: now,
    modifiedAt: now,
    width: 1,
    height: 1,
    pixelRatio: 1,
    colorSpace: 'sRGB',
    alphaMode: 'straight',
    layers: [],
    artboards: [],
    dependencies: [],
    metadata: {},
    checksums: {}
  }
  const seen = new Set<string>()
  if (original) {
    await writeFile(join(path, 'Source.bcanvas'), original, { flag: 'wx' })
    m.metadata.sourceChecksum = digest(original)
    if (digest((await stable(join(path, 'Source.bcanvas'))).data) !== m.metadata.sourceChecksum)
      invalid('integrity')
  }
  for (const [i, asset] of ids.entries()) {
    const id = asset.assetId
    const layerId =
      seen.has(asset.layerId) || asset.layerId === 'composite' || asset.layerId.startsWith('board:')
        ? id
        : asset.layerId
    seen.add(layerId)
    const item = await media.source(id)
    if (item.asset.extension !== '.png') invalid('unsupported')
    const data = (await stable(item.path)).data
    if (digest(data) !== asset.partHash) invalid('integrity')
    const { width, height } = picture(data)
    m.width = Math.max(m.width, width)
    m.height = Math.max(m.height, height)
    const file = 'layers/' + i + '.png'
    await writeFile(join(path, file), data, { flag: 'wx' })
    m.checksums[file] = digest(data)
    m.layers.push({
      layerId,
      file,
      parentId: null,
      type: 'image',
      name: asset.name,
      bounds: { x: 0, y: 0, width, height },
      order: i,
      visible: asset.visible,
      locked: asset.locked,
      opacity: 1,
      blendMode: asset.blend ?? 'normal',
      effects: []
    })
  }
  const file = join(path, 'manifest.json')
  if (m.width * m.height * m.layers.length > 100_000_000) invalid('budget')
  const scale = Math.min(320 / m.width, 180 / m.height, 1)
  const preview = createCanvas(
    Math.max(1, Math.round(m.width * scale)),
    Math.max(1, Math.round(m.height * scale))
  )
  const g = preview.getContext('2d')
  for (const l of m.layers)
    if (l.visible && l.file) {
      const data = (await stable(join(path, l.file))).data
      if (digest(data) !== m.checksums[l.file]) invalid('integrity')
      const image = await loadImage(data)
      g.globalCompositeOperation = l.blendMode === 'normal' ? 'source-over' : l.blendMode
      g.drawImage(image, 0, 0, image.width * scale, image.height * scale)
    }
  const bytes = await preview.encode('png')
  await writeFile(join(path, 'preview.png'), bytes, { flag: 'wx' })
  m.previewFile = 'preview.png'
  m.checksums['preview.png'] = digest(bytes)
  await writeFile(file, JSON.stringify(manifest.parse(m), null, 2), { flag: 'wx' })
  await prepare(file, exchangeId)
  return file
}
