import { test, expect } from 'vitest'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { inspectMedia } from '../src/main/media/analysis'
import { engineRoot, detect } from '../src/main/engine/binary'
import { ProxyLibrary } from '../src/main/proxy/library'
import { profiles } from '../src/shared/proxy/model'
import { WaveformCache, fingerprint } from '../src/main/audio/waveform'
import { BufferPool } from '../src/main/audio/mix'
test('irregular timestamps, portrait, single frame, fallback and real waveform reuse', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'BARA-VFR52-'))
  const caps = await detect(engineRoot(process.cwd(), false))
  const ff = caps.ffmpeg!.path
  const lib = new ProxyLibrary(dir)
  await lib.init()
  const signal = new AbortController().signal
  const checks = []
  for (const single of [false, true]) {
    const f = join(dir, single ? 'Single.mp4' : 'Variable.mp4')
    execFileSync(
      ff,
      [
        '-loglevel',
        'error',
        '-f',
        'lavfi',
        '-i',
        'testsrc2=size=360x640:duration=2:rate=30',
        ...(single ? ['-frames:v', '1'] : ['-vf', 'select=not(eq(mod(n\\,5)\\,2))', '-fps_mode', 'vfr']),
        '-c:v',
        'libx264',
        f
      ],
      { windowsHide: true }
    )
    const a = await inspectMedia(f)
    const item = await lib.build(a, profiles.parse({ size: 'half', hardware: true }), 'VFR', {
      caps,
      device: 'qsv',
      fallback: true,
      signal,
      update: () => {}
    })
    const r = item.record
    checks.push({ timing: r.timing, encoder: r.encoder })
    expect(r.timing?.variable).toBe(!single)
    expect(r.timing?.count).toBe(single ? 1 : 48)
    expect([r.width, r.height]).toEqual([180, 320])
  }
  const path = resolve('test-output/Phase51/BARA_PERFORMANCE_4K/Exports/B_optimized.mp4')
  const input = { ff, path, key: await fingerprint(path), stream: 1, hz: 48000, mono: false }
  const pool = new WaveformCache(dir, new BufferPool())
  const cold = await pool.info(input, signal, 'generate')
  const warm = await new WaveformCache(dir, new BufferPool()).info(input, signal, 'generate')
  expect(cold.hit).toBe(false)
  expect(warm.hit).toBe(true)
  await writeFile('reports/vfr-waveform52.json', JSON.stringify({ checks, cold, warm }, null, 2))
}, 180000)
