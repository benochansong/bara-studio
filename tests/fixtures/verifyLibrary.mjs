import { readFileSync, writeFileSync, statSync } from 'node:fs'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
const root = resolve('test-output'),
  out = resolve('verification/library')
const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe'),
  fp = ff.replace('ffmpeg.exe', 'ffprobe.exe')
const info = (f) =>
  JSON.parse(
    execFileSync(fp, ['-v', 'error', '-of', 'json', '-show_format', '-show_streams', f], {
      windowsHide: true
    })
  )
const hz = 48000
function stats(pcm) {
  let max = 0,
    sum = 0
  for (const x of pcm) {
    max = Math.max(max, Math.abs(x))
    sum += x * x
  }
  return { peak: max, rms: Math.sqrt(sum / pcm.length) }
}
for (const long of [false, true]) {
  const id = long ? 'BARA_AUTO_SOUND_DESIGN_TEST' : 'BARA_AUDIO_LIBRARY_DEMO',
    folder = join(root, id),
    dir = join(folder, 'Exports'),
    file = join(dir, id + '.mp4')
  const { project } = JSON.parse(readFileSync(join(folder, id + '.barastudio'))),
    s = project.sequences[0],
    tracks = s.tracks
  const result = {
    id,
    tracks: tracks.map((t) => ({
      id: t.id,
      clips: t.clips.length,
      distinct: new Set(t.clips.map((c) => c.assetId)).size,
      output: t.strip?.output,
      volume: t.volume
    })),
    transitions: s.transitions.length,
    captions: s.captions.tracks[0].cues.length,
    streams: {},
    stems: {},
    seams: [],
    effects: []
  }
  const d = long ? 900 : 180,
    n = d * hz,
    probe = info(file)
  for (const stream of probe.streams) {
    const {
      codec_type: type,
      codec_name: codec,
      nb_frames: frames,
      duration,
      width,
      height,
      sample_rate: sample,
      channels
    } = stream
    if (type === 'video') {
      assert.equal(+frames, d * 30)
      assert.equal(width, 1920)
      assert.equal(height, 1080)
    }
    if (type === 'audio') {
      assert.equal(+sample, hz)
      assert.equal(channels, 2)
    }
    assert(Math.abs(+duration - d) < 0.024)
    result.streams[type] = { codec, frames, duration, width, height, sample, channels }
  }
  let count = 0,
    peak = 0,
    sum = 0
  const proc = spawn(ff, ['-v', 'error', '-xerror', '-i', file, '-map', '0:a', '-f', 'f32le', '-'], {
    windowsHide: true
  })
  const complete = new Promise((resolve) => proc.on('close', resolve))
  for await (const raw of proc.stdout) {
    const pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4)
    for (const v of pcm) {
      peak = Math.max(peak, Math.abs(v))
      sum += v * v
    }
    count += pcm.length
  }
  assert.equal(await complete, 0)
  assert(count >= n * 2 && count <= n * 2 + 2048)
  result.aac = { decoded: count / 2, peak, rms: Math.sqrt(sum / count) }
  assert(peak > 0.01 && peak < 1)
  const first = (c) => c.startFrame * 1600 + (c.audio.edit?.head ?? 0),
    last = (c) => (c.startFrame + c.durationFrames) * 1600 - (c.audio.edit?.tail ?? 0)
  for (const name of ['A2', 'A4']) {
    const clips = tracks.find((t) => t.id === name).clips
    assert.equal(first(clips[0]), 0)
    assert.equal(last(clips.at(-1)), n)
    for (const [j, c] of clips.entries()) {
      if (!j) continue
      const p = clips[j - 1],
        samples = last(p) - first(c)
      assert(samples > 0 && p.audio.edit.crossOut === c.audio.edit.crossIn)
      assert.equal(Math.round(p.audio.fadeOut * hz), samples)
      assert.equal(Math.round(c.audio.fadeIn * hz), samples)
      result.seams.push({ name, samples, at: first(c) })
    }
  }
  if (!long) {
    const stems = ['Narration', 'Background_Music', 'Sound_Effects', 'Ambient_Sound', 'Master_Mix'],
      mix = new Float32Array(2 * n)
    for (const [i, name] of stems.entries()) {
      const path = join(dir, name + '.wav'),
        meta = info(path).streams[0]
      assert.equal(meta.codec_name, 'pcm_s24le')
      assert.equal(+meta.duration_ts, n)
      assert.equal(meta.channels, 2)
      assert.equal(+meta.sample_rate, hz)
      const raw = readFileSync(path),
        start = raw.indexOf('data', 36, 'ascii') + 8
      assert.equal(raw.length - start, n * 6)
      const pcm = new Float32Array(2 * n)
      for (let j = 0; j < pcm.length; j++) pcm[j] = raw.readIntLE(start + j * 3, 3) / 8388608
      result.stems[name] = stats(pcm)
      assert(result.stems[name].peak > 0.0001 && result.stems[name].peak < 1)
      if (i !== 4) {
        for (let j = 0; j < mix.length; j++) mix[j] += pcm[j]
      } else {
        for (let j = 0; j < mix.length; j++) mix[j] -= pcm[j]
        result.residual = stats(mix)
        assert(result.residual.peak < 0.00001)
      }
      if (i === 2)
        for (const c of tracks.find((t) => t.id === 'A3').clips) {
          let pos = 0,
            peak = 0
          for (let j = first(c); j < last(c); j++) {
            const v = Math.max(Math.abs(pcm[2 * j]), Math.abs(pcm[2 * j + 1]))
            if (v > peak) {
              pos = j
              peak = v
            }
          }
          assert(peak > 0.0001)
          result.effects.push({
            name: c.name,
            at: first(c),
            peak,
            pos,
            error: pos - Number(c.metadata.anchor)
          })
        }
      for (const seam of result.seams.filter((v) => v.name === 'A' + (i + 1))) {
        const x = 2 * seam.at,
          y = 2 * (seam.at + seam.samples)
        seam.step = Math.max(...[x, x + 1, y, y + 1].map((j) => Math.abs(pcm[j] - pcm[j - 2])))
        seam.rms = stats(pcm.subarray(x, y)).rms
        assert(seam.rms > 1e-6)
      }
    }
  }
  for (const path of ['Audio_Credits.txt', 'Audio_License_Report.csv'])
    assert(statSync(join(dir, path)).size > 0)
  console.log(
    id,
    result.aac,
    result.stems,
    result.residual,
    result.seams.length,
    result.effects.map((e) => e.error)
  )
  writeFileSync(join(out, long ? 'feature.json' : 'demo.json'), JSON.stringify(result, null, 2))
}
