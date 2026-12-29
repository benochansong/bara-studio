import { test, expect } from 'vitest'
import { resolve, join, relative } from 'node:path'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { inspectMedia } from '../src/main/media/analysis'
import { ProxyLibrary, fingerprint } from '../src/main/proxy/library'
import { decode, encode, rebase } from '../src/main/services/files'
import { applyCommand } from '../src/renderer/src/timeline/commands'
import { active } from '../src/shared/project'
import { example } from './examplePipeline'
test('same 4K edit from proxy and original sources resolves only original files', async () => {
  const parent = 'test-output/Phase52',
    id = 'BARA_PROXY_4K_TEST',
    root = resolve(parent, id)
  const source = resolve('test-output/Phase51/BARA_PERFORMANCE_4K/Exports/B_optimized.mp4')
  const saved = resolve('test-output/Phase51/BARA_PERFORMANCE_4K/BARA_PERFORMANCE_4K.barastudio')
  await mkdir(root, { recursive: true })
  const a = await inspectMedia(source)
  a.id = 'fixture52'
  Object.assign(a.metadata, {
    duration: 60,
    width: 3840,
    height: 2160,
    frameRate: 30,
    codec: 'h264',
    hasAudio: true
  })
  a.preview = 'supported'
  const file = join(root, id + '.barastudio')
  const library = new ProxyLibrary(root)
  await library.init()
  const results = []
  const hash = await fingerprint(source)
  for (const name of ['Direct', 'ProxyEdit']) {
    if (name === 'ProxyEdit') {
      const ref = { asset: a, offline: false }
      const links = await library.links([ref])
      const link = links.find((x) => x.width === 960 && x.status === 'ready')!
      expect((await library.path(ref, link.key)).endsWith('.mp4')).toBe(true)
    }
    let p = decode(await readFile(saved, 'utf8'))
    p.name = id
    const item = active(p).tracks.find((t) => t.id === 'V2')!.clips[0]
    p.mediaAssets = p.mediaAssets.filter((x) => x.id !== item.assetId)
    item.assetId = a.id
    item.name = a.name
    p.mediaAssets.push(a)
    p = applyCommand(p, {
      type: 'edit',
      sequenceId: active(p).id,
      op: { kind: 'split', ids: [item.id], frame: 150, linked: false }
    }).project
    const second = active(p).tracks.find((t) => t.id === 'V2')!.clips[1]
    p = applyCommand(p, {
      type: 'edit',
      sequenceId: active(p).id,
      op: { kind: 'trim', points: [{ id: second.id, edge: 'end' }], delta: -5, linked: false }
    }).project
    const cuts = active(p)
      .tracks.find((t) => t.id === 'V2')!
      .clips.map((c) => [c.startFrame, c.durationFrames, c.sourceInFrame, c.sourceOutFrame])
    if (!existsSync(file)) await writeFile(file, encode(rebase(p, file)), { flag: 'wx' })
    else
      expect(
        active(decode(await readFile(file, 'utf8')))
          .tracks.find((t) => t.id === 'V2')!
          .clips.map((c) => [c.startFrame, c.durationFrames, c.sourceInFrame, c.sourceOutFrame])
      ).toEqual(cuts)
    await library.original(a)
    await example(
      id,
      () => {},
      [
        [
          name,
          { width: 3840, height: 2160, device: 'cpu', fps: '30', speed: 'veryfast' },
          1800,
          [],
          0,
          undefined,
          { autoMode: 'original' }
        ]
      ],
      false,
      undefined,
      parent,
      { hardware: false }
    )
    const report = JSON.parse(await readFile(join(root, 'Reports', name + '.json'), 'utf8'))
    const out = join(root, 'Exports', name + '.mp4')
    expect(report.mediaSources.find((s: { id: string }) => s.id === a.id).path).toBe(source)
    expect(report.mediaSources.every((s: { proxyUsed: boolean }) => !s.proxyUsed)).toBe(true)
    expect(report.frames).toBe(1800)
    results.push({
      name,
      cuts,
      hash: await fingerprint(out),
      resolution: [report.settings.width, report.settings.height],
      file: relative('.', out),
      count: report.frames,
      elapsed: report.elapsedMs
    })
  }
  await writeFile('reports/original-export-validation.json', JSON.stringify(results, null, 2))
  expect(results[0].hash).toEqual(results[1].hash)
  expect(await fingerprint(source)).toEqual(hash)
}, 3000000)
