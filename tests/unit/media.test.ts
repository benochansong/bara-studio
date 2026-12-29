import { beforeEach, afterEach, it, expect } from 'vitest'
import { mkdir, copyFile, readFile, writeFile, mkdtemp, rm, rename, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cacheKey, inspectMedia, subtitles } from '../../src/main/media/analysis'
import { Cache } from '../../src/main/media/cache'
import { copySource, discover } from '../../src/main/media/folders'
import { decode, encode, keyOf, locateMedia, mediaType } from '../../src/main/services/files'
import { newProject, validBins, type MediaAsset } from '../../src/shared/project'
import {
  createBin,
  changeBin,
  selectIds,
  sortedAssets,
  visibleRange
} from '../../src/renderer/src/features/library'
import { usePlaybackStore, seek, commitProject } from '../../src/renderer/src/stores/editor'
import { useLibrary, resetMedia, useQueue, cancelImport } from '../../src/renderer/src/features/media'
let dir: string, image: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'bara 테스트 '))
  image = join(dir, '전기안전관리자.PNG')
  await copyFile('tests/fixtures/bars.png', image)
})
afterEach(() => rm(dir, { recursive: true, force: true }))
it.each([
  ['bars.mp4', 'video'],
  ['bars.webm', 'video'],
  ['bars.png', 'image'],
  ['tone.wav', 'audio'],
  ['tone.mp3', 'audio']
])('registers %s', async (file, type) => {
  const asset = await inspectMedia(join(process.cwd(), 'tests/fixtures', file))
  expect(asset.type).toBe(type)
  if (type === 'audio') {
    expect(asset.metadata.duration).toBeGreaterThan(1)
    expect(asset.metadata.channels).toBe(1)
  }
})
it('registers SRT and VTT, including BOM and UTF-8', async () => {
  for (const ext of ['srt', 'vtt']) {
    const f = join(dir, '한국어 자막.' + ext)
    await writeFile(f, '\uFEFFWEBVTT\n\n1\n00:00:02.000 --> 00:00:05.150\n<b>한국어</b>')
    const a = await inspectMedia(f)
    expect(a.type).toBe('subtitle')
    expect(a.metadata.cueCount).toBe(1)
    expect((await subtitles(f)).cues[0].text).toBe('<b>한국어</b>')
  }
})
it('reads CP949 Korean text', async () => {
  const f = join(dir, '자막.srt')
  await writeFile(
    f,
    Buffer.concat([Buffer.from('1\n00:00:00,000 --> 00:00:01,000\n'), Buffer.from([0xc7, 0xd1, 0xb1, 0xdb])])
  )
  expect((await subtitles(f)).cues[0].text).toBe('한글')
})
it('reads Korean mixed-case image paths and dimensions', async () => {
  const a = await inspectMedia(image)
  expect(a.metadata).toMatchObject({ width: 320, height: 180, aspectRatio: 16 / 9 })
  expect(a.mimeType).toBe('image/png')
})
it('discovers folders without deduplicating names', async () => {
  const sub = join(dir, 'nested')
  await mkdir(sub)
  await copyFile(image, join(sub, '전기안전관리자.PNG'))
  const files = await discover([dir], new AbortController().signal, () => {})
  expect(files).toHaveLength(2)
  expect(files.map((f) => f.folders.length).sort()).toEqual([1, 2])
  expect(keyOf(files[0].path)).not.toBe(keyOf(files[1].path))
})
it('cancels folder discovery', async () => {
  const ctrl = new AbortController()
  ctrl.abort()
  expect(await discover([dir], ctrl.signal, () => {})).toEqual([])
})
it('rejects unsupported or mislabeled input', async () => {
  expect(mediaType('x.exe')).toBeUndefined()
  await copyFile('tests/fixtures/tone.mp3', image)
  await expect(inspectMedia(image)).rejects.toThrow()
})
it.each(['', 'garbage'])('rejects empty or damaged PNG %s', async (data) => {
  await writeFile(image, data)
  await expect(inspectMedia(image)).rejects.toThrow()
})
it('prevents active SVG preview', async () => {
  const f = join(dir, 'asset.svg')
  await writeFile(f, '<svg width="40" height="40"><script>alert(1)</script></svg>')
  expect((await inspectMedia(f)).preview).toBe('unsupported')
})
it('links and copies without replacing source files', async () => {
  const asset = await inspectMedia(image),
    path = join(dir, 'demo.barastudio')
  const file = await copySource(asset, path, 'skip')
  expect(await copySource(asset, path, 'skip')).toBeNull()
  const second = await copySource(asset, path, 'autoRename')
  expect(file).not.toEqual(second)
  expect(await readFile(image)).toEqual(await readFile(second!))
})
it('reuses thumbnails across runs and clears owned files only', async () => {
  const first = new Cache(dir)
  await first.load()
  const a = await inspectMedia(image)
  const key = cacheKey(a)
  const keep = join(first.path, 'external.png')
  await copyFile(image, keep)
  const thumb = 'data:image/png;base64,' + (await readFile(image)).toString('base64')
  await first.update({ key, image: thumb })
  const next = new Cache(dir)
  await next.load()
  expect(await next.find(key)).toBeTruthy()
  expect(cacheKey({ ...a, bytes: a.bytes + 1 })).not.toBe(key)
  expect(cacheKey({ ...a, modifiedAt: '2020-01-01T00:00:00.000Z' })).not.toBe(key)
  await next.update('clear')
  expect(await next.find(key)).toBeNull()
  expect((await stat(keep)).size).toBeGreaterThan(0)
  await next.update({ key, image: thumb })
  expect(await next.find(key)).toBeTruthy()
})
it('preserves ID when relinking an offline file', async () => {
  const asset = await inspectMedia(image)
  const path = join(dir, 'moved.png')
  await rename(image, path)
  const p = { ...newProject(), mediaAssets: [asset] }
  expect((await locateMedia(p, join(dir, 'demo.barastudio'))).offline).toContain(asset.id)
  expect((await inspectMedia(path, asset)).id).toBe(asset.id)
})
it('creates, renames, duplicates and removes virtual bins without changing originals', async () => {
  const bin = createBin('A', null),
    child = createBin('B', bin.id),
    a = await inspectMedia(image)
  const p = { ...newProject(), folders: [bin, child], mediaAssets: [{ ...a, folderId: bin.id }] }
  expect(changeBin(p, bin.id, 'renameBin', 'C', null).folders?.[0].name).toBe('C')
  expect(changeBin(p, bin.id, 'duplicateBin', 'D', null).folders).toHaveLength(4)
  expect(changeBin(p, bin.id, 'deleteBin', '', null).mediaAssets?.[0].folderId).toBeNull()
  expect((await stat(image)).size).toBe(a.bytes)
})
it('prevents circular bins', () => {
  const bin = createBin('A', null),
    b = createBin('B', bin.id)
  expect(validBins([{ ...bin, parentId: b.id }, b])).toBe(false)
})
it('supports multi and range selection', () => {
  const ids = ['a', 'b', 'c', 'd']
  expect(selectIds(ids, ['a'], 'd', 'a', true, false)).toEqual(['a', 'd'])
  expect(selectIds(ids, ['b'], 'd', 'b', false, true)).toEqual(['b', 'c', 'd'])
  expect(selectIds(ids, ['a', 'b'], 'a', 'b', true, false)).toEqual(['b'])
})
it('filters tags and naturally sorts names', async () => {
  const a = await inspectMedia(image)
  const mediaAssets = [10, 1, 11, 3, 2].map((n) => ({
    ...a,
    id: String(n),
    name: 'Scene ' + n,
    tags: ['기술직'],
    favorite: n === 2
  }))
  const p = { ...newProject(), mediaAssets }
  expect(sortedAssets(p, null, '기술직', 'allMedia', 'fileName', false, []).map((a) => a.id)).toEqual([
    '1',
    '2',
    '3',
    '10',
    '11'
  ])
  expect(sortedAssets(p, null, 'SCENE', 'favorites', 'fileName', false, [])).toHaveLength(1)
})
it('round trips media metadata, labels, tags and display name', async () => {
  const a: MediaAsset = {
    ...(await inspectMedia(image)),
    name: 'New',
    labelColor: 'blue',
    tags: ['foo'],
    notes: 'test',
    favorite: true
  }
  expect(decode(encode({ ...newProject(), mediaAssets: [a] })).mediaAssets[0]).toEqual(a)
  expect(a.originalName).toBe('전기안전관리자.PNG')
})
it('reads the prompt 02 shape without new asset or bin fields', async () => {
  const a = await inspectMedia(image)
  const { id, name, type, bytes, originalName, absolutePath, relativePath, modifiedAt } = a
  const doc = JSON.parse(encode(newProject()))
  doc.project.mediaAssets = [
    { id, name, type, bytes, originalName, absolutePath, relativePath, modifiedAt, folderId: 'f' }
  ]
  doc.project.folders = [{ id: 'f', name: 'Old' }]
  const restored = decode(JSON.stringify(doc))
  expect(restored.mediaAssets[0].tags).toEqual([])
  expect(restored.folders[0].parentId).toBeNull()
})
it('program state stays independent of source and stale jobs end on project switch', () => {
  commitProject(newProject())
  seek(45)
  useLibrary.setState({ source: true, sourceId: 'a' })
  expect(usePlaybackStore.getState().frame).toBe(45)
  useQueue.setState({ active: true })
  cancelImport()
  expect(useQueue.getState().stage).toBe('cancelled')
  resetMedia()
  expect(useLibrary.getState().sourceId).toBeNull()
  expect(useQueue.getState().active).toBe(false)
})
it.each([100, 500, 1000])('windows grid of %i entries', (n) => {
  const r = visibleRange(n, 4, 130, 300, 600)
  expect(r.end - r.start).toBeLessThanOrEqual(40)
})
