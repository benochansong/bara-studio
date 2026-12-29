import { test, expect } from 'vitest'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { mkdirSync, readFileSync, writeFileSync, existsSync, copyFileSync, constants } from 'node:fs'
import { resolve, join, basename } from 'node:path'
import { decode, encode, rebase } from '../src/main/services/files'
import { active, contentLength } from '../src/shared/project'
import { analyzeSequence } from '../src/shared/cinematic/analyze'
import { detect } from '../src/shared/cinematic/vision'
import { batch } from '../src/shared/cinematic/planner'
import { applyPlans } from '../src/shared/cinematic/compiler'
import { profile } from '../src/shared/cinematic/catalog'
import { example } from './examplePipeline'
test.runIf(process.env.BARA_CAMERA_LONG === '1')(
  'C • 150 scenes',
  async () => {
    const id = 'Camera_Documentary',
      parent = 'test-output/Camera42',
      root = resolve(parent, id),
      file = join(root, id + '.barastudio')
    if (!existsSync(file)) {
      const p = decode(
        readFileSync('test-output/Phase4_Ready/Full_Production_20M/Full_Production_20M.barastudio', 'utf8')
      )
      const s = active(p)
      p.name = '미래를 바꾸는 산업 기술'
      mkdirSync(join(root, 'Media'), { recursive: true })
      for (const [i, m] of p.mediaAssets.entries()) {
        const target = join(root, 'Media', i + '-' + basename(m.absolutePath))
        if (!existsSync(target)) copyFileSync(m.absolutePath, target, constants.COPYFILE_EXCL)
        m.absolutePath = target
      }
      for (const t of s.tracks)
        for (const c of t.clips) if (c.type === 'image' && !t.locked && !c.camera?.locked) delete c.camera
      const start = performance.now(),
        before = process.memoryUsage().rss,
        a = analyzeSequence(p),
        proxy = createCanvas(160, 90),
        ctx = proxy.getContext('2d')
      let reads = 0,
        peak = before
      console.log(
        a.rows.length,
        a.rows.filter((r) => r.locked).length,
        a.rows.filter((r) => r.protected).length,
        a.rows.filter((r) => r.missing).length
      )
      expect(a.rows.length).toBe(150)
      const read = async (r: (typeof a.rows)[number]) => {
        reads++
        ctx.drawImage(await loadImage(r.m!.absolutePath), 0, 0, 160, 90)
        peak = Math.max(peak, process.memoryUsage().rss)
        return detect(ctx.getImageData(0, 0, 160, 90))
      }
      const cancel = new AbortController(),
        k = profile(2)
      const saved = await batch(a, k, read, cancel.signal, (r, _, state) => {
        if (r.index === 24 && state === 'Ready') cancel.abort()
      })
      expect(saved.size).toBe(25)
      const all = await batch(a, k, read, new AbortController().signal, () => {}, a.format, new Set(), saved)
      expect(reads).toBe(150)
      expect(all.size).toBe(150)
      const plans = Array.from(all.values()),
        ms = performance.now() - start
      const result = applyPlans(
        p,
        plans.map((q) => ({ ...q, status: 'Approved' }))
      )
      expect(contentLength(active(result))).toBe(36000)
      const data = encode(rebase(result, file))
      expect(
        active(decode(data))
          .tracks.flatMap((t) => t.clips)
          .filter((c) => c.camera?.direction)
      ).toHaveLength(150)
      const metrics = {
        ms,
        reads,
        before,
        peak,
        checkpoint: saved.size,
        routes: plans.map((q) => q.camera.direction!.route),
        warnings: plans.map((q) => q.warnings)
      }
      console.log(ms, before, peak)
      writeFileSync(join(root, 'metrics.json'), JSON.stringify(metrics))
      writeFileSync(file, data, { flag: 'wx' })
    }
    if (process.env.BARA_CAMERA_EXPORT === '1')
      await example(
        id,
        () => {},
        [[id, { width: 1920, height: 1080, fps: '30', speed: 'veryfast', crf: 20 }, 36000]],
        false,
        undefined,
        parent
      )
  },
  7200000
)
