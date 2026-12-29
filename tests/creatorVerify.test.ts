import { reviewedFactory } from './fixtures/review47'
import { test, expect } from 'vitest'
import { join, resolve } from 'node:path'
import { writeFileSync, readFileSync, existsSync, statSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { active, contentLength, sequenceSettings, type Project } from '../src/shared/project'
import { gate } from '../src/shared/oneclick/gate'
import { materials } from '../src/shared/oneclick/report'
import { snapshot, outputKey } from '../src/shared/production/pipeline'
import { decode, encode, rebase } from '../src/main/services/files'
const parent = resolve('test-output/OneClick47'),
  exe = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const saves = (f: string, data: unknown) => {
  if (!existsSync(f))
    writeFileSync(f, typeof data === 'string' ? data : JSON.stringify(data, null, 2), { flag: 'wx' })
}
const names = ['Offline_Test', 'Motivational', 'Career_TOP10', 'Documentary', 'DataVideo', 'Shorts']
const report = (id: string) => join(parent, id, 'Verification.json')
const read = (f: string) => JSON.parse(readFileSync(f, 'utf8'))
function validate(p: Project, name: string, frames: number) {
  const s = active(p),
    shots = p.ai!.production!.creator!.scenes
  const check = gate(p)
  expect(check.blocked, JSON.stringify(check.findings.map((x) => [x.code, x.count, x.at]))).toBe(false)
  expect(contentLength(s)).toBe(frames)
  expect(outputKey(p)).toBe(p.ai!.production!.creator!.revision)
  if (name === 'Offline_Test' || name === 'Motivational') {
    expect(s.tracks.find((t) => t.id === 'V1')?.clips.some((c) => !!c.camera)).toBe(true)
    expect(s.captions?.tracks[0].cues.length).toBe(shots.length)
  }
  if (name === 'Motivational') expect(s.tracks.find((t) => t.id === 'A1')?.clips.length).toBe(shots.length)
  if (name === 'Documentary') expect(shots).toHaveLength(150)
  if (name === 'DataVideo') {
    expect(s.ranking?.items).toHaveLength(30)
    expect(s.ranking?.items.every((x) => Object.keys(x.series).length === 26)).toBe(true)
  }
  if (name === 'Career_TOP10')
    expect(s.ranking!.chapters.filter((c) => c.item).map((c) => c.rank)).toEqual([
      10, 9, 8, 7, 6, 5, 4, 3, 2, 1
    ])
}
for (const [i, name] of names.entries())
  test.runIf(process.env.BARA_VERIFY47 === '1')(
    name,
    () => {
      const id = 'OneClick_' + name,
        root = join(parent, id),
        file = join(root, i ? '' : '01_Project', id + '.barastudio'),
        movie = join(root, i ? 'Exports' : '02_Video', id + '.mp4'),
        frames = [1800, 16860, 27000, 36000, 9000, 1800][i]
      const input = decode(readFileSync(file, 'utf8')),
        p = name === 'Documentary' ? reviewedFactory(input) : input,
        s = active(p),
        plan = p.ai!.production!,
        ctx = plan.creator!,
        fmt = sequenceSettings(p)
      validate(p, name, frames)
      if (existsSync(report(id))) {
        expect(read(report(id)).bytes).toBe(statSync(movie).size)
        return
      }
      const probe = JSON.parse(
        execFileSync(
          exe.replace('ffmpeg.exe', 'ffprobe.exe'),
          ['-v', 'error', '-threads', '2', '-count_frames', '-show_streams', '-of', 'json', movie],
          { windowsHide: true, encoding: 'utf8' }
        )
      )
      const [v, a] = probe.streams
      expect([
        Number(v.nb_read_frames),
        v.width,
        v.height,
        v.r_frame_rate,
        v.codec_name,
        v.pix_fmt,
        a.codec_name,
        +a.sample_rate,
        +a.channels
      ]).toEqual([frames, fmt.width, fmt.height, '30/1', 'h264', 'yuv420p', 'aac', 48000, 2])
      expect(Math.abs(+a.duration - frames / 30)).toBeLessThan(0.04)
      expect(Math.abs(+v.duration - frames / 30)).toBeLessThan(0.04)
      const seek = [17, 56, 125, 75, 116, 9][i],
        photo = join(root, 'Frame_' + name + '.png')
      if (!existsSync(photo))
        execFileSync(
          exe,
          ['-v', 'error', '-threads', '2', '-ss', String(seek), '-i', movie, '-frames:v', '1', '-n', photo],
          { windowsHide: true }
        )
      const pixels = execFileSync(
        exe,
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
          'fps=1,scale=96:54,format=gray',
          '-an',
          '-f',
          'rawvideo',
          '-'
        ],
        { windowsHide: true, maxBuffer: 16000000 }
      )
      const black: number[] = []
      for (let j = 0; j < pixels.length; j += 5184)
        if (Math.max(...pixels.subarray(j, j + 5184)) < 18) black.push(j / 5184)
      expect(pixels.length).toBe((frames / 30) * 5184)
      const log = i
        ? read(join(root, 'Reports/Render_Report.json'))
        : read(join(root, '08_Reports/Usage_Report.json'))
      if (i) {
        expect(log.productionRevision).toBe(outputKey(p))
        plan.exported = {
          at: new Date(log.ended).getTime() || statSync(movie).mtime.getTime(),
          file: id + '.mp4',
          frames,
          revision: outputKey(p)
        }
        const final = snapshot(p, [], 'verify-render', 0)
        expect(final.ai.production.state).toBe('Completed')
        const target = join(root, '01_Project', id + '.barastudio')
        mkdirSync(join(root, '01_Project'), { recursive: true })
        saves(target, encode(rebase(final, target)))
        for (const [path, body] of Object.entries(
          materials(final, id + '.mp4', {
            bytes: statSync(movie).size,
            renderMs: log.elapsedMs,
            encoder: log.encoder,
            loudness: log.outputLoudness
          })
        )) {
          const dest = join(root, path)
          mkdirSync(resolve(dest, '..'), { recursive: true })
          saves(dest, body)
        }
      }
      const clips = s.tracks.flatMap((t) => t.clips),
        graphics = clips.flatMap((c) =>
          c.type === 'text' && c.text.motionGraphic ? [c.text.motionGraphic] : []
        )
      const result = {
        id,
        frames,
        rate: v.r_frame_rate,
        width: v.width,
        height: v.height,
        video: v.codec_name,
        audio: a.codec_name,
        videoSeconds: +v.duration,
        audioSeconds: +a.duration,
        offset: +a.start_time - Number(v.start_time),
        pixel: v.pix_fmt,
        bytes: statSync(movie).size,
        renderMs: log.elapsedMs ?? log.renderMs,
        assemblyMs: ctx.elapsed,
        peakValidationProcessKiB: process.resourceUsage().maxRSS,
        blackSeconds: black,
        scenes: ctx.scenes.length,
        assets: p.mediaAssets.length,
        voice: s.tracks.find((t) => t.id === 'A1')?.clips.length,
        captions: gate(p).cues.length,
        transitions: s.transitions?.length ?? 0,
        cameras: clips.filter((c) => c.camera).length,
        graphics: graphics.length,
        charts: graphics.filter((x) => x.visualization).length,
        warnings: gate(p).findings,
        actualPath: movie
      }
      console.log(result)
      saves(report(id), result)
    },
    5400000
  )
test.runIf(process.env.BARA_VERIFY47 === '1')('Summary', () => {
  const rows = names.map((n) => read(report('OneClick_' + n)))
  const p = decode(readFileSync(join(parent, 'OneClick_Sample.barastudio'), 'utf8'))
  const plan = p.ai!.production!
  expect(contentLength(active(p))).toBe(1800)
  saves(join(parent, 'Production_Request.json'), plan.creator!.request)
  saves(join(parent, 'Production_Plan.json'), plan)
  saves(join(parent, 'Production_Quality_Report.json'), rows)
  saves(
    join(parent, 'Production_Performance_Report.json'),
    rows.map((r) => ({
      id: r.id,
      ms: r.renderMs,
      assemblyMs: r.assemblyMs,
      bytes: r.bytes,
      speed: r.videoSeconds / (r.renderMs / 1000),
      peakValidationProcessKiB: r.peakValidationProcessKiB
    }))
  )
})

test.runIf(process.env.BARA_VERIFY47 === '1')(
  'Reopen packages and verify interrupted jobs',
  () => {
    const jobs: import('../src/shared/oneclick/ipc').ProductionJob[] = read(
      join(parent, 'Batch', 'Queue.json')
    )
    expect(jobs.map((j) => j.state)).toEqual(['Completed', 'Failed', 'Completed', 'Completed', 'Completed'])
    expect(jobs[0].attempts).toBe(2)
    expect(jobs[1].error).toBe('script')
    expect(new Set(jobs.map((j) => j.request.projectId)).size).toBe(5)
    function open(root: string, name: string) {
      const p = decode(readFileSync(join(root, '01_Project', name + '.barastudio'), 'utf8'))
      const ctx = p.ai!.production!
      expect(ctx.state).toBe('Completed')
      expect(ctx.exported?.frames).toBe(contentLength(active(p)))
      expect(ctx.exported?.revision).toBe(outputKey(p))
      expect(gate(p).blocked).toBe(false)
      expect(p.mediaAssets.every((m) => existsSync(m.absolutePath))).toBe(true)
      return p
    }
    for (const slug of names) {
      const n = 'OneClick_' + slug
      const p = open(join(parent, n), n)
      validate(p, slug, read(report(n)).frames)
    }
    const csv = open(join(parent, 'CSV'), 'OneClick_DataVideo')
    expect(contentLength(active(csv))).toBe(9000)
    const entries = jobs.map((j) => {
      const name = j.request.topic
      const row = {
        id: j.id,
        projectId: j.request.projectId,
        name,
        attempts: j.attempts,
        state: j.state,
        error: j.error
      }
      if (j.state !== 'Completed') return row
      const root = join(parent, 'Batch', name)
      const p = open(root, name)
      expect(p.id).toBe(j.request.projectId)
      const movie = join(root, '02_Video', name + '.mp4')
      const {
        streams: [v, a]
      } = JSON.parse(
        execFileSync(
          exe.replace('ffmpeg.exe', 'ffprobe.exe'),
          ['-v', 'error', '-threads', '2', '-count_frames', '-show_streams', '-of', 'json', movie],
          { windowsHide: true, encoding: 'utf8' }
        )
      )
      expect([+v.nb_read_frames, v.width, v.height, v.codec_name, a.codec_name]).toEqual([
        450,
        1280,
        720,
        'h264',
        'aac'
      ])
      expect(contentLength(active(p))).toBe(+v.nb_read_frames)
      return { ...row, frames: +v.nb_read_frames, bytes: statSync(movie).size, movie }
    })
    saves(join(parent, 'Production_Recovery_Report.json'), {
      entries,
      observed: [
        'Electron render interrupted by app shutdown',
        'reopen with paused task',
        'resume from draft and re-encode',
        'one invalid script failed, remaining jobs completed',
        'four separate H.264/AAC files and corresponding projects reopened'
      ],
      test: 'tests/e2e/creator.spec.ts',
      additionalTest: 'Cancel, resume and add a sequence with undo and redo',
      injectedInUnitTests: [
        'insufficient disk',
        'access error',
        'speech timeout',
        'cancel during assembly',
        'missing media',
        'stale project',
        'invalid data'
      ],
      notSimulated: [
        'hardware fault',
        'real disk exhaustion',
        'power loss mid-atomic-write',
        'external service outage'
      ]
    })
  },
  240000
)
