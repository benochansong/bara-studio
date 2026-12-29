import { test, expect } from 'vitest'
import { join, resolve, relative } from 'node:path'
import { mkdir, copyFile, writeFile, rename, readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { newProject, active, contentLength } from '../src/shared/project'
import { profiles } from '../src/shared/proxy/model'
import { applyCommand } from '../src/renderer/src/timeline/commands'
import { ProxyLibrary, fingerprint } from '../src/main/proxy/library'
import { detect, engineRoot } from '../src/main/engine/binary'
import { decode, encode, rebase } from '../src/main/services/files'
import { inspectMedia } from '../src/main/media/analysis'
import { example } from './examplePipeline'
test('long form file disconnection, offline cut, matching, source recovery and shared short proxies', async () => {
  const caps = await detect(engineRoot(process.cwd(), false)),
    parent = 'test-output/Phase52'
  for (const long of [true, false]) {
    const id = long ? 'BARA_LONGFORM_PROXY_TEST' : 'BARA_SHORTS_CACHE_TEST',
      dir = resolve(parent, id)
    const src = resolve(
      'test-output/Phase51',
      long ? 'BARA_PERFORMANCE_DOCUMENTARY/Exports/D_amf.mp4' : 'BARA_PERFORMANCE_CAREER/Exports/C_amf.mp4'
    )
    const frames = long ? 36000 : 27000
    const path = join(dir, 'Media', '원본 영상.mp4'),
      file = join(dir, 'Imported.barastudio')
    await mkdir(join(dir, 'Media'), { recursive: true })
    if (!existsSync(path)) await copyFile(src, path, 1)
    const a = await inspectMedia(path)
    a.id = long ? 'doc52' : 'shorts52'
    Object.assign(a.metadata, {
      width: 1920,
      height: 1080,
      frameRate: 30,
      duration: frames / 30,
      codec: 'h264',
      hasAudio: true,
      channels: 2,
      sampleRate: 48000
    })
    a.preview = 'supported'
    const lib = new ProxyLibrary(dir)
    await lib.init()
    const p = profiles.parse({ size: '360' }),
      ctx = {
        caps,
        device: 'cpu' as const,
        fallback: false,
        signal: new AbortController().signal,
        update: () => {}
      }
    const start = performance.now()
    const result = await lib.build(a, p, id, ctx)
    const buildMs = performance.now() - start
    console.log(id, buildMs, result.record.timing)
    expect(result.record.timing?.count).toBe(frames)
    let project = newProject(id)
    project.mediaAssets.push(a)
    project = applyCommand(project, {
      type: 'place',
      input: {
        payload: { kind: 'bara-media', projectId: project.id, assetIds: [a.id] },
        video: 'V1',
        audio: 'A1',
        mode: 'bothAV',
        start: 0,
        seconds: frames / 30
      }
    }).project
    expect(contentLength(active(project))).toBe(frames)
    if (!existsSync(file)) await writeFile(file, encode(rebase(project, file)), { flag: 'wx' })
    const absent = join(dir, 'SimulatedOffline.mp4')
    await rename(path, absent)
    try {
      const reopen = new ProxyLibrary(dir)
      await reopen.init()
      const offline = { asset: a, offline: true }
      const link = (await reopen.links([offline]))[0]
      expect(link.status).toBe('ready')
      expect(await reopen.path(offline, link.key)).toBe(result.path)
      await expect(reopen.original(a)).rejects.toThrow()
      await reopen.cleanup([link.key])
      expect(existsSync(result.path)).toBe(true)
      project = decode(await readFile(file, 'utf8'))
      const first = active(project).tracks.find((x) => x.id === 'V1')!.clips[0]
      project = applyCommand(project, {
        type: 'edit',
        sequenceId: active(project).id,
        op: { kind: 'split', ids: [first.id], frame: frames / 2, linked: true }
      }).project
      const edited = join(dir, 'OfflineEdit.barastudio')
      if (!existsSync(edited)) await writeFile(edited, encode(rebase(project, edited)), { flag: 'wx' })
      expect(contentLength(active(decode(await readFile(edited, 'utf8'))))).toBe(frames)
      expect(await reopen.relink(a, absent)).toBe(true)
    } finally {
      await rename(absent, path)
    }
    await lib.original(a)
    expect(await fingerprint(path)).toBe(await fingerprint(src))
    const reuse = []
    if (!long)
      for (let i = 0; i < 12; i++) {
        const t = performance.now()
        const item = await lib.build({ ...a, id: 'clip-' + i }, p, 'short-' + i, ctx)
        expect(item.reused).toBe(true)
        expect(item.path).toBe(result.path)
        reuse.push(performance.now() - t)
      }
    const report = {
      id,
      frames,
      buildMs,
      reuse,
      reused: result.reused,
      originalHash: await fingerprint(src),
      offlineProtected: true,
      matched: true,
      bytes: result.record.bytes,
      timing: result.record.timing,
      proxy: relative('.', result.path)
    }
    await writeFile(
      'reports/' +
        (long ? 'offline-editing-report' : 'shorts-cache52') +
        (result.reused ? '-warm' : '') +
        '.json',
      JSON.stringify(report, null, 2)
    )
  }
  const id = 'BARA_LONGFORM_PROXY_TEST',
    dir = resolve(parent, id)
  const edited = decode(await readFile(join(dir, 'OfflineEdit.barastudio'), 'utf8'))
  const base = join(dir, id + '.barastudio')
  if (!existsSync(join(dir, 'Exports', 'Relinked.mp4'))) {
    const existing = decode(await readFile(join(dir, 'Imported.barastudio'), 'utf8'))
    if (existing.name !== id || existing.mediaAssets[0].id !== 'doc52') throw Error('Unexpected fixture')
    if (!existsSync(base)) await writeFile(base, encode(rebase(edited, base)), { flag: 'wx' })
  }
  await example(
    id,
    () => {},
    [['Relinked', { width: 1920, height: 1080, fps: '30', speed: 'veryfast' }, 36000]],
    false,
    undefined,
    parent,
    { hardware: false }
  )
}, 5400000)
