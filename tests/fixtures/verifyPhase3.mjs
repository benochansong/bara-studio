import { readFileSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pcm, measure } from './correlation.mjs'
import assert from 'node:assert/strict'
for (const id of process.argv.slice(2)) {
  const root = resolve('test-output', id),
    movie = join(root, 'Exports', id + '.mp4')
  const p = JSON.parse(readFileSync(join(root, id + '.barastudio'), 'utf8')).project,
    s = p.sequences[0]
  const d = s.narration,
    u = s.sync,
    t = d.placed.timing,
    cues = s.captions.tracks[0].cues
  const take = (i) => d.segments[i].takes.find((x) => x.id === t[i].take)
  const startError = [],
    endError = []
  for (const [i, c] of cues.entries()) {
    const k = take(i).quality
    const lo = Math.max(0, (t[i].start + k.leading) / 1600 - u.config.lead * 0.03)
    const hi = Math.min(u.duration, (t[i].end - k.trailing) / 1600 + u.config.tail * 0.03)
    startError.push(Math.abs(c.startFrame - lo))
    endError.push(Math.abs(c.endFrame - hi))
  }
  const out = pcm(movie),
    long = u.duration === 36000
  const samples = long ? [0, 2, 7, 15, 45, 75, 150, 225, 299] : [0, 2, 6, 7, 12, 15, 20, 27, 29]
  const audio = samples.map((i) => {
    const m = p.mediaAssets.find((x) => x.id === take(i).asset)
    const voice = pcm(resolve(root, m.relativePath))
    assert.equal(voice.length, t[i].end - t[i].start)
    return { index: i, start: t[i].start, ...measure(voice, out, t[i].start) }
  })

  const dir = join(root, 'Exports'),
    read = (name) => JSON.parse(readFileSync(join(root, 'Reports', name + '.json')))
  const frames = long ? 36000 : 5400,
    count = frames * 1600
  const streams = read('FFprobe_Result').streams,
    video = streams.find((x) => x.codec_type === 'video'),
    aac = streams.find((x) => x.codec_type === 'audio')
  assert.deepEqual(
    [
      video.codec_name,
      video.width,
      video.height,
      video.avg_frame_rate,
      +video.nb_frames,
      aac.codec_name,
      +aac.sample_rate,
      aac.channels
    ],
    ['h264', 1920, 1080, '30/1', frames, 'aac', 48000, 2]
  )
  assert.equal(u.duration, frames)
  const clips = s.tracks.flatMap((t) => t.clips)
  const types = Object.fromEntries(
    ['video', 'image', 'text', 'audio'].map((k) => [k, clips.filter((c) => c.type === k).length])
  )
  const names = ['Narration', 'Background_Music', 'Sound_Effects', 'Ambient', 'Master_Mix']
  const stems = compareStems(dir, s.mastering.gain, count, names)
  const outputs = Object.fromEntries(
    ['Render_Report', ...names].map((k) => {
      const {
        outputLoudness: { integrated, truePeak, clips, peak, rms, silenceSeconds },
        elapsedMs,
        bytes,
        warnings,
        status
      } = read(k)
      return [
        k,
        { integrated, truePeak, clips, peak, rms, silenceSeconds, elapsedMs, bytes, warnings, status }
      ]
    })
  )
  const result = {
    frames,
    samples: count,
    decoded: out.length,
    types,
    assets: p.mediaAssets.length,
    used: new Set(clips.map((c) => c.assetId).filter(Boolean)).size,
    transitions: s.transitions.length,
    cues: cues.length,
    scenes: u.scenes.length,
    autoMs: read('AutoSync').elapsed,
    partialMs: long ? read('Partial').elapsed : undefined,
    stems,
    master: s.mastering,
    outputs,
    audio,
    maxAudioErrorFrames: Math.max(...audio.map((x) => Math.abs(x.offset))) / 1600,
    maxStartErrorFrames: Math.max(...startError),
    maxEndErrorFrames: Math.max(...endError)
  }
  writeFileSync(join(root, 'Reports', 'OutputSync.json'), JSON.stringify(result, null, 2))
  console.log(id, JSON.stringify(result))
  assert(Math.abs(out.length - count) <= 1024)
  assert.equal(cues.length, t.length)
  assert(audio.every((x) => Math.abs(x.offset) <= 1600 && x.correlation > 0.65))
  assert(result.maxStartErrorFrames <= 1 && result.maxEndErrorFrames <= 1)
  assert(stems.max < 0.00001)
  assert(Object.values(outputs).every((x) => x.status === 'completed' && x.clips === 0 && x.peak > 0))
  assert(outputs.Render_Report.truePeak <= s.mastering.ceiling)
  if (long)
    assert(
      types.video >= 100 && types.image >= 100 && types.text >= 50 && types.audio >= 100 && cues.length >= 300
    )
}
import { openSync, closeSync, readSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
function compareStems(dir, gain, count, names) {
  const files = []
  let max = 0,
    sum = 0
  try {
    for (const name of names) {
      const file = join(dir, name + '.wav'),
        probe = JSON.parse(
          execFileSync(
            resolve('resources/ffmpeg/win32-x64/ffprobe.exe'),
            ['-v', 'error', '-show_streams', '-of', 'json', file],
            { windowsHide: true }
          )
        )
      const s = probe.streams[0]
      assert.deepEqual(
        [s.codec_name, +s.sample_rate, s.channels, +s.duration_ts],
        ['pcm_s24le', 48000, 2, count]
      )
      const fd = openSync(file, 'r'),
        data = Buffer.alloc(6 * 48000)
      files.push({ fd, data })
      assert.equal(readSync(fd, data, 0, 4096, 0), 4096)
      let at = 12
      while (at < 4080 && data.toString('ascii', at, at + 4) !== 'data') {
        const length = data.readUInt32LE(at + 4)
        at += 8 + length + (length % 2)
      }
      assert(at < 4080)
      assert.equal(data.readUInt32LE(at + 4), count * 6)
      files.at(-1).offset = at + 8
    }
    const scale = 10 ** (gain / 20)
    for (let a = 0; a < count; a += 48000) {
      const bytes = Math.min(48000, count - a) * 6
      for (const f of files) assert.equal(readSync(f.fd, f.data, 0, bytes, f.offset + a * 6), bytes)
      const [v, b, s, e, m] = files.map((f) => f.data)
      for (let k = 0; k < bytes; k += 3) {
        const x =
          ((v.readIntLE(k, 3) + b.readIntLE(k, 3) + s.readIntLE(k, 3) + e.readIntLE(k, 3)) * scale -
            m.readIntLE(k, 3)) /
          8388608
        max = Math.max(max, Math.abs(x))
        sum += x * x
      }
    }
    return { max, rms: Math.sqrt(sum / (2 * count)) }
  } finally {
    for (const f of files) closeSync(f.fd)
  }
}
