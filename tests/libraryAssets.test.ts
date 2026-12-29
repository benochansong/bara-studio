import { test, expect } from 'vitest'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve, join } from 'node:path'
import { createSound } from '../src/main/library/generate'
import { settings } from '../src/shared/library/generator'
import { generatedNames } from '../src/shared/library/labels'
import { readWave } from '../src/main/audio/wav'
import { inspectMedia } from '../src/main/media/analysis'
const bank = resolve('test-output/BARA_SOUND_BANK'),
  out = resolve('verification/library')
test('generate, decode and verify 90 stereo originals twice', async () => {
  const report = []
  const signal = new AbortController().signal,
    hz = 48000
  await mkdir(out, { recursive: true })
  for (const [i, name] of generatedNames.entries()) {
    const dir = join(bank, i < 60 ? 'SFX' : i < 80 ? 'Ambient' : 'Music')
    await mkdir(dir, { recursive: true })
    const file = join(dir, name + '.wav'),
      r = settings(i)
    const hash = (b: Uint8Array) => createHash('sha256').update(b).digest('hex')
    const x = await createSound(r, signal)
    if (!existsSync(file)) await writeFile(file, x, { flag: 'wx' })
    expect(hash(await readFile(file))).toBe(hash(x))
    expect(hash(await createSound(r, signal))).toBe(hash(x))
    const media = await inspectMedia(file)
    expect(media.metadata.sampleRate).toBe(hz)
    expect(media.metadata.channels).toBe(2)
    expect(media.metadata.duration).toBeCloseTo(r.duration, 4)
    let peak = 0,
      sum = 0,
      edge = 0,
      prev = 0,
      impulse = 0
    const len = Math.round(r.duration * hz)
    for (let at = 0; at < len; at += hz * 4) {
      const y = await readWave(file, at, Math.min(hz * 4, len - at), hz, signal)
      if (!y) throw Error(name)
      for (let j = 0; j < y.length; j++) {
        const n = at + (j >> 1)
        const a = Math.abs(y[j])
        peak = Math.max(peak, a)
        sum += a * a
        if (n === 0 || n === len - 1) edge = Math.max(edge, a)
        if (!(j % 2)) {
          if (n < 24 || n > len - 25) impulse = Math.max(impulse, Math.abs(y[j] - prev))
          prev = y[j]
        }
      }
    }
    const rms = Math.sqrt(sum / 2 / len)
    expect(peak, name).toBeLessThan(0.95)
    expect(rms, name).toBeGreaterThan(0.0001)
    expect(edge, name).toBe(0)
    report.push({ name, hash: hash(x), hz, channels: 2, length: len / hz, peak, rms, edge, impulse })
    if (i % 10 === 9) console.log(i + 1, 'completed')
  }
  expect(new Set(report.map((a) => a.hash)).size).toBe(90)
  await writeFile(join(out, 'bank.json'), JSON.stringify(report, null, 2))
}, 900000)
