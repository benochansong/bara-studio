import { test, expect } from 'vitest'
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { active } from '../src/shared/project'
import { decode } from '../src/main/services/files'
import { titleCheck } from '../src/main/services/titles'
import { TitleRenderer } from '../src/shared/titles/renderer'
import { template } from '../src/shared/titles/templates'
import { titleClip } from '../src/shared/titles/plan'
test('font and picture preflight', () => {
  const s = { width: 1920, height: 1080 }
  const a = template(1, '한국어'),
    c = titleClip(a, 'V4', 0, 150)
  expect(titleCheck(c, s)).toBeUndefined()
  const orig = a.font
  a.font = 'Bara unsupported family 197842'
  expect(titleCheck(c, s)).toBe('missingFont')
  a.font = orig
  a.design.runs = [{ start: 0, end: 1, style: { fill: { ...a.design.fill, mode: 'image' } } }]
  expect(titleCheck(c, s)).toBe('titleImage')
  console.log('Detected font families', GlobalFonts.families.length)
})
for (const suffix of ['', '_VERTICAL'])
  test(
    'Measure decoded pixels against every native design ' + suffix,
    async () => {
      const name = 'BARA_TITLE_SHOWCASE' + suffix
      const dir = 'test-output/' + name + '/'
      const p = decode(readFileSync(dir + name + '.barastudio', 'utf8'))
      const { width, height, background } = p.settings
      const renderer = new TitleRenderer((w, h) => createCanvas(w, h) as unknown as HTMLCanvasElement)
      const canvas = createCanvas(width, height)
      const ctx = canvas.getContext('2d')
      const clips = active(p)
        .tracks.slice()
        .reverse()
        .flatMap((t) => t.clips)
      const ff = spawn(
        'resources/ffmpeg/win32-x64/ffmpeg.exe',
        [
          '-v',
          'error',
          '-i',
          dir + 'Exports/' + name + '.mp4',
          '-vf',
          "select='eq(mod(n,30),18)'",
          '-fps_mode',
          'passthrough',
          '-pix_fmt',
          'rgb24',
          '-f',
          'rawvideo',
          '-'
        ],
        { windowsHide: true }
      )
      const end = new Promise<number | null>((resolve) => ff.on('close', resolve))
      const buffer = Buffer.alloc(width * height * 3),
        samples = []
      let offset = 0
      try {
        for await (const chunk of ff.stdout) {
          let pos = 0
          while (pos < chunk.length) {
            const take = Math.min(buffer.length - offset, chunk.length - pos)
            chunk.copy(buffer, offset, pos, pos + take)
            offset += take
            pos += take
            if (offset < buffer.length) continue
            offset = 0
            const frame: number = samples.length * 30 + 18
            ctx.fillStyle = background
            ctx.fillRect(0, 0, width, height)
            for (const c of clips) {
              if (c.type === 'text' && frame >= c.startFrame && frame < c.startFrame + c.durationFrames)
                renderer.draw(ctx as unknown as CanvasRenderingContext2D, c, p.settings, frame, 30, new Map())
            }
            const expected = canvas.data()
            let error = 0,
              graphic = 0,
              count = 0
            for (let i = 0, j = 0; i < expected.length; i += 4, j += 3) {
              const diff =
                Math.abs(expected[i] - buffer[j]) +
                Math.abs(expected[i + 1] - buffer[j + 1]) +
                Math.abs(expected[i + 2] - buffer[j + 2])
              error += diff
              if (
                Math.abs(expected[i] - 21) + Math.abs(expected[i + 1] - 52) + Math.abs(expected[i + 2] - 83) >
                30
              ) {
                graphic += diff
                count++
              }
            }
            samples.push({
              frame,
              mae: error / buffer.length,
              graphicMae: graphic / (3 * Math.max(1, count)),
              pixels: count
            })
          }
        }
        expect(await end).toBe(0)
      } finally {
        renderer.dispose()
        if (ff.exitCode === null) ff.kill()
      }
      writeFileSync('verification/titles/native' + suffix + '.json', JSON.stringify(samples, null, 2))
      expect(samples.length).toBe(80)
      console.log(name, Math.max(...samples.map((s) => s.mae)), Math.max(...samples.map((s) => s.graphicMae)))
      expect(samples.filter((s) => s.mae > 8 || s.pixels < 300)).toEqual([])
    },
    180000
  )
