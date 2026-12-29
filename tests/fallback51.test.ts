import { test, vi, expect } from 'vitest'
import * as runner from '../src/main/engine/runner'
import { mkdtempSync, readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { detect, engineRoot } from '../src/main/engine/binary'
import { decode } from '../src/main/services/files'
import { cacheKey } from '../src/main/media/analysis'
import { options, prefs } from '../src/shared/engine'
import { snapshotForRender } from '../src/shared/render'
import { prepare, render, report } from '../src/main/render/engine'
import { Queue } from '../src/main/engine/queue'

test('controlled encode failure uses fresh CPU output only with permission', async () => {
  const file = resolve('test-output/Phase51/BARA_PERFORMANCE_1080P/BARA_PERFORMANCE_1080P.barastudio')
  const source = readFileSync(file, 'utf8'),
    project = decode(source)
  const root = mkdtempSync(resolve('test-output/Phase51/Fallback-')),
    journal = join(root, 'jobs')
  mkdirSync(journal)
  const caps = await detect(engineRoot(process.cwd(), false))
  caps.runtime.h264_amf = 'supported'
  const real = runner.run
  const call = vi.spyOn(runner, 'run').mockImplementation(async (exe, args, o) => {
    if (args.includes('h264_amf')) {
      writeFileSync(args.at(-1)!, 'partial', { flag: 'wx' })
      throw new runner.Fault('processing', 'Controlled initialization failure')
    }
    return real(exe, args, o)
  })
  try {
    const output = options.parse({
      device: 'amf',
      width: 1920,
      height: 1080,
      fps: '30',
      name: 'Recovery',
      collision: 'stop'
    })
    const ctx = {
      folder: root,
      root,
      journal,
      check: true,
      caps,
      prefs: prefs.parse({ cpuFallback: false }),
      protect: project.mediaAssets.map((m) => m.absolutePath),
      beforeCommit: async () => {},
      confirm: async () => false
    }
    const signal = new AbortController().signal
    const { check, task } = await prepare(
      snapshotForRender({ project, output, range: { start: 0, end: 60 }, thorough: true }),
      async (id) => {
        const a = project.mediaAssets.find((m) => m.id === id)!
        return { path: a.absolutePath, revision: cacheKey(a) }
      },
      ctx,
      signal
    )
    expect(check.errors).toEqual([])
    const queue = new Queue(
      ctx.prefs,
      async () => {},
      () => {}
    )
    for (const allow of [false, true]) {
      ctx.prefs.cpuFallback = allow
      const j = queue.enqueue(
        {
          op: 'add',
          project: project.id,
          asset: project.id,
          kind: 'conversion',
          session: 'test',
          settings: output,
          start: false,
          ko: false
        },
        'Recovery',
        '1',
        true
      )
      j.started = Date.now()
      const run = render(task, ctx, j, signal, (v) => Object.assign(j, v))
      if (!allow) {
        await expect(run).rejects.toThrow('processing')
        expect(existsSync(join(root, 'Recovery.mp4'))).toBe(false)
      } else {
        await run
        expect(j.encoder).toBe('libx264')
        expect(j.frame).toBe(60)
        expect(j.warnings).toContain('fallback')
        expect(j.performance?.selected).toBe('h264_amf')
        expect(existsSync(j.output!)).toBe(true)
        writeFileSync(join(root, 'report.json'), JSON.stringify(report(task, j, ctx), null, 2))
      }
    }
    expect(readFileSync(file, 'utf8')).toBe(source)
  } finally {
    call.mockRestore()
  }
}, 300000)
