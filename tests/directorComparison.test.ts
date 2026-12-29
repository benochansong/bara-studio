import { expect, test } from 'vitest'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { decode } from '../src/main/services/files'
import { active } from '../src/shared/project'
const root = resolve('test-output/Director41/Comparison'),
  tools = resolve('resources/ffmpeg/win32-x64')
function inspect(ending: string) {
  const id = 'Director_Test_' + ending,
    path = join(root, id, 'Exports', id + '.mp4')
  const s = active(decode(readFileSync(join(root, id, id + '.barastudio'), 'utf8')))
  const meta = JSON.parse(
    execFileSync(
      join(tools, 'ffprobe.exe'),
      ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', path],
      { encoding: 'utf8' }
    )
  )
  const video = meta.streams.find((s: { codec_type: string }) => s.codec_type === 'video'),
    audio = meta.streams.find((s: { codec_type: string }) => s.codec_type === 'audio')
  const run = (args: string[]) =>
    execFileSync(join(tools, 'ffmpeg.exe'), ['-v', 'error', '-xerror', '-i', path, ...args, 'pipe:1'], {
      maxBuffer: 48e6
    })
  const rgb = run(['-vf', 'fps=4,scale=240:136', '-pix_fmt', 'rgb24', '-f', 'rawvideo']),
    pcm = run(['-vn', '-ar', '48000', '-ac', '1', '-f', 'f32le'])
  expect(video).toMatchObject({ width: 1920, height: 1080, nb_read_frames: '1800', avg_frame_rate: '30/1' })
  expect(Number(video.duration)).toBe(60)
  expect(audio.sample_rate).toBe('48000')
  expect(Math.abs(Number(audio.duration) - 60)).toBeLessThan(0.04)
  expect(rgb.length).toBe(240 * 136 * 3 * 240)
  return {
    s,
    rgb,
    data: new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4),
    report: {
      file: path,
      frames: +video.nb_read_frames,
      fps: video.avg_frame_rate,
      seconds: +video.duration,
      rate: +audio.sample_rate,
      audioSeconds: +audio.duration,
      decodedSamples: pcm.length / 4
    }
  }
}
test.runIf(process.env.BARA_DIRECTOR_DEMO === '1')(
  'Decode original and directed MP4 and compare',
  () => {
    const a = inspect('Original'),
      b = inspect('Directed'),
      n = 240 * 136 * 3
    const diff = Array.from({ length: 240 }, (_, i) => {
      let all = 0,
        card = 0,
        caption = 0
      for (let j = 0; j < n; j++) {
        const d = Math.abs(a.rgb[i * n + j] - b.rgb[i * n + j]),
          y = Math.floor(j / 720)
        all += d
        if (y >= 81 && y < 104) card += d
        if (y >= 107) caption += d
      }
      return { at: i / 4, mad: all / n, card: card / (23 * 720), caption: caption / (29 * 720) }
    })
    const rms = (data: Float32Array, sec: number) => {
      let e = 0
      for (let j = sec * 48000; j < (sec + 1) * 48000; j++) e += data[j] ** 2
      return 10 * Math.log10(e / 48000)
    }
    const levels = Array.from({ length: 60 }, (_, i) => ({
      at: i,
      original: rms(a.data, i),
      directed: rms(b.data, i),
      delta: rms(b.data, i) - rms(a.data, i)
    }))
    const narration = (s: typeof a.s) => s.tracks.find((t) => t.role === 'narration')
    expect(narration(a.s)).toEqual(narration(b.s))
    expect(a.s.autoMix?.generatedEnvelopes).toEqual(b.s.autoMix?.generatedEnvelopes)
    expect(a.s.tracks.flatMap((t) => t.clips).find((c) => c.type === 'image')).toEqual(
      b.s.tracks.flatMap((t) => t.clips).find((c) => c.type === 'image')
    )
    const titles = b.s.tracks
      .flatMap((t) => t.clips)
      .filter((c) => c.type === 'text')
      .map((c) => ({
        text: c.text.value,
        at: c.startFrame,
        end: c.startFrame + c.durationFrames,
        box: c.text.design?.box
      }))
    const transitions = b.s.transitions?.map((t) => ({
      cut: t.cutFrame,
      from: t.startFrame,
      to: t.endFrame,
      preset: t.presetId,
      mad: diff[Math.round((t.cutFrame * 4) / 30)].mad
    }))
    const cues = (s: typeof a.s) =>
      s.captions?.tracks.flatMap((t) => t.cues.map((c) => [c.text, c.startFrame, c.endFrame, c.position]))
    expect(cues(a.s)).toEqual(cues(b.s))
    const report = {
      original: a.report,
      directed: b.report,
      narrationUnchanged: true,
      lockedClipUnchanged: true,
      cuePositionsUnchanged: true,
      duckingPreserved: true,
      titles,
      transitions,
      levels,
      diff
    }
    const path = join(root, 'Director_Test_Comparison.json')
    if (!existsSync(path)) writeFileSync(path, JSON.stringify(report, null, 2), { flag: 'wx' })
    else expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual(JSON.parse(JSON.stringify(report)))
    console.log(
      'Changes',
      diff.filter((d) => d.mad > 1).length,
      levels.slice(-10).map((x) => x.delta),
      titles.length,
      transitions?.length
    )
    expect(diff.slice(0, 18).every((d) => d.mad < 1)).toBe(true)
    expect(diff.filter((d) => d.mad > 1).length).toBeGreaterThan(100)
    expect(titles.every((t) => diff.some((d) => d.at * 30 >= t.at && d.at * 30 < t.end && d.card > 1))).toBe(
      true
    )
    expect(diff.some((d) => d.caption > 1)).toBe(true)
    expect(transitions?.length).toBeGreaterThan(1)
    expect(levels.slice(-9).some((l) => l.delta < -0.01)).toBe(true)
  },
  300000
)
