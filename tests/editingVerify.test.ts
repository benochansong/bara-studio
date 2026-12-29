import { test, expect } from 'vitest'
import {
  readFileSync,
  existsSync,
  writeFileSync,
  copyFileSync,
  mkdirSync,
  constants,
  statSync
} from 'node:fs'
import { resolve, join, basename } from 'node:path'
import { execFileSync } from 'node:child_process'
import { decode, rebase, encode } from '../src/main/services/files'
import { active, contentLength, sequenceSettings } from '../src/shared/project'
import { audio, tempo } from '../src/shared/rhythm/signal'
import { style } from '../src/shared/rhythm/profiles'
import { cases, clicks } from './fixtures/rhythm46'
import { checkLinks, end } from '../src/shared/transitions/timing'
const parent = resolve('test-output/Editing46'),
  exe = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const names = [...cases, 'Growth', 'Shorts', 'Ranking', 'Full_Production']
function paths(n: string) {
  const id = 'Editing_' + n,
    root = join(parent, id)
  return {
    root,
    movie: join(root, 'Exports', id + '.mp4'),
    summary: join(root, 'Verification.json'),
    file: join(root, id + '.barastudio')
  }
}
const json = (p: string) => JSON.parse(readFileSync(p, 'utf8'))
for (const n of names)
  test.runIf(process.env.BARA_CHECK === '1')(
    n,
    () => {
      const { movie, file, summary, root } = paths(n)
      if (!existsSync(movie) && process.env.BARA_PARTIAL === '1') return
      const p = decode(readFileSync(file, 'utf8')),
        s = active(p),
        frames = contentLength(s),
        settings = sequenceSettings(p)
      expect(checkLinks(p)).toBe(true)
      const q = s.rhythm!.checkpoint
      const shots = s.tracks.find((t) => t.id === 'V1')!.clips
      if (n === 'Growth') expect(frames).toBe(16860)
      if (n === 'Full_Production') {
        expect(frames).toBe(36000)
        expect(shots.length).toBe(150)
      }
      if (n === 'Ranking') {
        expect(frames).toBe(27000)
        expect(s.ranking!.chapters.filter((c) => c.item).map((c) => c.rank)).toEqual([
          10, 9, 8, 7, 6, 5, 4, 3, 2, 1
        ])
      }
      if (n === 'Shorts') expect(frames).toBe(1800)
      if (n === 'BeatSync') expect(shots.map((c) => c.startFrame)).toEqual([0, 68, 128, 185, 248, 308])
      if (n === 'JCut_LCut') expect(s.tracks[7].clips.map((c) => c.startFrame)).toEqual([0, 85, 185])
      if (n === 'SmartCut') expect(shots.map((c) => c.startFrame)).toEqual([0, 90, 180])
      if (n === 'SilenceRemoval') {
        expect(frames).toBeLessThan(390)
        expect(s.captions!.tracks[0].cues[1].startFrame).toBe(150 + frames - 390)
      }
      if (n === 'Transitions') expect(s.transitions).toHaveLength(2)
      if (n === 'BRoll') expect(s.tracks[2].clips).toHaveLength(1)
      if (n === 'SpeedRamp') expect(shots[0].remap?.mode).toBe('speed')
      for (const t of s.captions?.tracks ?? [])
        for (const c of t.cues) expect(c.endFrame).toBeLessThanOrEqual(frames)
      const text = s.tracks.flatMap((t) => t.clips.filter((c) => c.type === 'text'))
      for (const c of text) expect(end(c)).toBeLessThanOrEqual(frames)
      if (existsSync(summary)) return
      const output = JSON.parse(
        execFileSync(
          exe.replace('ffmpeg.exe', 'ffprobe.exe'),
          ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', movie],
          { windowsHide: true, encoding: 'utf8' }
        )
      )
      const [v, a] = output.streams
      expect([+v.nb_read_frames, v.width, v.height, v.r_frame_rate, v.codec_name, a.codec_name]).toEqual([
        frames,
        settings.width,
        settings.height,
        '30/1',
        'h264',
        'aac'
      ])
      expect(Math.abs(+a.duration - frames / 30)).toBeLessThan(0.04)
      const idx =
        (
          {
            Ranking: 1144,
            Shorts: 224,
            Growth: 555,
            Full_Production: 1800,
            SmartCut: 91,
            BRoll: 105,
            Transitions: 92,
            SilenceRemoval: 94
          } as Record<string, number>
        )[n] ?? 90
      const path = join(root, 'Frame_' + n + '.png')
      if (!existsSync(path))
        execFileSync(
          exe,
          ['-v', 'error', '-ss', String(idx / 30), '-i', movie, '-frames:v', '1', '-n', path],
          { windowsHide: true }
        )
      const log = json(join(root, 'Reports/Render_Report.json')),
        analysis = json(join(root, 'Analysis.json'))
      const result = {
        n,
        frames,
        size: [v.width, v.height],
        fps: v.r_frame_rate,
        codec: [v.codec_name, a.codec_name],
        seconds: +v.duration,
        audioSeconds: +a.duration,
        offset: +a.start_time - Number(v.start_time),
        elapsedMs: log.elapsedMs,
        analysisMs: analysis.ms,
        cpu: analysis.cpuUs,
        maxRSSKiB: analysis.peakKiB,
        stats: analysis.stats,
        flags: q.warnings,
        changes: q.decisions.filter((d) => d.state === 'Applied').length,
        captions: s.captions?.tracks[0]?.cues.length,
        graphics: text.length,
        transitions: s.transitions?.length,
        frame: idx
      }
      console.log(n, frames, log.elapsedMs)
      writeFileSync(summary, JSON.stringify(result, null, 2), { flag: 'wx' })
    },
    7200000
  )
test.runIf(process.env.BARA_CHECK === '1' && process.env.BARA_PARTIAL !== '1')('aggregate', () => {
  const bpms = [60, 90, 120, 140].map((target) => {
    const a = audio(clicks(20, target), style())
    return {
      target,
      measured: tempo(a.beats, 1),
      count: a.beats.length,
      maxErrorMs: 1000 * Math.max(...a.beats.map((b, i) => Math.abs(b.at - 0.25 - (60 * i) / target)))
    }
  })
  const results = names.map((n) => json(paths(n).summary))
  writeFileSync(join(parent, 'Editing_Analysis_Report.json'), JSON.stringify({ bpms, results }, null, 2))
  const decisions = names.map((n) => ({
    name: n,
    plan: active(decode(readFileSync(paths(n).file, 'utf8'))).rhythm!.checkpoint
  }))
  writeFileSync(join(parent, 'Editing_Decisions.json'), JSON.stringify(decisions, null, 2))
  const p = decode(readFileSync(paths('BeatSync').file, 'utf8'))
  const dir = join(parent, 'Media'),
    sample = join(parent, 'Editing_Sample_Project.barastudio')
  mkdirSync(dir, { recursive: true })
  for (const m of p.mediaAssets) {
    const f = join(dir, basename(m.absolutePath))
    if (!existsSync(f)) copyFileSync(m.absolutePath, f, constants.COPYFILE_EXCL)
    m.absolutePath = f
    m.modifiedAt = statSync(f).mtime.toISOString()
  }
  if (!existsSync(sample)) writeFileSync(sample, encode(rebase(p, sample)), { flag: 'wx' })
  expect(contentLength(active(decode(readFileSync(sample, 'utf8'))))).toBe(360)
})

import { RhythmService } from '../src/main/services/rhythm'
import { visual } from '../src/shared/rhythm/signal'
test.runIf(process.env.BARA_CHECK === '1')(
  'VFR · actual FFmpeg sampling, LRU and corruption guard',
  async () => {
    const source = join(parent, 'Source', 'VFR.mp4')
    if (!existsSync(source))
      execFileSync(
        exe,
        [
          '-v',
          'error',
          '-n',
          '-threads',
          '2',
          '-i',
          resolve('test-output/Camera42/Source/Cycle.mp4'),
          '-vf',
          "select='not(mod(n,2))+not(mod(n,3))',scale=480:270",
          '-t',
          '4',
          '-fps_mode',
          'vfr',
          '-c:v',
          'libx264',
          '-preset',
          'ultrafast',
          source
        ],
        { windowsHide: true }
      )
    let revision = '1'
    const service = new RhythmService(async (id) => {
      if (id !== 'vfr') throw Error('unapproved')
      return { path: source, revision }
    })
    const q = {
      token: crypto.randomUUID(),
      op: 'sample',
      id: 'vfr',
      seconds: 3.9,
      hz: 30,
      kind: 'video',
      start: 0,
      stream: -1
    }
    const reply = await service.handle(q, exe)
    expect(visual(reply.data!, 30, 0.5).frames).toBe(117)
    expect((await service.handle(q, exe)).hit).toBe(true)
    revision = '2'
    expect((await service.handle(q, exe)).hit).toBe(false)
    expect((await service.handle({ ...q, id: 'unapproved' }, exe)).error).toBe('Decode')
    const pending = service.handle(q, () => new Promise(() => {}))
    await service.handle({ op: 'stop', token: q.token })
    expect((await pending).error).toBe('Cancelled')
    service.close()
  },
  120000
)
