import { test, expect } from 'vitest'
import { writeFileSync } from 'node:fs'
import { WindowsCounters } from '../src/main/performance/windows'
test.runIf(process.platform === 'win32' && process.env.BARA_METRICS === '1')(
  'live aggregate GPU counters',
  async () => {
    const meter = new WindowsCounters()
    meter.read(true)
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 500))
      const sample = meter.read(false)
      if (sample) {
        console.log(sample)
        expect(sample.gpu).not.toBeNull()
        writeFileSync('reports/system-gpu.json', JSON.stringify(sample, null, 2))
        return
      }
    }
    throw Error('Windows GPU counters unavailable')
  },
  30000
)
