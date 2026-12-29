import { test, expect } from 'vitest'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtemp, writeFile, readFile, symlink, rename, truncate, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { createCanvas } from '@napi-rs/canvas'
import { idle } from '../../src/shared/engine'
import { inspectMedia } from '../../src/main/media/analysis'
import { checkTimes } from '../../src/main/proxy/generate'
import { ProxyLibrary, fingerprint } from '../../src/main/proxy/library'
import { profiles, resolvePreview, cachePrefs, scale, smartRequest } from '../../src/shared/proxy/model'
import { recommend } from '../../src/shared/proxy/recommend'
const profile = profiles.parse({ size: 'quarter' })
const ctx = {
  caps: idle,
  signal: new AbortController().signal,
  device: 'cpu' as const,
  fallback: false,
  update: () => {}
}
async function setup() {
  const base = await mkdtemp(join(tmpdir(), 'BARA-52-'))
  const file = join(base, '투명 이미지.png')
  const c = createCanvas(48, 36)
  c.getContext('2d').fillRect(3, 6, 20, 10)
  await writeFile(file, c.toBuffer('image/png'))
  const asset = await inspectMedia(file)
  const root = join(base, 'Cache')
  const lib = new ProxyLibrary(root)
  await lib.init()
  const result = await lib.build(asset, profile, 'P', ctx)
  const ref = { asset, offline: false }
  return { base, file, lib, root, result, asset, ref }
}
test.each([23.976, 24, 25, 29.97, 30, 50, 59.94, 60])('frame mapping %f', (fps) => {
  const t = Array.from({ length: 36000 }, (_, i) => i / fps)
  expect(
    checkTimes(
      t,
      t.map((x) => Math.round(x * 90000) / 90000)
    ).maxErrorMs
  ).toBeLessThan(0.01)
  expect(checkTimes([0], [3]).count).toBe(1)
  expect(checkTimes([0, 0.05, 0.12], [0, 0.05, 0.12]).variable).toBe(true)
  expect(() => checkTimes([0, 0.05], [0, 0.1])).toThrow()
})
test('profiles and strict IPC', () => {
  expect(scale(2160, 3840, profile)).toEqual([540, 960])
  expect(scale(3840, 2160, profiles.parse({ size: 'eighth' }))).toEqual([480, 270])
  expect(scale(128, 64, profiles.parse({ size: '1440' }))).toEqual([128, 64])
  expect(smartRequest.safeParse({ op: 'proxyDelete', keys: ['../docs'] }).success).toBe(false)
  expect(profiles.safeParse({ size: 'custom', width: 40000 }).success).toBe(false)
  const p = cachePrefs.parse({})
  expect(resolvePreview('auto', true, true, true, p)).toBe('offline')
  expect(resolvePreview('auto', false, true, true, p, true)).toBe('original')
  expect(resolvePreview('only', false, false, true, p)).toBe('missing')
  expect(resolvePreview('inspect', true, true, true, p)).toBe('missing')
})
test('pin, current usage, offline protection, exact identity and cleanup of isolated owned entries only', async () => {
  const { root, file, lib, asset, result, ref } = await setup()
  const hash = await fingerprint(file),
    key = result.record.key
  const keep = join(lib.directory, 'my image.png')
  await writeFile(keep, 'user content')
  await lib.links([ref])
  await lib.pin(key, true)
  await lib.cleanup([key])
  expect(existsSync(result.path)).toBe(true)
  await lib.pin(key, false)
  await lib.links([{ asset, offline: true }])
  await lib.cleanup([key])
  expect(existsSync(result.path)).toBe(true)
  await lib.path(ref, key)
  await lib.links([ref])
  await lib.cleanup([key])
  expect(existsSync(result.path)).toBe(true)
  const reopened = new ProxyLibrary(root)
  await reopened.init()
  await reopened.links([ref])
  await reopened.cleanup([key])
  expect(existsSync(result.path)).toBe(false)
  expect(await fingerprint(file)).toBe(hash)
  expect(await readFile(keep, 'utf8')).toBe('user content')
  expect(await lib.relink(asset, keep)).toBe(false)
  expect(await lib.relink(asset, file)).toBe(true)
})
test('index recovery, corruption, source replacement, cancellation and relocation', async () => {
  const { lib, root, base, file, result, asset, ref } = await setup()
  await truncate(result.path, 0)
  expect((await lib.links([ref]))[0].status).toBe('damaged')
  await expect(lib.path(ref, result.record.key)).rejects.toThrow()
  const rebuilt = await lib.build(asset, profile, 'P', ctx)
  expect(rebuilt.reused).toBe(false)
  expect((await lib.links([ref]))[0].status).toBe('ready')
  const controller = new AbortController()
  controller.abort()
  await expect(lib.build(asset, profile, 'P', { ...ctx, signal: controller.signal })).rejects.toThrow()
  const corrupt = join(lib.directory, crypto.randomUUID() + '.json')
  await writeFile(corrupt, 'bad')
  const next = new ProxyLibrary(root)
  await next.init()
  expect(next.invalid).toBeGreaterThan(0)
  const other = join(base, 'Other')
  await mkdir(other)
  await next.relocate(other)
  expect(await fingerprint(await next.path(ref, rebuilt.record.key))).toBe(rebuilt.record.hash)
  await writeFile(file, 'new source')
  await expect(next.original(asset)).rejects.toThrow()
  expect((await next.links([ref]))[0].status).toBe('changed')
})
test('junction replacement cannot reach outside the managed directory', async () => {
  const { lib, result, base, ref } = await setup()
  await lib.links([ref])
  const outside = join(base, 'outside')
  await rename(lib.directory, outside)
  await symlink(outside, lib.directory, 'junction')
  await expect(lib.cleanup([result.record.key])).rejects.toThrow()
  expect(existsSync(result.path)).toBe(true)
})
test('high resolution by itself does not override healthy measured playback', async () => {
  const { asset } = await setup()
  const sample = {
    averageSeekLatency: 50,
    previewPerformance: 30,
    decodePerformance: 30,
    layers: 1,
    drawMs: 3
  }
  const input = { ...asset, metadata: { ...asset.metadata, width: 3840, height: 2160 } }
  expect(recommend(input, sample, true, 8192, 1e10).status).toBe('original')
  expect(recommend(input, { ...sample, averageSeekLatency: 750 }, true, 8192, 1e10).status).toBe('strong')
  expect(recommend(input, sample, true, 8192, 12).status).toBe('space')
})

test('composition dependency invalidation follows media, project, size and time', async () => {
  const { FrameCache } = await import('../../src/renderer/src/preview/render')
  const c = new FrameCache(16, 2)
  const project = {},
    layers = [['A', 'clip', 1, 'version', 'key'], ['B']]
  const base = c.composition(project, layers, [2, 4, 8])
  let closed = 0
  c.put(
    base,
    {
      close: () => {
        closed++
      }
    },
    12
  )
  expect(c.get(c.composition(project, layers, [2, 4, 8]))).toBeDefined()
  expect(c.get(c.composition(project, layers, [3, 4, 8]))).toBeUndefined()
  expect(c.get(c.composition({}, layers, [2, 4, 8]))).toBeUndefined()
  expect(c.get(c.composition(project, layers, [2, 4, 16]))).toBeUndefined()
  c.invalidate(new Set(['C']))
  expect(c.size).toBe(1)
  c.invalidate(new Set(['B']))
  expect(c.size).toBe(0)
  expect(closed).toBe(1)
})
