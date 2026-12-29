import {
  readFileSync as read,
  readdirSync as ls,
  writeFileSync as write,
  existsSync,
  statSync as stat
} from 'node:fs'
import { join, resolve, relative } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const root = resolve('qa-results/videos')
const fn = (name, args) =>
  execFileSync(resolve('resources/ffmpeg/win32-x64/' + name + '.exe'), ['-v', 'error', ...args], {
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true
  })
const files = ls(root, { recursive: true }).filter((f) => f.endsWith('validation.json'))
assert.ok(files.length, 'No completed exports to inspect')
const targets = {
  Edit: 1800,
  Shorts: 900,
  UHD: 300,
  Kinetic: 900,
  Sync: 1800,
  Kido: 5400,
  Newssue: 27000,
  Career: 27000,
  Mechanics: 9000,
  Growth: 16860
}
for (const file of files) {
  const folder = join(root, file, '..')
  const { id, streams } = JSON.parse(read(join(root, file)))
  assert.ok(Object.hasOwn(targets, id), 'Unexpected export id')
  const movie = join(folder, 'Exports', id + '.mp4')
  const report = join(folder, 'playback.json')
  assert.ok(existsSync(movie), 'Missing movie for ' + file)
  const sha = createHash('sha256').update(read(movie)).digest('hex')

  const [video, audio] = streams
  assert.equal(video.avg_frame_rate, '30/1')
  const frames = Number(video.nb_read_frames)
  assert.equal(frames, targets[id])
  assert.equal(audio?.sample_rate, '48000')
  assert.equal(audio?.channels, 2)
  if (existsSync(report)) {
    const cached = JSON.parse(read(report))
    if (
      cached.passed === true &&
      cached.sha === sha &&
      cached.id === id &&
      cached.frames === frames &&
      cached.visible > 0 &&
      cached.monotone &&
      cached.maxTimeError < 0.00001 &&
      cached.audioDelta === Math.abs(Number(audio.duration) - frames / 30) &&
      cached.audioDelta < 1 / 30
    ) {
      console.log(id, frames, 'verified hash and previously decoded stream')
      continue
    }
  }
  const timing = JSON.parse(
    fn('ffprobe', [
      '-select_streams',
      'v',
      '-show_packets',
      '-show_entries',
      'packet=pts_time,dts_time,duration_time',
      '-of',
      'json',
      movie
    ])
  ).packets
  const order = timing.map((x) => Number(x.pts_time)).sort((a, b) => a - b)
  const maxTimeError = order.reduce((m, s, i) => Math.max(m, Math.abs(s - i / 30)), 0)
  const monotone = timing.every((x, i) => !i || Number(x.dts_time) > Number(timing[i - 1].dts_time))
  const raw = fn('ffmpeg', [
    '-threads',
    '3',
    '-i',
    movie,
    '-an',
    '-filter_threads',
    '1',
    '-vf',
    'scale=48:27:flags=area',
    '-fps_mode',
    'passthrough',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'gray',
    '-'
  ])
  const stride = 48 * 27
  assert.equal(raw.length, frames * stride)
  let black = 0,
    maxStill = 0,
    still = 0,
    visible = 0
  for (let n = 0; n < frames; n++) {
    let diff = 0,
      bright = 0
    for (let j = n * stride; j < (n + 1) * stride; j++) {
      if (raw[j] > 17) bright++
      if (n) diff += Math.abs(raw[j] - raw[j - stride])
    }
    if (!bright) black++
    else visible++
    if (diff === 0) still++
    else still = 1
    maxStill = Math.max(still, maxStill)
  }
  const duration = frames / 30
  const result = {
    id,
    sha,
    file: relative(root, movie),
    bytes: stat(movie).size,
    frames,
    black,
    maxStill,
    visible,
    monotone,
    maxTimeError,
    duration,
    audioDelta: audio ? Math.abs(Number(audio.duration) - duration) : null
  }

  console.log(id, frames, black, maxStill, monotone, maxTimeError, result.audioDelta)
  assert.equal(timing.length, frames)
  assert.ok(
    visible > 0 &&
      monotone &&
      maxTimeError < 0.00001 &&
      result.audioDelta !== null &&
      result.audioDelta < 1 / 30
  )
  write(report, JSON.stringify({ ...result, passed: true }, null, 2))
}
