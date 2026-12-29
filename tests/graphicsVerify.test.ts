import { test, expect } from 'vitest'
import { resolve, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { decode, encode } from '../src/main/services/files'
import { ff } from './fixtures/cameraPlate'
import { active, contentLength, sequenceSettings } from '../src/shared/project'
import { locate } from '../src/shared/graphics/tracking'
import { linkFor } from '../src/shared/titles/renderer'
const root = resolve('test-output/Graphics43_Final')
const slow = ['Growth', 'Career', 'Documentary']
const cases = [
  'Original',
  'LowerThird',
  'Callout',
  'KineticText',
  'InformationCard',
  'FullProduction',
  'Shorts',
  ...slow
]
for (const name of cases)
  test.runIf(process.env.BARA_GRAPHICS === '1')(
    'verify ' + name,
    () => {
      const id = 'Graphics_' + name,
        dir = join(slow.includes(name) ? resolve('test-output/Graphics43') : root, id)
      const p = decode(readFileSync(join(dir, id + '.barastudio'), 'utf8')),
        s = active(p)
      const format = sequenceSettings(p),
        file = join(dir, 'Exports', id + '.mp4')
      expect(active(decode(encode(p)))).toEqual(s)
      const info = JSON.parse(
        execFileSync(
          ff.replace('ffmpeg.exe', 'ffprobe.exe'),
          ['-v', 'error', '-show_streams', '-of', 'json', file],
          { encoding: 'utf8', windowsHide: true }
        )
      )
      const [v, a] = info.streams,
        frames = contentLength(s)
      expect([v.codec_name, +v.nb_frames, v.width, v.height, v.r_frame_rate]).toEqual([
        'h264',
        frames,
        format.width,
        format.height,
        '30/1'
      ])
      expect(+v.duration).toBeCloseTo(frames / 30, 3)
      if (a) {
        expect(a.codec_name).toBe('aac')
        expect(+a.sample_rate).toBe(48000)
        expect(Math.abs(+v.duration - Number(a.duration))).toBeLessThan(0.035)
      } else expect(['Growth', 'Career']).toContain(name)
      const metrics = JSON.parse(readFileSync(join(dir, 'metrics.json'), 'utf8'))
      const titles = s.tracks.flatMap((t) => t.clips).filter((c) => c.type === 'text' && c.text.motionGraphic)
      expect(titles.length).toBe(metrics.graphics)
      const max: number[] = []
      if (name === 'Callout') {
        const title = titles[0]
        if (title.type !== 'text') throw Error()
        const d = title.text.motionGraphic!,
          link = linkFor(title, p)
        const data = execFileSync(
          ff,
          [
            '-v',
            'error',
            '-i',
            file,
            '-vf',
            'scale=320:180',
            '-pix_fmt',
            'rgb24',
            '-f',
            'rawvideo',
            'pipe:1'
          ],
          { windowsHide: true, maxBuffer: 60000000 }
        )
        expect(data.length).toBe(300 * 320 * 180 * 3)
        for (let n = 6; n < 294; n++) {
          let x = 0,
            y = 0,
            count = 0
          for (let i = 0; i < 320 * 180; i++) {
            const j = 3 * (n * 320 * 180 + i),
              r = data[j],
              g = data[j + 1],
              b = data[j + 2]
            if (r > 186 && g > 74 && g < 179 && r - g > 48 && g - b > 30) {
              x += (i % 320) + 0.5
              y += Math.floor(i / 320) + 0.5
              count++
            }
          }
          expect(count).toBeGreaterThan(200)
          const pt = locate(d, 'subject', n, format, link)
          max.push(Math.hypot(pt.x - x / count / 320, pt.y - y / count / 180))
        }
        expect(Math.max(...max)).toBeLessThan(0.045)
      }
      const samples = slow.includes(name)
        ? [40, Math.round(frames / 2), frames - 5]
        : name === 'Shorts'
          ? [0, 60, 360, 660, 1799]
          : [0, 15, 65, 180, 299]
      for (const n of samples) {
        const pic = execFileSync(
          ff,
          [
            '-v',
            'error',
            '-ss',
            String(n / 30),
            '-i',
            file,
            '-frames:v',
            '1',
            '-vf',
            name === 'Shorts' ? 'scale=360:640' : 'scale=640:360',
            '-c:v',
            'png',
            '-f',
            'image2pipe',
            'pipe:1'
          ],
          { windowsHide: true, maxBuffer: 3000000 }
        )
        expect(pic.length).toBeGreaterThan(500)
        writeFileSync(join(dir, 'Reports', 'Frame_' + n + '.png'), pic)
      }
      writeFileSync(
        join(dir, 'Reports', 'Graphics_Checks.json'),
        JSON.stringify(
          {
            name,
            frames,
            width: v.width,
            height: v.height,
            codec: v.codec_name,
            duration: v.duration,
            audio: a?.codec_name ?? 'silent',
            audioDuration: a?.duration,
            samples,
            trackingFrames: max.length,
            maxCenterError: max.length ? Math.max(...max) : undefined,
            graphics: titles.length,
            layers: metrics.layers,
            warnings: metrics.warnings.filter((v: string[]) => v.length).length
          },
          null,
          2
        )
      )
    },
    150000
  )
