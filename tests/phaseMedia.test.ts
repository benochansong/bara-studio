import { test, expect } from 'vitest'
import { mkdir, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { inspectMedia } from '../src/main/media/analysis'
import { probe } from '../src/main/engine/probe'
const dir = resolve('verification/phase2/media')
const run = (args: string[]) =>
  spawnSync(resolve('resources/ffmpeg/win32-x64/ffmpeg.exe'), ['-v', 'error', '-xerror', '-n', ...args], {
    windowsHide: true,
    timeout: 30000,
    encoding: 'utf8'
  })
test('local codecs and hardware encoding', async () => {
  await mkdir(dir, { recursive: true })
  const result: Record<string, unknown> = {}
  const vid = 'testsrc2=size=640x360:rate=30:d=1'
  const filters = [
    'mp4',
    'mov',
    'mkv',
    'webm',
    'avi',
    'png',
    'jpg',
    'jpeg',
    'webp',
    'bmp',
    'tiff',
    'wav',
    'mp3',
    'aac',
    'flac',
    'ogg'
  ]
  for (const [i, e] of filters.entries()) {
    const file = join(dir, '미디어 #1.' + e)
    if (!existsSync(file)) {
      const out = run([
        '-f',
        'lavfi',
        '-i',
        i > 10 ? 'sine=frequency=442:duration=1' : vid,
        ...(i >= 5 && i <= 10 ? ['-frames:v', '1'] : []),
        file
      ])
      expect(out.status, out.stderr).toBe(0)
    }
    const decoded = run(['-i', file, '-f', 'null', '-'])
    expect(decoded.status, decoded.stderr).toBe(0)
    const app = await inspectMedia(file).catch(() => undefined)
    const info = await probe(resolve('resources/ffmpeg/win32-x64/ffprobe.exe'), file).catch(() => undefined)
    result[e] = { decode: true, import: !!app, appProbe: !!info, codec: info?.streams[0]?.codec }
  }
  for (const codec of ['h264_nvenc', 'h264_amf', 'h264_qsv', 'libx264']) {
    const out = run(['-f', 'lavfi', '-i', vid, '-c:v', codec, '-frames:v', '15', '-f', 'null', '-'])
    result[codec] = { success: out.status === 0, message: out.stderr?.slice(0, 170) }
    if (codec === 'libx264') expect(out.status).toBe(0)
  }
  await writeFile(join(dir, 'result.json'), JSON.stringify(result, null, 2))
  console.log(result)
}, 300000)
