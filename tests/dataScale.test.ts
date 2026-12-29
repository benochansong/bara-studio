import { test, expect } from 'vitest'
import { writeFileSync } from 'node:fs'
import { createCanvas } from '@napi-rs/canvas'
import { makeData, calculate } from '../src/shared/visualization/values'
import { chart, dataset } from '../src/shared/visualization/model'
import { inspect } from '../src/shared/visualization/validation'
import { delimited } from '../src/shared/visualization/import'
import { analyze } from '../src/shared/graphics/director'
import { drawGraphic } from '../src/shared/graphics/render'
import { makeGraphic } from '../src/shared/visualization/compiler'
import { newProject } from '../src/shared/project'
import { encode, decode } from '../src/main/services/files'
import { compileGraphics } from '../src/shared/graphics/compiler'
test.runIf(process.env.BARA_DATA === '1')(
  '100 to 100,000 rows • import, validation, moving average, render, save and restore',
  () => {
    const p = newProject(),
      a = analyze(p),
      c = chart('Line', 'Series'),
      results = []
    const canvas = createCanvas(1920, 1080),
      ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D
    for (const size of [100, 1000, 10000, 100000]) {
      const mem = () => Math.round(process.memoryUsage().rss / 1048576),
        sample = [mem()]
      const raw = Array.from({ length: size }, (_, i) =>
        [i, Math.round(Math.sin(i / 30) * 100000)].join(',')
      ).join('\n')
      const start = performance.now()
      const d = makeData(p.id, ['Record', 'Value'], delimited(raw))
      expect(dataset.safeParse(d).success).toBe(true)
      const parsed = performance.now()
      sample.push(mem())
      expect(inspect(d, c).length).toBe(1)
      const checked = performance.now()
      sample.push(mem())
      const avg = calculate(
        d.rows.map((r) => +r[1]),
        { op: 'Moving', field: 1, base: 0, period: 20 }
      )
      expect(avg.at(-1)).toBeDefined()
      const calculated = performance.now(),
        doc = makeGraphic(a, d, [c], 0, 300, true)
      for (const t of [25, 44, 249]) drawGraphic(ctx, doc, t, doc, t, new Map())
      canvas.toBuffer('image/png')
      const rendered = performance.now()
      sample.push(mem())
      const next = compileGraphics(p, [
        {
          document: doc,
          status: 'Approved',
          source: 'Manual',
          confidence: 1,
          warnings: [],
          reason: 'benchmark'
        }
      ])
      const file = encode(next)
      expect(decode(file).id).toBe(p.id)
      sample.push(mem())
      results.push({
        size,
        parseMs: parsed - start,
        validateMs: checked - parsed,
        movingMs: calculated - checked,
        threeFramesAndPngMs: rendered - calculated,
        projectMs: performance.now() - rendered,
        projectBytes: Buffer.byteLength(file),
        rssMiB: sample
      })
    }
    console.log(results)
    writeFileSync('test-output/Data44/Performance.json', JSON.stringify(results, null, 2))
  },
  300000
)
