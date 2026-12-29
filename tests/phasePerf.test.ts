import { test, expect } from 'vitest'
import { processPixels, mapPixels, conversion } from '../src/shared/color/pipeline'
import { writeFileSync, mkdirSync } from 'node:fs'
test('rec709 runtime', () => {
  const results = []
  for (const [w, h] of [
    [1920, 1080],
    [3840, 2160]
  ]) {
    const input = new Uint8ClampedArray(w * h * 4)
    let seed = 1399
    for (let i = 0; i < input.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      input[i] = seed >>> 24
    }
    const ref = mapPixels(input, (r, g, b) => [r, g, b], conversion(undefined, { input709: true }))
    for (let i = -2; i < 10; i++) {
      const t = performance.now(),
        cpu = process.cpuUsage()
      const out = processPixels(input, w, h, [], [], i, { input709: true })
      const elapsed = performance.now() - t,
        used = process.cpuUsage(cpu)
      expect(Buffer.compare(Buffer.from(out.buffer), Buffer.from(ref.buffer))).toBe(0)
      if (i >= 0)
        results.push({ w, h, elapsed, rss: process.memoryUsage().rss, cpu: used.user + used.system })
    }
  }
  mkdirSync('verification/phase2', { recursive: true })
  writeFileSync(
    'verification/phase2/perf-' + (process.env.BARA_PERF ?? 'current') + '.json',
    JSON.stringify(results)
  )
  console.log(results.map((x) => Number(x.elapsed.toFixed(2))))
}, 60000)
