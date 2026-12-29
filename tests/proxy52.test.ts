import { test, expect } from 'vitest'
import { resolve, relative } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { inspectMedia } from '../src/main/media/analysis'
import { ProxyLibrary, fingerprint } from '../src/main/proxy/library'
import { profiles } from '../src/shared/proxy/model'
import { engineRoot, detect } from '../src/main/engine/binary'
test('4K60s to four genuine proxies with decoded timestamp verification', async () => {
  const source = resolve('test-output/Phase51/BARA_PERFORMANCE_4K/Exports/B_optimized.mp4')
  const root = resolve('test-output/Phase52/BARA_PROXY_4K_TEST')
  await mkdir(root, { recursive: true })
  const a = await inspectMedia(source)
  a.id = 'fixture52'
  const caps = await detect(engineRoot(process.cwd(), false))
  const library = new ProxyLibrary(root)
  await library.init()
  const hash = await fingerprint(source),
    results = []
  for (const size of ['1080', '720', 'quarter', 'eighth'] as const) {
    const start = performance.now()
    const { record, path, reused } = await library.build(a, profiles.parse({ size }), 'A', {
      caps,
      signal: new AbortController().signal,
      fallback: false,
      device: 'cpu',
      update: () => {}
    })
    const ms = performance.now() - start
    console.log(size, ms, record.width, record.height, record.bytes, record.timing)
    expect(record.timing?.count).toBe(1800)
    expect(record.timing?.maxErrorMs).toBeLessThan(1.1)
    expect(record.sourceWidth).toBe(3840)
    expect(record.sourceHeight).toBe(2160)
    expect(record.width).toBe({ 1080: 1920, 720: 1280, quarter: 960, eighth: 480 }[size])
    expect(record.timing?.audioSeconds).toBeCloseTo(60, 1)
    results.push({ size, path: relative('.', path), ms, reused, ...record })
  }
  expect(await fingerprint(source)).toBe(hash)
  const next = new ProxyLibrary(root)
  await next.init()
  expect((await next.links([{ asset: a, offline: true }])).filter((x) => x.status === 'ready')).toHaveLength(
    4
  )
  if (results.some((x) => !x.reused))
    await writeFile('reports/proxy-generation-report.json', JSON.stringify(results, null, 2))
  await writeFile(
    'reports/proxy-time-mapping-report.json',
    JSON.stringify(
      results.map((x) => x.timing),
      null,
      2
    )
  )
}, 1800000)
