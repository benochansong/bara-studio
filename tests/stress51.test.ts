import { test, expect } from 'vitest'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, join, relative } from 'node:path'
import { p as raw, cmd, src } from './unit/historyFixture'
import { analyze, seed } from '../src/shared/graphics/director'
import { element, documentSchema } from '../src/shared/graphics/model'
import { compose, brands } from '../src/shared/graphics/catalog'
import { drawGraphic } from '../src/shared/graphics/render'
import { compose as layout } from '../src/shared/thumbnail/compose'
import { source, empty } from '../src/shared/thumbnail/model'
import { render, release } from '../src/main/thumbnail/render'
import { freshGrade } from '../src/shared/color/model'
import { correction } from '../src/shared/color/correction'
import { finish } from '../src/shared/color/spatial'
import { mapPixels, conversion, processPixels } from '../src/shared/color/pipeline'

test('graphics layers, masked SDR, thumbnails and distinct UHD surfaces', async () => {
  const p = structuredClone(raw)
  Object.assign(p.mediaAssets[1].metadata, { width: 1920, height: 1080 })
  const a = analyze(cmd(p, { type: 'place', input: { ...src(1, 0), seconds: 5 } })),
    b = brands[0]
  const surface = createCanvas(1920, 1080),
    ctx = surface.getContext('2d') as unknown as CanvasRenderingContext2D
  const folder = resolve('test-output/Phase51')
  mkdirSync(folder, { recursive: true })
  const dest = mkdtempSync(join(folder, 'Graphics-'))
  const rows: Record<string, unknown>[] = []
  for (const n of [100, 300]) {
    const docs = Array.from({ length: n === 300 ? 2 : 1 }, (_, j) => {
      const d = compose(seed(a, a.rows[0]), 'g1', b, '기술', '표본')
      d.layers = Array.from({ length: n === 300 ? 150 : n }, (_, i) => {
        const index = j * 150 + i
        return element(b, 'text', {
          text: '장면 ' + (index + 1),
          x: ((index % 15) + 0.5) / 15,
          y: (Math.floor(index / 15) + 0.5) / 20,
          w: 0.064,
          h: 0.047,
          fontSize: 21
        })
      })
      return documentSchema.parse(d)
    })
    const before = process.memoryUsage().rss,
      t = performance.now()
    for (let frame = 1; frame <= 30; frame++) {
      ctx.clearRect(0, 0, 1920, 1080)
      for (const d of docs) drawGraphic(ctx, d, frame, d, frame, new Map())
    }
    const ms = performance.now() - t
    const png = surface.toBuffer('image/png')
    expect(png.length).toBeGreaterThan(12000)
    writeFileSync(join(dest, 'layers-' + n + '.png'), png)
    rows.push({
      n,
      documents: docs.length,
      ms,
      frames: 30,
      fps: 30000 / ms,
      rss: process.memoryUsage().rss,
      before
    })
  }
  const large = createCanvas(3840, 2160),
    c = large.getContext('2d')
  const t = performance.now()
  for (let j = 0; j < 20; j++) {
    c.fillStyle = '#101822'
    c.fillRect(0, 0, 3840, 2160)
    c.fillStyle = '#41ced0'
    c.fillRect(220, 1200, 120 + j * 150, 40)
    c.font = '140px "Malgun Gothic"'
    c.fillStyle = '#f5f5fc'
    c.fillText('산업 기술  /  ' + String(j + 1).padStart(2, '0'), 220, 970)
    const png = large.toBuffer('image/png')
    expect((await loadImage(png)).width).toBe(3840)
    writeFileSync(join(dest, 'surface-' + j + '.png'), png)
  }
  rows.push({ surfaces: 20, ms: performance.now() - t })
  const g = freshGrade('test')
  g.mask = {
    kind: 'rectangle',
    x: 0.5,
    y: 0.5,
    w: 0.56,
    h: 0.65,
    feather: 0,
    opacity: 1,
    reviewed: true,
    invert: false
  }
  g.basic.exposure = 0.4
  const pixels = c.getImageData(0, 0, 3840, 2160).data
  const base = () => finish(pixels, mapPixels(pixels, correction(g, []), conversion(g, {})), 3840, 2160, g, 0)
  const revised = () => processPixels(pixels, 3840, 2160, [g], [], 0)
  for (let i = 0; i < 4; i++) {
    const start = performance.now(),
      ref = base(),
      mid = performance.now(),
      result = revised(),
      end = performance.now()
    expect(Buffer.from(result).equals(Buffer.from(ref))).toBe(true)
    rows.push({ test: 'mask4k', warmup: i === 0, original: mid - start, updated: end - mid })
  }
  const begin = performance.now()
  for (let i = 0; i < 30; i++) {
    const d = layout(
      {
        ...empty(source.parse({ title: '산업 기술 ' + (i + 1), series: '연구실', rights: true })),
        width: 1280,
        height: 720
      },
      [],
      i % 3
    )
    const result = await render(d, new Map())
    const bytes = result.canvas.toBuffer('image/png')
    expect((await loadImage(bytes)).width).toBe(1280)
    writeFileSync(join(dest, 'design-' + i + '.png'), bytes)
  }
  release()
  rows.push({ designs: 30, ms: performance.now() - begin, rss: process.memoryUsage().rss })
  writeFileSync(
    'reports/graphics-stress.json',
    JSON.stringify({ folder: relative('.', dest), rows }, null, 2)
  )
}, 300000)
