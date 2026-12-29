import { test, expect } from 'vitest'
import { existsSync, writeFileSync, readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { ff } from './fixtures/cameraPlate'
import { sizes, type Name, salaries } from './fixtures/data44'
import { active, contentLength } from '../src/shared/project'
import { decode, encode, rebase } from '../src/main/services/files'
import { csv } from '../src/shared/visualization/files'
import { xlsx } from '../src/main/services/sheet'
import { workbook } from '../src/shared/visualization/workbook'
import { makeData } from '../src/shared/visualization/values'
const root = resolve(process.env.BARA_TOP10 === '1' ? 'test-output/Data44_Top10' : 'test-output/Data44')
for (const name of Object.keys(sizes) as Name[])
  test.runIf(process.env.BARA_DATA === '1')(
    name,
    async () => {
      const id = 'Data_' + name,
        dir = join(root, id),
        movie = join(dir, 'Exports', id + '.mp4'),
        file = join(dir, id + '.barastudio'),
        frames = sizes[name]
      const p = decode(readFileSync(file, 'utf8'))
      expect(contentLength(active(p))).toBe(frames)
      const streams = JSON.parse(
        execFileSync(
          ff.replace('ffmpeg.exe', 'ffprobe.exe'),
          ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', movie],
          { windowsHide: true, encoding: 'utf8' }
        )
      ).streams
      const v = streams.find((s: { codec_type: string }) => s.codec_type === 'video'),
        a = streams.find((s: { codec_type: string }) => s.codec_type === 'audio')
      expect([v.width, v.height, +v.nb_read_frames, v.r_frame_rate, v.codec_name]).toEqual([
        ...(name === 'Shorts' ? [1080, 1920] : [1920, 1080]),
        frames,
        '30/1',
        'h264'
      ])
      expect(a.codec_name).toBe('aac')
      expect(Math.abs(+a.duration - frames / 30)).toBeLessThan(0.04)
      const checks = []
      for (const n of [0, Math.floor(frames * 0.42), frames - 1]) {
        const png = join(dir, 'Reports', 'Frame_' + n + '.png')
        if (!existsSync(png))
          execFileSync(ff, ['-v', 'error', '-ss', String(n / 30), '-i', movie, '-frames:v', '1', '-n', png], {
            windowsHide: true
          })
        const img = await loadImage(png),
          ctx = createCanvas(v.width, v.height).getContext('2d')
        ctx.drawImage(img, 0, 0)
        const pixels = ctx.getImageData(0, 0, v.width, v.height).data
        let light = 0
        for (let i = 0; i < pixels.length; i += 4)
          if (pixels[i] > 170 && pixels[i + 1] > 170 && pixels[i + 2] > 170) light++
        expect(light).toBeGreaterThan(1000)
        checks.push({ n, light })
      }
      writeFileSync(join(dir, 'Reports', 'Data_Checks.json'), JSON.stringify({ streams, checks }, null, 2))
      if (name === 'BarChart') {
        const sample = join(root, 'Sample_Data_Project.barastudio')
        if (!existsSync(sample)) writeFileSync(sample, encode(rebase(p, sample)), { flag: 'wx' })
        expect(decode(readFileSync(sample, 'utf8')).id).toBe(p.id)
        const d = makeData(p.id, ['직업 · 가상 시험 자료', '세전 연봉 (원)'], salaries, '가상 자료')
        const rows = [d.columns.map((c) => c.name), ...d.rows]
        const book = xlsx(JSON.stringify(rows), 'Data')
        expect(workbook(book)[0].rows).toEqual(rows)
        for (const [k, v] of [
          ['csv', csv(d)],
          ['xlsx', book]
        ] as const) {
          const path = join(root, 'Sample_Dataset.' + k)
          if (!existsSync(path)) writeFileSync(path, v, { flag: 'wx' })
        }
        const alpha = await loadImage(join(root, 'Data_Transparent.png')),
          ctx = createCanvas(alpha.width, alpha.height).getContext('2d')
        ctx.drawImage(alpha, 0, 0)
        const pixels = ctx.getImageData(0, 0, alpha.width, alpha.height).data
        expect(pixels[3]).toBe(0)
        expect(pixels.some((v, i) => i % 4 === 3 && v > 200)).toBe(true)
      }
    },
    500000
  )
