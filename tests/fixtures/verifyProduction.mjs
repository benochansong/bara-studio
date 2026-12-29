import { spawn, execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { mkdirSync, writeFileSync, statSync, existsSync } from 'node:fs'
import { once } from 'node:events'
import assert from 'node:assert/strict'
const dir = resolve('verification/phase2'),
  bin = (name) => resolve('resources/ffmpeg/win32-x64', name + '.exe')
mkdirSync(dir, { recursive: true })
const run = (args, name = 'ffmpeg') =>
  execFileSync(bin(name), ['-v', 'error', ...args], { windowsHide: true, maxBuffer: 300000000 })
const probe = (path) => JSON.parse(run(['-show_streams', '-show_format', '-of', 'json', path], 'ffprobe'))
const samples = {
  PRODUCTION_DEMO: [
    180,
    1920,
    1080,
    [0, 55, 293, 300, 306, 403, 909, 1290, 1545, 1655, 2265, 2465, 3220, 3750, 4160, 4780, 5140, 5399]
  ],
  LONGFORM_20MIN: [1200, 1920, 1080, [0, 15, 239, 240, 300, 900, 1800, 5400, 9000, 18000, 27000, 35970]],
  '4K_TEST': [30, 3840, 2160, [0, 122, 433, 899]],
  SHORTS_TEST: [60, 1080, 1920, [0, 154, 300, 710, 960, 1799]],
  SQUARE_TEST: [30, 1080, 1080, [0, 165, 555, 785]]
}
for (const [key, [duration, width, height, frames]] of Object.entries(samples)) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(key)) continue
  const id = 'BARA_STUDIO_' + key,
    folder = resolve('test-output', id, 'Exports'),
    file = join(folder, id + '.mp4')
  const {
    streams: [v, a],
    format
  } = probe(file)
  const meta = {
    size: statSync(file).size,
    aspect: v.display_aspect_ratio,
    fps: v.avg_frame_rate,
    video: v.codec_name,
    audio: a.codec_name,
    w: v.width,
    h: v.height,
    pixel: v.pix_fmt,
    primaries: v.color_primaries,
    transfer: v.color_transfer,
    space: v.color_space,
    range: v.color_range,
    start: [v.start_time, a.start_time],
    hz: a.sample_rate,
    channels: a.channels,
    duration: [v.duration, a.duration, format.duration],
    frames: +v.nb_frames
  }
  const pcm = run(['-xerror', '-i', file, '-vn', '-ac', '1', '-ar', '48000', '-f', 'f32le', 'pipe:1'])
  const wave = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4)
  const result = { meta, padding: wave.length - duration * 48000, first: 0, last: 0, peak: 0 }
  for (const v of wave) result.peak = Math.max(Math.abs(v), result.peak)
  const dec = spawn(
    bin('ffmpeg'),
    [
      '-v',
      'error',
      '-xerror',
      '-i',
      file,
      '-an',
      '-vf',
      'scale=160:90:flags=area',
      '-fps_mode',
      'passthrough',
      '-pix_fmt',
      'gray',
      '-f',
      'rawvideo',
      'pipe:1'
    ],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] }
  )
  const done = once(dec, 'close')
  let tail = Buffer.alloc(0),
    prev,
    count = 0,
    dup = 0,
    runLength = 0,
    maxRun = 0
  const markers = [],
    black = []
  for await (const data of dec.stdout) {
    const chunk = Buffer.concat([tail, data])
    let at = 0
    while (at + 14400 <= chunk.length) {
      const current = chunk.subarray(at, at + 14400)
      if (!current.some((x) => x > 34)) black.push(count)
      if (prev && current.equals(prev)) {
        dup++
        runLength++
        maxRun = Math.max(maxRun, runLength)
      } else runLength = 0
      if (current[4 * 160 + 154] > 185) markers.push(count)
      if (!count) result.first = Math.max(...current)
      result.last = Math.max(...current)
      count++
      at += 14400
      prev = current
    }
    tail = chunk.subarray(at)
  }
  if ((await done)[0] || tail.length) throw Error('decode')
  Object.assign(result, { count, black, dup, maxRun })
  if (key === 'LONGFORM_20MIN') {
    const sync = []
    for (let j = 0; j < 1200; j++) {
      const ideal = j * 48000
      let k = Math.max(0, ideal - 1600)
      while (k < ideal + 1600 && Math.abs(wave[k]) < 0.21) k++
      const n = markers.find((f) => Math.abs(f - j * 30) <= 1)
      sync.push({
        s: j,
        frame: n,
        sample: k,
        audioMs: (k - ideal) / 48,
        deltaMs: (k - ideal) / 48 - (((n ?? -1) - j * 30) * 1000) / 30
      })
    }
    result.markerCount = markers.length
    result.offsets = sync.filter((a) => [0, 10, 30, 60, 180, 300, 600, 900, 1199].includes(a.s))
    result.maxMs = Math.max(...sync.map((x) => Math.abs(x.deltaMs)))
    result.bad = sync.filter((x) => x.frame !== x.s * 30 || Math.abs(x.deltaMs) >= 1000 / 30).length
    writeFileSync(join(dir, 'sync.json'), JSON.stringify(sync))
  }
  if (key === 'PRODUCTION_DEMO') {
    result.stems = {}
    for (const name of ['Narration', 'BackgroundMusic', 'SoundEffects', 'Ambient']) {
      const path = join(folder, name + '.wav')
      if (!existsSync(path)) continue
      const st = probe(path).streams[0]
      const raw = run(['-xerror', '-i', path, '-ac', '1', '-f', 's16le', 'pipe:1'])
      let peak = 0
      for (let k = 0; k < raw.length; k += 2) peak = Math.max(peak, Math.abs(raw.readInt16LE(k)))
      result.stems[name] = [st.codec_name, st.sample_rate, st.channels, st.duration, peak]
    }
  }
  writeFileSync(join(dir, key + '.json'), JSON.stringify(result, null, 2))
  console.log(key, JSON.stringify(result).slice(0, 1800))
  const cols = width === height || width > 2000 ? 2 : 3,
    tw = width > height ? 512 : 360
  const filter =
    "select='" +
    frames.map((n) => 'eq(n,' + n + ')').join('+') +
    "',scale=" +
    tw +
    ':-2,tile=' +
    cols +
    'x' +
    Math.ceil(frames.length / cols) +
    ':padding=4'
  run(['-y', '-i', file, '-vf', filter, '-frames:v', '1', join(dir, key + '.png')])
  assert.equal(count, duration * 30)
  assert.deepEqual(
    [
      v.width,
      v.height,
      v.avg_frame_rate,
      v.codec_name,
      a.codec_name,
      v.pix_fmt,
      +v.start_time,
      +a.start_time,
      +a.sample_rate,
      a.channels,
      v.color_space,
      v.color_transfer,
      v.color_primaries
    ],
    [width, height, '30/1', 'h264', 'aac', 'yuv420p', 0, 0, 48000, 2, 'bt709', 'bt709', 'bt709']
  )
  assert.ok(Math.abs(+v.duration - duration) < 0.001 && Math.abs(+a.duration - duration) < 0.001)
  assert.ok(result.peak > 0.005)
  assert.ok(!black.some((f) => key !== 'PRODUCTION_DEMO' || (f >= 30 && f < count - 30)))
  if (key === 'LONGFORM_20MIN') {
    assert.equal(markers.length, 1200)
    assert.equal(result.bad, 0)
  }
}
