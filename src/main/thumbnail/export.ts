import { vectorSource } from './vector'
import { delivery } from '../../shared/thumbnail/delivery'
import { createCanvas, loadImage, type Canvas } from '@napi-rs/canvas'
import { readFile, mkdtemp } from 'node:fs/promises'
import { join, basename } from 'node:path'
import { imageSize } from 'image-size'
import { type Doc, type Book, type Quality } from '../../shared/thumbnail/model'
import type { Settings } from '../../shared/thumbnail/ipc'
import { render, type Media } from './render'
import { clean, put, serialize } from './store'
import { safeDirectory } from '../services/files'
export async function output(dir: string, name: string, c: Canvas, q: Settings) {
  const fmt = q.format === 'jpeg' ? 'jpeg' : q.format === 'webp' ? 'webp' : 'png'
  const metaFields = q.metadata ? { title: name, resolution: 96 } : {}
  let quality = q.lossless && fmt === 'webp' ? 100 : q.quality
  const encode = () =>
    fmt === 'png'
      ? c.encode('png', { compressionLevel: q.compression, ...metaFields })
      : fmt === 'jpeg'
        ? c.encode('jpeg', { quality, ...metaFields })
        : c.encode('webp', quality)
  let bytes = await encode()
  while (
    q.targetKB &&
    bytes.length > q.targetKB * 1024 &&
    quality > 45 &&
    fmt !== 'png' &&
    !(q.lossless && fmt === 'webp')
  ) {
    quality = Math.max(45, quality - 5)
    bytes = await encode()
  }
  const file = await put(dir, name, bytes),
    data = await readFile(file),
    meta = imageSize(data),
    img = await loadImage(data)
  if (meta.type !== (fmt === 'jpeg' ? 'jpg' : fmt) || img.width !== c.width || img.height !== c.height)
    throw Error('verify')
  const check = createCanvas(img.width, img.height),
    ctx = check.getContext('2d')
  ctx.drawImage(img, 0, 0)
  const raw = ctx.getImageData(0, 0, img.width, img.height).data,
    original = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
  let min = 255,
    max = 0,
    diff = 0
  for (let i = 3; i < raw.length; i += 4) {
    min = Math.min(min, raw[i])
    max = Math.max(max, raw[i])
    diff +=
      Math.abs(raw[i - 1] - original[i - 1]) +
      Math.abs(raw[i - 2] - original[i - 2]) +
      Math.abs(raw[i - 3] - original[i - 3])
  }
  return {
    file,
    width: img.width,
    height: img.height,
    ratio: img.width / img.height,
    format: meta.type,
    bytes: data.length,
    quality: fmt === 'png' ? null : quality,
    overLimit: !!q.targetKB && data.length > q.targetKB * 1024,
    alpha: [min, max],
    meanRGBError: diff / (raw.length * 0.75)
  }
}
async function exchange(dir: string, b: Book, d: Doc, c: Canvas, media: Media, q: Settings) {
  const vectors: { layer: string; file: string }[] = [],
    layers: string[] = [],
    masks: string[] = [],
    png = { ...q, format: 'png' as const }
  await output(dir, 'Preview.png', c, png)
  for (const [i, l] of d.layers.entries()) {
    const result = await render(d, media, d.width, l.id)
    if (result.quality.status === 'Error') throw Error('missing')
    const name = String(i + 1).padStart(3, '0') + '_' + clean(l.name) + '.png'
    layers.push(basename((await output(dir, name, result.canvas, png)).file))
    const svg = vectorSource(d, l)
    if (svg) vectors.push({ layer: l.id, file: basename(await put(dir, 'Vector_' + (i + 1) + '.svg', svg)) })
    if (l.alpha.steps.length || l.alpha.invert) {
      const m = await render(d, media, d.width, l.id, true)
      masks.push(basename((await output(dir, 'Mask_' + (i + 1) + '.png', m.canvas, png)).file))
    }
  }
  const value = {
    schemaVersion: 1,
    sourceApplication: 'BARA STUDIO',
    documentId: d.id,
    documentName: d.name,
    canvasWidth: d.width,
    canvasHeight: d.height,
    colorSpace: d.colorSpace,
    layers: d.layers,
    groups: d.layers.filter((l) => l.type === 'group'),
    rasterAssets: layers,
    vectorAssets: vectors,
    textLayers: d.layers.filter((l) => l.type === 'text'),
    fontReferences: Array.from(new Set(d.layers.map((l) => l.font))),
    masks,
    effects: d.layers.map((l) => l.textStyle),
    transforms: d.layers.map(({ x, y, w, h, rotation, scale }) => ({ x, y, w, h, rotation, scale })),
    blendModes: d.layers.map((l) => l.mode),
    metadata: d.source
  }
  const assets = b.assets.filter((a) => d.layers.some((l) => l.asset === a.id))
  await put(
    dir,
    'Editable.json',
    serialize({ ...b, assets, documents: [d], active: d.id, selected: [d.id] }, media)
  )
  return put(dir, 'BaraGraphicExchange.json', JSON.stringify(value, null, 2))
}
export async function deliver(
  dir: string,
  b: Book,
  d: Doc,
  media: Media,
  q: Settings,
  name: string,
  only?: string
) {
  const transparent = ['mask', 'transparent'].includes(q.format)
  if (q.format === 'mask' && !only) throw Error('selection')
  const { canvas, quality } = await render(
    d,
    media,
    q.width || d.width,
    only,
    q.format === 'mask',
    transparent ? null : d.background
  )
  if (quality.status === 'Error') throw Error(quality.findings.find((f) => f.level === 'Error')!.code)
  if (q.auto && quality.status !== 'Passed') throw Error('review')
  if (q.format === 'jpeg') {
    const ctx = canvas.getContext('2d')
    ctx.globalCompositeOperation = 'destination-over'
    ctx.fillStyle = q.matte
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  if (q.format === 'package') {
    await safeDirectory(dir)
    return {
      file: await exchange(await mkdtemp(join(dir, clean(name) + '_')), b, d, canvas, media, q),
      quality
    }
  }
  if (q.format === 'svg') {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      canvas.width +
      '" height="' +
      canvas.height +
      '"><image width="100%" height="100%" href="' +
      canvas.toDataURL('image/png') +
      '"/></svg>'
    const file = await put(dir, name + '.svg', svg)
    if ((await readFile(file, 'utf8')) !== svg) throw Error('verify')
    return { file, quality }
  }
  const check = await output(
    dir,
    name + ({ jpeg: '.jpg', webp: '.webp' }[q.format as 'jpeg' | 'webp'] || '.png'),
    canvas,
    q
  )
  if (check.overLimit) {
    quality.findings.push({ code: 'limit', level: 'Warning' })
    if (quality.status === 'Passed') quality.status = 'Warning'
  }
  return { file: check.file, check, quality }
}
export async function compare(
  dir: string,
  docs: Doc[],
  media: Media,
  q: Settings,
  name = 'Thumbnail_Comparison'
) {
  const cols = Math.min(3, docs.length),
    w = 576,
    h = 355
  const c = createCanvas(cols * w, Math.ceil(docs.length / cols) * h),
    ctx = c.getContext('2d')
  ctx.fillStyle = '#15191f'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.font = 'bold 18px "Segoe UI"'
  ctx.fillStyle = '#ffffff'
  for (const [i, d] of docs.entries()) {
    const x = (i % cols) * w,
      y = Math.floor(i / cols) * h,
      width = Math.min(560, Math.round((315 * d.width) / d.height))
    const v = await render(d, media, width)
    if (v.quality.status === 'Error') throw Error('missing')
    ctx.drawImage(v.canvas, x + (w - width) / 2, y + 7)
    ctx.fillText(d.variant + '   ' + d.strategy + '    ' + v.quality.score + '/100', x + 11, y + 345, w - 26)
  }
  return output(dir, name + '.png', c, { ...q, format: 'png' })
}
export async function batch(
  root: string,
  b: Book,
  media: Media,
  ids: string[],
  q: Settings,
  signal?: AbortSignal,
  only?: string
) {
  await safeDirectory(root)
  const dir = await mkdtemp(join(root, 'Thumbnail_Production_')),
    files: string[] = [],
    errors: string[] = [],
    reports: { id: string; file: string; quality: Quality }[] = []
  const docs = b.documents.filter((d) => ids.includes(d.id))
  if (!docs.length) throw Error('selection')
  if (q.format === 'comparison') files.push((await compare(dir, docs, media, q)).file)
  else
    for (const [i, d] of docs.entries()) {
      if (signal?.aborted) {
        errors.push('stop')
        break
      }
      try {
        const dest = join(
          dir,
          q.format === 'package'
            ? '04_Editable'
            : d.source.short
              ? '03_Shorts_Cover'
              : docs.length > 1
                ? '02_Variations'
                : '01_Final'
        )
        const row = await deliver(dest, b, d, media, q, (q.name || d.name) + '_' + d.variant, only)
        files.push(row.file)
        reports.push({ id: d.id, ...row })
        if (row.check?.overLimit) errors.push(i + 1 + ' limit')
      } catch (e) {
        errors.push(i + 1 + ' ' + (e instanceof Error ? e.message : 'export'))
      }
      await put(join(dir, '06_Reports'), 'Checkpoint.json', JSON.stringify({ reports, errors }), true)
    }
  const report = join(dir, '06_Reports')
  await put(report, 'Thumbnail_Quality_Report.json', JSON.stringify(reports, null, 2))
  await put(
    report,
    'Thumbnail_Source_References.json',
    JSON.stringify(
      docs.map((d) => ({ id: d.id, source: d.source, media: d.sourceMediaId, frame: d.sourceFrame })),
      null,
      2
    )
  )
  await put(report, 'ProductionDeliverables.json', JSON.stringify(delivery(b, reports, errors), null, 2))
  return { files, errors, path: dir }
}
