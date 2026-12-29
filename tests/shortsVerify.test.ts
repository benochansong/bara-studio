import { test, expect } from 'vitest'
import { join, resolve } from 'node:path'
import { writeFileSync, readFileSync, existsSync, statSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { active, contentLength, type Project } from '../src/shared/project'
import { materials } from '../src/shared/oneclick/report'
import { snapshot, outputKey } from '../src/shared/production/pipeline'
import { decode, encode, rebase } from '../src/main/services/files'
import { files, summary, quality } from '../src/shared/shorts/report'
const parent = resolve('test-output/Shorts48'),
  bin = resolve('resources/ffmpeg/win32-x64')
const save = (path: string, data: string) => {
  mkdirSync(resolve(path, '..'), { recursive: true })
  if (!existsSync(path)) writeFileSync(path, data, { flag: 'wx' })
  else expect(readFileSync(path, 'utf8') === data, path).toBe(true)
}
const ids = [
  'Motivational',
  'DynamicCaption',
  'DataVisualization',
  'AutoHighlight',
  'VerticalReframe',
  'Educational',
  'SubjectTracking',
  'Offline_001',
  'Offline_002',
  'Offline_003',
  ...Array.from({ length: 9 }, (_, i) => 'Ranking_' + String(10 - i).padStart(2, '0')),
  'Ranking',
  'TOP3',
  'TOP10'
]
test.skipIf(!process.env.BARA_VERIFY_SHORTS)(
  'validate and package real Shorts exports',
  () => {
    const batch: { p: Project; files: string[] }[] = []
    for (const label of ids) {
      const id = 'Shorts_' + label,
        root = join(
          parent,
          /Motivational|DynamicCaption|Educational|VerticalReframe|AutoHighlight/.test(label)
            ? 'Reviewed'
            : /Offline|Educational|SubjectTracking|AutoHighlight|VerticalReframe/.test(label)
              ? 'Final'
              : '',
          id
        )
      const p = decode(readFileSync(join(root, id + '.barastudio'), 'utf8')),
        s = active(p),
        frames = contentLength(s)
      const movie = join(root, 'Exports', id + '.mp4'),
        plan = p.ai!.production!,
        log = JSON.parse(readFileSync(join(root, 'Reports/Render_Report.json'), 'utf8'))
      expect(log.productionRevision, id).toBe(outputKey(p))
      expect(quality(p).errors, id).toEqual([])
      if (/DynamicCaption|Motivational|Ranking|TOP|AutoHighlight|VerticalReframe/.test(id)) {
        const starts = s.tracks.find((t) => t.id === 'A1')!.clips.map((x) => x.startFrame)
        expect(starts, id).toEqual(s.captions!.tracks[0].cues.map((x) => x.startFrame))
      }
      const video = join(root, 'Decode48.json')
      const probe = existsSync(video)
        ? JSON.parse(readFileSync(video, 'utf8'))
        : JSON.parse(
            execFileSync(
              join(bin, 'ffprobe.exe'),
              ['-v', 'error', '-threads', '2', '-count_frames', '-show_streams', '-of', 'json', movie],
              { windowsHide: true, encoding: 'utf8' }
            )
          )
      const [v, a] = probe.streams
      expect(
        [
          v.width,
          v.height,
          v.r_frame_rate,
          v.codec_name,
          Number(v.nb_read_frames),
          v.display_aspect_ratio,
          Number(v.tags?.rotate ?? v.side_data_list?.[0]?.rotation ?? 0),
          a.codec_name
        ],
        id
      ).toEqual([1080, 1920, '30/1', 'h264', frames, '9:16', 0, 'aac'])
      expect(Math.abs(Number(a.start_time) - Number(v.start_time))).toBeLessThan(0.05)
      expect(Math.abs(Number(a.duration) - frames / 30)).toBeLessThan(0.05)
      expect(Math.abs(Number(v.duration) - frames / 30)).toBeLessThan(0.001)
      const samples = [
        ...new Set([
          0,
          Math.round(frames * 0.5),
          frames - 1,
          s.shorts!.mapping.at(1)?.start ?? Math.floor(frames * 0.2),
          s.shorts!.mapping.at(-1)!.start || Math.round(frames * 0.75),
          Math.floor(frames * 0.45)
        ])
      ].sort((a, b) => a - b)
      const contact = join(root, 'Check48.png')
      if (!existsSync(contact))
        execFileSync(
          join(bin, 'ffmpeg.exe'),
          [
            '-v',
            'error',
            '-xerror',
            '-threads',
            '2',
            '-i',
            movie,
            '-filter_threads',
            '1',
            '-vf',
            "select='" + samples.map((n) => 'eq(n,' + n + ')').join('+') + "',scale=180:320,tile=6x1",
            '-frames:v',
            '1',
            '-n',
            contact
          ],
          { windowsHide: true }
        )
      save(video, JSON.stringify({ ...probe, samples }, null, 2))
      plan.exported = {
        at: statSync(movie).mtime.getTime(),
        file: id + '.mp4',
        frames,
        revision: outputKey(p)
      }
      const final = snapshot(p, [], 'verify-render', 0)
      expect(final.ai.production.state).toBe('Completed')
      const target = join(root, '01_Project', id + '.barastudio')
      if (!existsSync(target)) save(target, encode(rebase(final, target)))
      const check = decode(readFileSync(target, 'utf8'))
      expect(outputKey(check)).toBe(outputKey(p))
      expect(quality(check).errors).toEqual([])
      for (const [path, body] of Object.entries({
        ...materials(check, id + '.mp4', {
          bytes: statSync(movie).size,
          renderMs: log.elapsedMs,
          encoder: log.encoder,
          loudness: log.outputLoudness
        }),
        ...files(check)
      })) {
        const dest = join(root, path)
        if (!existsSync(dest)) save(dest, body)
      }
      if (label === 'Ranking') {
        const sample = join(parent, 'Shorts_Sample_Project.barastudio')
        if (!existsSync(sample)) save(sample, encode(rebase(check, sample)))
        expect(outputKey(decode(readFileSync(sample, 'utf8')))).toBe(outputKey(p))
      }
      batch.push({ p: check, files: [movie, target] })
    }
    for (const [path, body] of Object.entries(summary(batch))) save(join(parent, path), body)
  },
  1800000
)
