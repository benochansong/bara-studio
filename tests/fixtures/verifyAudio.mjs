import { writeFileSync, existsSync, mkdirSync, openSync, readSync, closeSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { execFileSync, spawn } from 'node:child_process'
import assert from 'node:assert/strict'
const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe'),
  fp = ff.replace('ffmpeg.exe', 'ffprobe.exe')
const effects = process.argv.includes('--fx')
const mixer = process.argv.includes('--mixer')
const out = resolve(effects ? 'verification/fx' : mixer ? 'verification/mixer' : 'verification/audio')
mkdirSync(out, { recursive: true })
const names = effects
  ? ['Voice_Effects', 'Music_Effects', 'Sound_Effects', 'Ambient_Effects', 'Master_Effects_Mix']
  : [
      'Narration',
      'Background_Music',
      'Sound_Effects',
      'Ambient_Sound',
      ...(mixer
        ? [
            'Additional_Dialogue',
            'Additional_Effects',
            'Voice_Bus',
            'Music_Bus',
            'FX_Bus',
            'Ambient_Bus',
            'Delay_Return',
            'Additional_Return'
          ]
        : []),
      'Master_Mix'
    ]
const options = { windowsHide: true, maxBuffer: 50000000 }
const info = (f) =>
  JSON.parse(execFileSync(fp, ['-v', 'error', '-of', 'json', '-show_format', '-show_streams', f], options))
for (const long of [false, true]) {
  const id = effects
    ? long
      ? 'BARA_AUDIO_EFFECTS_LONGFORM'
      : 'BARA_AUDIO_EFFECTS_DEMO'
    : mixer
      ? long
        ? 'BARA_AUDIO_MIXER_LONGFORM'
        : 'BARA_AUDIO_MIXER_DEMO'
      : long
        ? 'BARA_AUDIO_LONGFORM_20MIN'
        : 'BARA_AUDIO_ENGINE_DEMO'
  const dir = resolve('test-output', id, 'Exports'),
    video = join(dir, id + '.mp4')
  if (!existsSync(video)) continue
  const total = long ? 1200 : effects ? 120 : 60,
    result = { id, streams: {}, sync: [] }

  const files = (effects && long ? [id] : long ? names.slice(-1) : names).map((k) => {
    const path = join(dir, k + '.wav'),
      v = info(path).streams[0]
    assert.equal(v.codec_name, 'pcm_s24le')
    assert.equal(v.duration_ts, total * 48000)
    assert.equal(v.channels, 2)
    assert.equal(+v.sample_rate, 48000)
    const fd = openSync(path, 'r'),
      bytes = Buffer.alloc(48000 * 6)
    readSync(fd, bytes, 0, 4096, 0)
    const start = bytes.indexOf('data') + 8
    assert(start >= 44)
    result.streams[k] = {
      samples: v.duration_ts,
      rate: v.sample_rate,
      bits: v.bits_per_sample,
      channels: v.channels,
      peak: 0,
      first: -1,
      perSecond: []
    }
    return { fd, bytes, start, stats: result.streams[k] }
  })
  const stream = info(video).streams
  const a = stream.find((s) => s.codec_type === 'audio'),
    v = stream.find((s) => s.codec_type === 'video')
  assert.equal(a.codec_name, 'aac')
  assert.equal(+a.sample_rate, 48000)
  assert.equal(a.channels, 2)
  assert.equal(+v.nb_frames, 30 * total)
  assert.equal(+a.start_time, 0)
  assert.equal(+v.start_time, 0)
  result.video = {
    frames: +v.nb_frames,
    duration: v.duration,
    audio: a.duration,
    bitrate: a.bit_rate,
    width: v.width,
    height: v.height
  }
  // Average the 32x32 central part of the white box for every video frame.
  const luma = execFileSync(
    ff,
    [
      '-v',
      'error',
      '-xerror',
      '-i',
      video,
      '-vf',
      'crop=32:32:1754:92,scale=1:1,format=gray',
      '-an',
      '-f',
      'rawvideo',
      'pipe:1'
    ],
    options
  )
  assert.equal(luma.length, total * 30)
  let max = 0,
    sse = 0,
    sum = 0,
    t = 0
  const aac = spawn(
    ff,
    [
      '-v',
      'error',
      '-xerror',
      '-i',
      video,
      '-map',
      '0:a',
      '-af',
      'pan=mono|c0=0.5*c0+0.5*c1',
      '-f',
      'f32le',
      'pipe:1'
    ],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] }
  )
  const done = new Promise((r) => aac.once('close', r))
  const markers = [],
    detected = []
  let carry = Buffer.alloc(0)
  for await (const chunk of aac.stdout) {
    const buf = carry.length ? Buffer.concat([carry, chunk]) : chunk
    for (let k = 0; k + 3 < buf.length; k += 4) {
      const val = buf.readFloatLE(k),
        sec = Math.floor((t + 800) / 48000)
      if (Math.abs(val) > 0.23 && detected[sec] === undefined) detected[sec] = t - sec * 48000
      t++
    }
    carry = buf.subarray(buf.length - (buf.length % 4))
  }
  assert.equal(await done, 0)
  for (let s = 0; s < total; s++) {
    const visual = luma[s * 30] > 180 && luma[s * 30 + 1] < 120
    assert(visual, 'video at ' + s)
    for (const { fd, bytes, start, stats } of files) {
      assert.equal(readSync(fd, bytes, 0, bytes.length, start + s * bytes.length), bytes.length)
      let peak = 0,
        power = 0
      for (let i = 0; i < 96000; i++) {
        const value = bytes.readIntLE(3 * i, 3) / 8388608
        if (Math.abs(value) > 1e-6 && stats.first < 0) stats.first = s * 48000 + Math.floor(i / 2)
        peak = Math.max(peak, Math.abs(value))
        power += value * value
      }
      stats.peak = Math.max(stats.peak, peak)
      if (!long) stats.perSecond.push({ peak, rms: Math.sqrt(power / 96000) })
    }
    if (mixer && !long) {
      for (let i = 0; i < 96000; i++) {
        const time = s + Math.floor(i / 2) / 48000
        const db = time <= 55 ? 0 : time < 59 ? -10 * (time - 55) : -40 - 80 * (time - 59)
        let buses = 0
        for (let j = 6; j < 12; j++) buses += files[j].bytes.readIntLE(3 * i, 3)
        const diff = buses * 10 ** (db / 20) - files.at(-1).bytes.readIntLE(3 * i, 3)
        max = Math.max(max, Math.abs(diff))
        sse += diff * diff
        sum++
      }
      if (s === 10) assert.equal(files[0].bytes.readIntLE(3, 3), 0)
      if (s === 7)
        assert(Math.abs(files[0].stats.perSecond[7].rms / files[0].stats.perSecond[5].rms - 0.251) < 0.005)
      if (s >= 20 && s < 25) for (let i = 1; i <= 5; i++) assert.equal(files[i].stats.perSecond[s].peak, 0)
    }
    if (!long && !mixer) {
      for (let i = 0; i < 96000; i++) {
        let diff = -files[4].bytes.readIntLE(3 * i, 3)
        for (let j = 0; j < 4; j++) diff += files[j].bytes.readIntLE(3 * i, 3)
        max = Math.max(max, Math.abs(diff))
        sse += diff * diff
        sum++
      }
    }
    if (
      long ||
      effects ||
      (mixer
        ? [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 54].includes(s)
        : s >= 5 && s < 55 && (s < 41 || s >= 45))
    ) {
      const pcm = files.at(-1).bytes
      let i = 0
      while (i < 1600 && Math.abs(pcm.readIntLE(i * 6, 3) / 8388608) < 0.23) i++
      assert.equal(i, 0, 'PCM at ' + s)
      assert(Math.abs(detected[s]) < 1600, 'AAC at ' + s)
      markers.push(detected[s])
      if ([0, 1, 5, 10, 30, 60, 300, 600, 900, total - 1].includes(s))
        result.sync.push({ sec: s, pcm: i, aac: detected[s], ms: detected[s] / 48 })
    }
  }
  files.forEach(({ fd }) => closeSync(fd))
  result.markers = markers.length
  result.maxAAC = Math.max(...markers.map(Math.abs))
  if (!long) {
    result.sum = { maxLSB: max, rmsLSB: Math.sqrt(sse / sum), max: max / 8388608 }
    assert(max <= 5, String(max))
    if (effects) {
      assert(result.streams.Master_Effects_Mix.peak < 1)
      assert(result.streams.Voice_Effects.perSecond[60].rms < result.streams.Voice_Effects.perSecond[0].rms)
    } else if (!mixer) {
      const [speech, music, fx, air] = names.map((k) => result.streams[k].perSecond)
      assert.equal(speech[4].peak, 0)
      assert.equal(speech[41].peak, 0)
      assert.equal(fx[14].peak, 0)
      assert.equal(air[19].peak, 0)
      assert(
        music[1].rms < music[5].rms &&
          music[58].rms < music[53].rms &&
          music[14].rms < music[9].rms &&
          music[27].rms > music[25].rms
      )
      assert(speech[46].peak < speech[40].peak)
    } else {
      assert(result.streams.Delay_Return.peak > 0)
      assert(result.streams.Master_Mix.peak < 1)
    }
  }
  writeFileSync(join(out, id + '.json'), JSON.stringify(result, null, 2))
  console.log(id, result.video, result.sync, result.markers, result.maxAAC, result.sum)
  execFileSync(
    ff,
    [
      '-v',
      'error',
      '-y',
      '-ss',
      '32',
      '-i',
      video,
      '-frames:v',
      '1',
      '-vf',
      'scale=960:540',
      join(out, id + '.png')
    ],
    options
  )
}
