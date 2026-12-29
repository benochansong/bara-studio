import { expect, test } from 'vitest'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdir, mkdtemp, readFile, writeFile, rename } from 'node:fs/promises'
import { zipSync, strToU8 } from 'fflate'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { artwork } from '../exchangeFixture'
import { prepare } from '../../src/main/exchange/decode'
import { archive, safeSVG, digest } from '../../src/main/exchange/safe'
import { SourceWatch } from '../../src/main/exchange/watch'
import { type Sheet, type Material, manifest, request } from '../../src/shared/exchange/model'
import { compare, insert, motion, presets, update, usage, snapshot } from '../../src/shared/exchange/timeline'
import { newProject, active, mediaSchema } from '../../src/shared/project'
import { encode, decode } from '../../src/main/services/files'
import { validRange } from '../../src/shared/animation/model'
import { diff, replay } from '../../src/shared/recovery/delta'
const id = () => crypto.randomUUID()
const temp = () => mkdtemp(join(tmpdir(), 'Bara56-'))
const handle = id()
function material(sheet: Sheet, i = 0): Material {
  const part = sheet.parts[i]
  const asset = mediaSchema.parse({
    id: id(),
    type: 'image',
    name: part.name,
    bytes: 42,
    folderId: null,
    originalName: 'image.png',
    absolutePath: join(tmpdir(), id() + '.png'),
    relativePath: '',
    modifiedAt: sheet.modified,
    metadata: { width: part.width, height: part.height }
  })
  return { part, asset }
}
test.each(presets.slice(1))('editable motion %s', (preset) => {
  const a = motion(preset, 3, 900)!
  expect(validRange(motion(preset, 8, 2)!, 2)).toBe(true)
  expect(validRange(a, 900)).toBe(true)
  expect(a.channels.every((c) => c.keys.every((k) => k.frame < 900))).toBe(true)
})
test('Newssue • archive integrity, alpha, badge-only update and recovery', async () => {
  const dir = await temp(),
    path = await artwork(dir)
  const { sheet, png } = await prepare(path, handle, ['composite', 'badge'])
  const c = createCanvas(1920, 1080),
    g = c.getContext('2d')
  g.drawImage(await loadImage(png.get('badge')!), 0, 0)
  expect(g.getImageData(215, 128, 1, 1).data[3]).toBe(0)
  expect(g.getImageData(310, 150, 1, 1).data[3]).toBe(255)
  const inserted = insert(newProject(), sheet, [material(sheet), material(sheet, 1)], {
    placement: 'overlay',
    role: 'brand',
    at: 0,
    duration: 900,
    preset: 'parallax'
  })
  const p = decode(encode(inserted))
  const next = (await prepare(await artwork(dir, true), handle)).sheet
  const [a, b] = p.canvasLinks!
  expect(compare(a, next)).toBe('modified')
  expect(compare(b, next)).toBe('current')
  const item = material(next)
  const updated = update(
    { ...p, mediaAssets: [...p.mediaAssets, item.asset] },
    a,
    snapshot(next, item),
    'project',
    null
  )
  expect(active(updated).tracks[0]).toBe(active(p).tracks[0])
  expect(active(updated).tracks[1].clips[0]).toEqual({
    ...active(p).tracks[1].clips[0],
    assetId: item.asset.id
  })
  expect(usage(updated).get(item.asset.id)).toHaveLength(1)
  const back = update(updated, updated.canvasLinks![1], a.current, 'project', null)
  expect(active(back).tracks[1]).toEqual(active(p).tracks[1])
  expect(decode(encode(updated)).canvasLinks).toEqual(updated.canvasLinks)
  expect(replay(structuredClone(p), diff(p, updated)!)).toEqual(updated)
  const broken = JSON.parse(await readFile(path, 'utf8'))
  broken.layers[1].layerId = broken.layers[0].layerId
  expect(manifest.safeParse(broken).success).toBe(false)
  expect(manifest.safeParse({ ...broken, layers: [], schemaVersion: 2 }).success).toBe(false)
  expect(manifest.safeParse({ ...broken, layers: [], compositeFile: '../secret.png' }).success).toBe(false)
  await writeFile(join(dir, 'BaraAsset/layers/badge.png'), 'incomplete')
  await expect(prepare(path, handle)).rejects.toThrow('integrity')
}, 30000)
test('KidoSong • update only one sequence and preserve a locked episode', async () => {
  const path = await artwork(await temp())
  const { sheet } = await prepare(path, handle)
  const p = insert(newProject(), sheet, [material(sheet)], {
    role: 'character',
    placement: 'overlay',
    preset: 'character',
    at: 0,
    duration: 180
  })
  const s = active(p),
    copy = structuredClone(s)
  copy.id = id()
  copy.tracks[0].locked = true
  copy.tracks[0].clips[0].id = id()
  p.sequences.push(copy)
  const item = material(sheet)
  p.mediaAssets.push(item.asset)
  const l = p.canvasLinks![0]
  const result = update(p, l, snapshot(sheet, item), 'sequence', null)
  expect(result.sequences[1]).toBe(copy)
  expect(result.canvasLinks![0].mode).toBe('locked')
  expect(result.canvasLinks).toHaveLength(2)
  expect(() => update(result, result.canvasLinks![0], l.current, 'project', null)).toThrow('conflict')
  expect(compare(l, { ...sheet, parts: [] })).toBe('removed')
  expect(compare(l, { ...sheet, documentId: id() })).toBe('conflict')
})
test('No arbitrary commands, untrusted IPC paths, external SVG or archive traversal', () => {
  expect(request.safeParse({ op: 'app', action: 'launch', path: 'program.exe' }).success).toBe(false)
  expect(request.safeParse({ op: 'inspect', handle: 'C:/external' }).success).toBe(false)
  expect(request.safeParse({ op: 'frame', bytes: new Uint8Array(0) }).success).toBe(false)
  expect(() => archive(Buffer.from(zipSync({ '../outside.png': strToU8('abc') })))).toThrow()
  for (const svg of [
    '<script/>',
    '<use href="https://host"/>',
    '<rect onclick="x()"/>',
    '<style/>',
    '<path fill="url(http://host)"/>'
  ])
    expect(() => safeSVG(Buffer.from('<svg>' + svg + '</svg>'))).toThrow()
})
test('restricted vector input and raster formats', async () => {
  const dir = await temp(),
    svg = join(dir, 'Vector.svg')
  await writeFile(
    svg,
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><g><rect width="50" height="24" fill="red"/></g></svg>'
  )
  expect((await prepare(svg, id())).sheet.parts[0].width).toBe(160)
  const bmp = Buffer.alloc(70)
  bmp.write('BM')
  ;[70, 54, 40, 2, 2, 24 * 65536 + 1, 0, 16].forEach((v, i) =>
    bmp.writeUInt32LE(v, [2, 10, 14, 18, 22, 26, 30, 34][i])
  )
  await writeFile(join(dir, 'Image.bmp'), bmp)
  expect((await prepare(join(dir, 'Image.bmp'), id())).sheet.parts[0].width).toBe(2)
  for (const fmt of ['png', 'jpeg', 'webp'] as const) {
    const path = join(dir, 'Graphic.' + fmt)
    const c = createCanvas(192, 108)
    const b =
      fmt === 'png'
        ? c.toBuffer('image/png')
        : fmt === 'jpeg'
          ? c.toBuffer('image/jpeg')
          : c.toBuffer('image/webp')
    await writeFile(path, b)
    const { sheet, png } = await prepare(path, id(), ['composite'])
    expect(sheet.parts[0].partHash).toBe(digest(png.get('composite')!))
  }
})
test('one watcher per directory, rapid replacement is debounced, resources close', async () => {
  const dir = await temp(),
    a = join(dir, 'target.png')
  await mkdir(join(dir, 'other'))
  await writeFile(a, 'start')
  const changed: string[] = []
  const w = new SourceWatch((h) => changed.push(h))
  try {
    w.sync(new Map(Array.from({ length: 1000 }, (_, n) => [String(n), n ? join(dir, n + '.png') : a])))
    expect(w.count).toBe(1)
    await writeFile(a, 'partial')
    await writeFile(a, 'done')
    await rename(a, a + '.bak')
    await w.poll()
    await expect.poll(() => changed.filter((x) => x === '0').length, { timeout: 5000 }).toBe(1)
  } finally {
    w.close()
  }
  expect(w.count).toBe(0)
}, 20000)
