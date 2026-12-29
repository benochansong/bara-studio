import { createCanvas, loadImage } from '@napi-rs/canvas'
import { test, expect } from 'vitest'
import { resolve, join } from 'node:path'
import { existsSync } from 'node:fs'
import { writeFile, mkdir, readFile } from 'node:fs/promises'
import { idle } from '../src/shared/engine'
import { inspectMedia } from '../src/main/media/analysis'
import { ProxyLibrary } from '../src/main/proxy/library'
import { profiles } from '../src/shared/proxy/model'
import { decode, encode, rebase } from '../src/main/services/files'
import { active, newProject } from '../src/shared/project'
import { applyCommand } from '../src/renderer/src/timeline/commands'
test('sequential 4K and 8K landscape, portrait, alpha and reuse', async () => {
  const id = 'BARA_IMAGE_PROXY_TEST',
    root = resolve('test-output/Phase52', id),
    dir = join(root, 'Media')
  await mkdir(dir, { recursive: true })
  const library = new ProxyLibrary(root)
  await library.init()
  const ctx = {
    caps: idle,
    device: 'cpu' as const,
    fallback: false,
    signal: new AbortController().signal,
    update: () => {}
  }
  const a = [],
    rows = []
  for (let i = 0; i < 100; i++) {
    const large = i % 48 === 0,
      portrait = i % 3 === 0
    const h = large ? 4320 : 2160,
      w = large ? 7680 : 3840
    const path = join(dir, 'UHD-' + String(i).padStart(3, '0') + '.png')
    if (!existsSync(path)) {
      const c = createCanvas(portrait ? h : w, portrait ? w : h),
        g = c.getContext('2d')
      g.fillStyle = '#101725'
      g.fillRect(24, 24, c.width - 48, c.height - 48)
      g.fillStyle = '#4389ed'
      for (let j = 0; j < 14; j++)
        g.fillRect(120 + j * 112, 1600 - (((i + 99) * (j + 13) * 67) % 900), 70, 900)
      g.font = 'bold 174px Arial'
      g.fillStyle = '#ffffff'
      g.fillText('UHD   ' + (i + 1), 110, 360)
      await writeFile(path, await c.encode('png'), { flag: 'wx' })
      c.width = 1
    }
    const asset = await inspectMedia(path)
    asset.id = 'photo52-' + i
    asset.preview = 'supported'
    a.push(asset)
    for (const size of i < 2 ? (['half', 'quarter', 'eighth'] as const) : (['quarter'] as const)) {
      const start = performance.now()
      const item = await library.build(asset, profiles.parse({ size }), id, ctx)
      const ms = performance.now() - start
      if (i < 2) {
        const img = await loadImage(item.path)
        const c = createCanvas(2, 2),
          g = c.getContext('2d')
        g.drawImage(img, 0, 0)
        expect(g.getImageData(0, 0, 1, 1).data[3]).toBe(0)
      }
      rows.push({
        i,
        size,
        ms,
        portrait,
        large,
        rss: process.memoryUsage().rss,
        width: item.record.width,
        height: item.record.height,
        reused: item.reused
      })
    }
    if (i % 10 === 0) console.log(i, rows.at(-1))
  }
  let p = newProject(id)
  p.mediaAssets.push(...a)
  p = applyCommand(p, {
    type: 'place',
    input: {
      payload: { kind: 'bara-media', projectId: p.id, assetIds: a.map((x) => x.id) },
      video: 'V1',
      audio: 'A1',
      mode: 'videoOnly',
      start: 0,
      seconds: 3
    }
  }).project
  const file = join(root, id + '.barastudio')
  if (!existsSync(file)) await writeFile(file, encode(rebase(p, file)), { flag: 'wx' })
  const reopened = decode(await readFile(file, 'utf8'))
  expect(active(reopened).tracks.find((t) => t.id === 'V1')?.clips).toHaveLength(100)
  const next = new ProxyLibrary(root)
  await next.init()
  const start = performance.now()
  const links = await next.links(a.map((asset) => ({ asset, offline: false })))
  expect(links.filter((x) => x.status === 'ready')).toHaveLength(104)
  const openMs = performance.now() - start
  for (let i = 0; i < 10; i++)
    expect((await next.build(a[i], profiles.parse({ size: 'quarter' }), id, ctx)).reused).toBe(true)
  const { entries, bytes, hits, misses } = await next.dashboard()
  await writeFile(
    rows.every((x) => x.reused) ? 'reports/cache-warm.json' : 'reports/cache-statistics.json',
    JSON.stringify({ rows, openMs, bytes, hits, misses, entries: entries.length }, null, 2)
  )
}, 2400000)
