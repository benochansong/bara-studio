import { dirname, join, basename, extname } from 'node:path'
import { createCanvas, loadImage, type Canvas } from '@napi-rs/canvas'
import { manifest, type Sheet, type Part, type Manifest } from '../../shared/exchange/model'
import { archive, picture, stable, digest, checkSize, invalid } from './safe'
import { native, json } from './native'
import { z } from 'zod'

export type Prepared = { sheet: Sheet; png: Map<string, Buffer> }
export async function prepare(source: string, handle: string, selected: string[] = []): Promise<Prepared> {
  const { data, modified } = await stable(source)
  const ext = extname(source).toLowerCase()
  const png = new Map<string, Buffer>(),
    hash = digest(data)
  const sheet: Sheet = {
    handle,
    hash,
    modified,
    application: 'Image',
    appVersion: '',
    documentId: handle,
    revision: hash.slice(0, 12),
    name: basename(source),
    parts: [],
    source,
    colorSpace: 'sRGB'
  }
  let pixels = 0
  const canvas = (w: number, h: number) => {
    checkSize(w, h)
    if ((pixels += w * h) > 110_000_000) invalid('budget')
    return createCanvas(w, h)
  }
  async function raster(b: Buffer, svg = false) {
    const info = picture(b, svg)
    if (info.type === 'jpg' || b.subarray(0, 65536).includes('iCCP') || b.subarray(0, 65536).includes('ICCP'))
      sheet.warning = 'profile'
    const img = await loadImage(b)
    checkSize(img.width, img.height)
    if (img.width !== info.width || img.height !== info.height) invalid('rasterize')
    return img
  }
  async function add(
    c: Canvas,
    layerId: string,
    name: string,
    order: number,
    l?: Manifest['layers'][number]
  ) {
    const { width, height } = c
    const scale = Math.min(1, 192 / width, 128 / height)
    const thumb = createCanvas(
      Math.max(1, Math.round(width * scale)),
      Math.max(1, Math.round(height * scale))
    )
    thumb.getContext('2d').drawImage(c, 0, 0, thumb.width, thumb.height)
    const bytes = await c.encode('png')
    const alpha = thumb
      .getContext('2d')
      .getImageData(0, 0, thumb.width, thumb.height)
      .data.some((v, i) => i % 4 === 3 && v < 255)
    const part: Part = {
      name,
      layerId,
      width,
      height,
      alpha,
      thumb: thumb.toDataURL('image/png'),
      order,
      locked: l?.locked ?? false,
      visible: l?.visible ?? true,
      parent: l?.parentId ?? null,
      blend: l?.blendMode ?? 'normal',
      partHash: digest(bytes)
    }
    if (selected.includes(layerId)) png.set(layerId, bytes)
    sheet.parts.push(part)
  }
  if (!['.zip', '.json', '.baraasset', '.bcanvas'].includes(ext)) {
    const img = await raster(data, ext === '.svg')
    const c = canvas(img.width, img.height)
    c.getContext('2d').drawImage(img, 0, 0)
    await add(c, 'composite', sheet.name, 0)
    return { sheet, png }
  }
  const files = ext === '.json' ? new Map([['manifest.json', data]]) : archive(data)
  const header = json(files.get('manifest.json'))
  const nativeFile = ext === '.bcanvas'
  let spec: Manifest
  if (nativeFile) spec = native(files)
  else if ((header as { version?: number })?.version === 1 && ext === '.zip') {
    const raw = z
      .object({
        assets: z
          .array(z.object({ id: z.string().min(1).max(200), path: z.string(), name: z.string().max(255) }))
          .min(1)
          .max(32)
      })
      .parse(header)
    sheet.application = 'BARA CANVAS'
    sheet.appVersion = 'ZIP v1'
    for (const [i, a] of raw.assets.entries()) {
      if (!a.path.endsWith('.png') || sheet.parts.some((p) => p.layerId === a.id)) invalid()
      const img = await raster(files.get(a.path) ?? invalid())
      const c = canvas(img.width, img.height)
      c.getContext('2d').drawImage(img, 0, 0)
      await add(c, a.id, a.name, i)
    }
    return { sheet, png }
  } else {
    if ((header as { schemaVersion?: number })?.schemaVersion !== 1) invalid('version')
    spec = manifest.parse(header)
  }
  const m = spec
  Object.assign(sheet, {
    application: m.sourceApplication,
    appVersion: m.sourceApplicationVersion,
    documentId: m.sourceDocumentId,
    revision: m.sourceRevision,
    name: m.assetName,
    colorSpace: m.colorSpace
  })
  if (m.colorSpace !== 'sRGB' || nativeFile) sheet.warning = 'profile'
  let total = 0
  const checked = async (path: string) => {
    const file = ext === '.json' ? (await stable(join(dirname(source), path))).data : files.get(path)
    if (!file || digest(file) !== m.checksums[path]) return invalid('integrity')
    if ((total += file.length) > 180 * 1024 * 1024) invalid('budget')
    return file
  }
  const image = async (path: string) => raster(await checked(path))
  if (m.previewFile) picture(await checked(m.previewFile))
  for (const dep of new Set(m.dependencies)) await checked(dep)
  if (m.layers.length > 256 || m.layers.length * m.width * m.height > 100_000_000) invalid('budget')
  const whole = canvas(m.width, m.height)
  const ctx = whole.getContext('2d')
  const groups = new Map(m.layers.filter((l) => l.type === 'group').map((l) => [l.layerId, l]))
  for (const l of m.layers.sort((a, b) => a.order - b.order)) {
    if (l.type === 'group') {
      if (l.opacity !== 1 || l.mask || l.transform || l.blendMode !== 'normal' || l.effects.length)
        invalid('rasterize')
      continue
    }
    if (!l.file) {
      if (m.compositeFile) {
        sheet.warning = 'flatten'
        continue
      }
      return invalid('rasterize')
    }
    if (l.effects.length || ['text', 'vector', 'adjustment', 'shape'].includes(l.type))
      sheet.warning = 'flatten'
    let parent = l.parentId
    while (parent) {
      const group = groups.get(parent) ?? invalid()
      l.visible &&= group.visible
      l.locked ||= group.locked
      parent = group.parentId
    }
    const c = canvas(m.width, m.height),
      g = c.getContext('2d'),
      b = l.bounds
    const img = await image(l.file)
    if (img.width !== b.width || img.height !== b.height) invalid('integrity')
    if (l.transform) g.transform(...l.transform)
    g.globalAlpha = l.opacity
    g.drawImage(img, b.x, b.y)
    if (l.mask) {
      const mask = await image(l.mask)
      if (mask.width !== img.width || mask.height !== img.height) invalid('integrity')
      g.globalAlpha = 1
      g.globalCompositeOperation = 'destination-in'
      g.drawImage(mask, b.x, b.y)
    }
    if (l.visible) {
      ctx.globalCompositeOperation = l.blendMode === 'normal' ? 'source-over' : l.blendMode
      ctx.drawImage(c, 0, 0)
    }
    await add(c, l.layerId, l.name, l.order, l)
  }
  if (m.compositeFile) {
    const img = await image(m.compositeFile)
    if (img.width !== m.width || img.height !== m.height) invalid('integrity')
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, m.width, m.height)
    ctx.drawImage(img, 0, 0)
  } else if (!sheet.parts.length && !m.artboards.length) invalid()
  if (sheet.parts.length || m.compositeFile) await add(whole, 'composite', m.assetName, -1)
  for (const a of m.artboards) {
    const img = await image(a.file)
    const c = canvas(img.width, img.height)
    c.getContext('2d').drawImage(img, 0, 0)
    await add(c, 'board:' + a.id, a.name, 0)
  }
  if (m.alphaMode === 'opaque' && sheet.parts.find((p) => p.layerId === 'composite')?.alpha)
    invalid('integrity')
  return { sheet, png }
}
