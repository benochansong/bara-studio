import { test, expect } from 'vitest'
import { join, resolve } from 'node:path'
import { existsSync, readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { ff } from './ttsRun'
import { decode } from '../src/main/services/files'
import { active } from '../src/shared/project'
import { names } from './fixtures/ranking45'
import { numberLabel, value, sourceLine } from '../src/shared/ranking/script'
import { audit, editingContext } from '../src/shared/ranking/quality'
import { validate } from '../src/renderer/src/history/content'
import { exportGraphic } from '../src/main/render/graphics'
import { calculate } from '../src/shared/ranking/calculate'
const root = resolve('test-output/Ranking45')
const json = (file: string) => JSON.parse(readFileSync(file, 'utf8'))
const save = (file: string, v: unknown) => writeFileSync(file, JSON.stringify(v, null, 2))
for (const name of names)
  test.runIf(process.env.BARA_CHECK === '1')(
    name,
    async () => {
      const id = 'Ranking_' + name,
        dir = join(root, id),
        report = join(dir, 'Reports'),
        movie = join(dir, 'Exports', id + '.mp4')
      const p = decode(readFileSync(join(dir, id + '.barastudio'), 'utf8')),
        a = active(p),
        r = a.ranking!
      const outputs = []
      for (const f of readdirSync(join(dir, 'Exports')).filter((n) => n.endsWith('.mp4'))) {
        const main = f === id + '.mp4',
          file = join(dir, 'Exports', f)
        const info = json(join(report, main ? 'Render_Report.json' : f.replace('.mp4', '.json')))
        const streams = JSON.parse(
          execFileSync(
            ff.replace('ffmpeg.exe', 'ffprobe.exe'),
            ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', file],
            { encoding: 'utf8', windowsHide: true }
          )
        ).streams
        const v = streams.find((s: { codec_type: string }) => s.codec_type === 'video'),
          audio = streams.find((s: { codec_type: string }) => s.codec_type === 'audio')
        const expected = main ? r.actual : info.range.end - info.range.start
        expect([
          +v.nb_read_frames,
          v.width,
          v.height,
          v.r_frame_rate,
          v.codec_name,
          audio.codec_name
        ]).toEqual([expected, r.width, r.height, '30/1', 'h264', 'aac'])
        expect(Math.abs(+audio.duration - expected / 30)).toBeLessThan(0.04)
        outputs.push({
          file: f,
          frames: expected,
          width: v.width,
          height: v.height,
          rate: v.r_frame_rate,
          codecs: [v.codec_name, audio.codec_name],
          duration: v.duration,
          audioDuration: audio.duration,
          offset: +audio.start_time - Number(v.start_time),
          elapsedMs: info.elapsedMs,
          peak: info.outputPeakDbTP,
          warnings: info.warnings
        })
      }
      expect(outputs).toHaveLength(name === 'Full_Production' ? 8 : 1)
      const shots = join(report, 'Reveals')
      mkdirSync(shots, { recursive: true })
      function frame(n: number, file: string) {
        const png = join(shots, file + '.png')
        if (!existsSync(png))
          execFileSync(ff, ['-v', 'error', '-ss', String(n / 30), '-i', movie, '-frames:v', '1', '-n', png], {
            windowsHide: true
          })
        return png
      }
      const clips = a.tracks.flatMap((t) => t.clips),
        exposures = []
      const { display } = calculate(r)
      for (const c of r.chapters) {
        const scene = c.scenes[0]
        if (!c.item) {
          if (['Intro', 'Podium', 'Summary', 'Sources', 'Race'].includes(scene.kind))
            frame(scene.start + Math.floor(scene.frames * 0.66), scene.kind)
          continue
        }
        const row: (typeof display)[number] = display[exposures.length]
        expect(row.id).toBe(c.item)
        const clip = clips.find((x) => x.type === 'text' && x.startFrame === scene.start)
        if (clip?.type !== 'text') throw Error('missing title')
        const d = clip.text.motionGraphic!,
          number = d.layers.find((l) => l.role === 'number')!
        expect(number.text).toBe(numberLabel(r, row))
        expect(d.layers.some((l) => l.text === row.title)).toBe(true)
        expect(d.layers.some((l) => l.text === sourceLine(r, row))).toBe(true)
        expect(a.captions!.tracks[0].cues.find((x) => x.startFrame === scene.start + scene.delay)?.text).toBe(
          scene.caption
        )
        const metric = c.scenes.find((s) => s.kind === 'Metric')
        if (metric) expect(metric.text).toBe(value(r, row))
        const entry = scene.start + number.start,
          base = String(row.displayOrder).padStart(2, '0')
        if (entry > 0) frame(entry - 1, base + '_before')
        frame(entry + 1, base + '_after')
        const sample = scene.start + Math.floor(scene.frames * 0.62),
          png = frame(sample, base + '_hold')
        const reference = join(shots, base + '_reference.png')
        if (!existsSync(reference)) await exportGraphic(d, reference, 'png', sample - scene.start)
        const ctx = createCanvas(r.width, r.height).getContext('2d')
        const get = async (path: string) => {
          ctx.clearRect(0, 0, r.width, r.height)
          ctx.drawImage(await loadImage(path), 0, 0)
          return ctx.getImageData(0, 0, r.width, Math.round(0.81 * r.height)).data
        }
        const actual = await get(png),
          expected = await get(reference)
        let bright = 0,
          hit = 0
        for (let j = 0; j < actual.length; j += 4)
          if (expected[j] + expected[j + 1] + expected[j + 2] > 450) {
            bright++
            if (actual[j] + actual[j + 1] + actual[j + 2] > 335) hit++
          }
        expect(bright).toBeGreaterThan(1000)
        expect(hit / bright).toBeGreaterThan(0.85)
        exposures.push({
          rank: row.rank,
          title: row.title,
          value: value(r, row),
          source: sourceLine(r, row),
          caption: scene.caption,
          frame: entry,
          match: hit / bright
        })
      }
      if (name === 'Full_Production') {
        const sample = decode(readFileSync(join(root, 'Ranking_Sample_Project.barastudio'), 'utf8'))
        validate(sample)
        expect(sample.id).toBe(p.id)
        for (const kind of ['Image', 'Card', 'Metric']) {
          const s = r.chapters.flatMap((c) => c.scenes).find((s) => s.kind === kind)!
          frame(s.start + Math.min(46, s.frames - 1), kind)
        }
      }
      const issues = audit(r, p)
      expect(issues.filter((x) => x.level === 'Error')).toEqual([])
      save(join(report, 'Production.json'), {
        outputs,
        exposures,
        scenes: editingContext(r, p).length,
        clips: clips.length,
        voice: clips.filter((x) => x.trackId === 'A1').length,
        quality: issues,
        measurements: json(join(dir, 'Measurements.json'))
      })
    },
    900000
  )
