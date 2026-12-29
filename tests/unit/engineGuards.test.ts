import { expect, it } from 'vitest'
import { resolve, join } from 'node:path'
import { existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { inspectTool, engineRoot } from '../../src/main/engine/binary'
import { probe, deep, parseProbe } from '../../src/main/engine/probe'
import { probeKey } from '../../src/main/engine/process'
import { verify } from '../../src/main/engine/validate'
import { run } from '../../src/main/engine/runner'
import { options, idle } from '../../src/shared/engine'
import { destination } from '../../src/main/engine/output'
const bin = engineRoot(process.cwd(), false)
const tmp = resolve('.tools/guards09', randomUUID())
const real = it.skipIf(!existsSync(join(bin, 'ffprobe.exe')))
const fp = join(bin, 'ffprobe.exe'),
  ff = join(bin, 'ffmpeg.exe')
real.each(['', 'corrupt file'])('reject bad media %s', async (data) => {
  await mkdir(tmp, { recursive: true })
  const file = join(tmp, 'bad' + data.length + '.mp4')
  await writeFile(file, data)
  await expect(probe(fp, file)).rejects.toThrow()
})
real('detect real VFR from presentation timestamps', async () => {
  await mkdir(tmp, { recursive: true })
  const file = join(tmp, 'variable.mp4')
  await run(ff, [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=s=160x90:r=30:d=2',
    '-vf',
    "select='if(lt(t,1),1,not(mod(n,2)))'",
    '-fps_mode',
    'vfr',
    '-c:v',
    'libx264',
    file
  ])
  const p = await probe(fp, file)
  await deep(fp, file, p, -1, new AbortController().signal, () => {})
  expect(p.mode).toBe('variable')
  expect(p.samples).toBe(45)
}, 30_000)
it('source revision invalidates cached probe', () =>
  expect(probeKey('a', '1', idle)).not.toBe(probeKey('a', '2', idle)))
it('no arbitrary binary', async () =>
  await expect(inspectTool(resolve('package.json'), 'ffmpeg')).rejects.toThrow())
it('protect same output with uppercase path', async () => {
  await mkdir(tmp, { recursive: true })
  const name = join(tmp, 'Example.mp4')
  await writeFile(name, 'before')
  await expect(
    destination(tmp, options.parse({ name: 'Example' }), [name.toUpperCase()], async () => true)
  ).rejects.toThrow('original')
  expect(await readFile(name, 'utf8')).toBe('before')
})
const p = parseProbe(
  JSON.stringify({
    format: { duration: 3, size: 512, format_name: 'mp4' },
    streams: [
      {
        codec_type: 'video',
        index: 0,
        width: 1920,
        height: 1080,
        r_frame_rate: '30/1',
        codec_name: 'h264',
        nb_frames: '90'
      }
    ]
  })
)
it.each([{ format: 'avi' }, { width: 1280 }, { height: 1440 }, { fps: '60' }, { video: 'libx265' }])(
  'reject mismatched output %j',
  (value) => {
    expect(() => verify(options.parse(value), p, { video: true, audio: false, duration: 3 })).toThrow(
      'validation'
    )
  }
)
it('reject missing audio', () =>
  expect(() => verify(options.parse({}), p, { video: true, audio: true, duration: 3 })).toThrow())
it('reject truncated duration', () =>
  expect(() => verify(options.parse({}), p, { video: true, audio: false, duration: 9 })).toThrow())
