import { test, expect } from 'vitest'
import { resolve } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { engineRoot, detect, testHardware } from '../../src/main/engine/binary'
const dir = engineRoot(process.cwd(), false)
test('packaged tools stay outside ASAR', () =>
  expect(engineRoot('/app/resources', true)).toBe(engineRoot('/app', false)))
test('missing or invalid tools do not stop editing', async () => {
  const c = await detect(resolve('tests/fixtures'), { ffmpeg: { path: resolve('package.json'), hash: '' } })
  expect(['invalid', 'ready', 'partial']).toContain(c.status)
})
test.skipIf(!existsSync(dir))(
  'real x64 FFmpeg capability and runtime check',
  async () => {
    const c = await detect(dir)
    console.log(
      c.status,
      c.ffmpeg?.version,
      c.ffprobe?.version,
      c.encoders.length,
      c.filters.length,
      c.formats.length,
      c.decoders.length
    )
    expect(c.status).toBe('ready')
    expect(c.encoders).toContain('libx264')
    expect(c.formats).toContain('mp4')
    expect(c.filters).toContain('overlay')
    const tmp = resolve('.tools/hardware')
    await mkdir(tmp, { recursive: true })
    await testHardware(c, tmp, tmp, new AbortController().signal, () => {})
    console.log(c.runtime)
    await mkdir('verification/engine', { recursive: true })
    await writeFile('verification/engine/capabilities.json', JSON.stringify(c, null, 2))
    expect(c.runtime.libx264).toBe('supported')
  },
  180000
)
