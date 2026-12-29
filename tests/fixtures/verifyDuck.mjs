import assert from 'node:assert/strict'
import { resolve, join } from 'node:path'
import { spawn, execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe'),
  fp = ff.replace('ffmpeg.exe', 'ffprobe.exe')
const h = 48000,
  db = (x) => 20 * Math.log10(Math.max(x, 1e-9))
const info = (file) =>
  JSON.parse(execFileSync(fp, ['-v', 'error', '-show_streams', '-of', 'json', file], { windowsHide: true }))
function lag(a, b) {
  let best = -1,
    at = 0
  for (let k = -100; k <= 100; k++) {
    let sum = 0,
      p = 0,
      q = 0
    for (let i = 200; i < Math.min(a.length, b.length) - 200; i += 2) {
      const x = a[i],
        y = b[i + 2 * k]
      sum += x * y
      p += x * x
      q += y * y
    }
    const r = sum / Math.sqrt(p * q)
    if (r > best) {
      best = r
      at = k
    }
  }
  return { samples: at, r: best }
}
for (const long of [true, false]) {
  if (process.argv[2] && process.argv[2] !== (long ? 'long' : 'short')) continue
  const id = long ? 'BARA_AUTO_MIX_LONGFORM' : 'BARA_AUTO_DUCKING_DEMO',
    root = resolve('test-output', id),
    dir = join(root, 'Exports')
  const seconds = long ? 1200 : 180,
    total = h * seconds,
    file = join(root, id + '.barastudio')
  const s = JSON.parse(readFileSync(file, 'utf8')).project.sequences[0],
    plan = s.autoMix
  const stats = {
    id,
    tracks: s.tracks.filter((t) => t.kind === 'audio').map((t) => [t.id, t.clips.length]),
    regions: plan.voiceRegions.filter((r) => r.status === 'speech').length,
    points: plan.generatedEnvelopes.reduce((sum, e) => sum + e.points.length, 0),
    leveling: plan.levelingAdjustments.length,
    conflicts: plan.conflicts.length,
    files: {},
    sync: [],
    ratios: []
  }
  const waves = new Map(),
    probes = long ? [0.65, 300.65, 600.65, 900.65, 1196.65] : [4, 11, 37, 46, 92, 136, 178]
  const names = ['Narration_Processed', 'Music_Ducked', 'Ambient_Ducked', 'Sound_Effects', 'Master_AutoMix']
  if (!long)
    names.push(
      'BARA_AUTO_MIX_BEFORE',
      'BARA_AUTO_MIX_AFTER',
      'Narration_Original',
      'Music_Original',
      'Ambient_Original',
      'Master_Original'
    )
  for (const name of [id, ...names]) {
    const video = name === id,
      f = join(dir, name + (video ? '.mp4' : '.wav')),
      streams = info(f).streams,
      a = streams.find((x) => x.codec_type === 'audio'),
      v = streams.find((x) => x.codec_type === 'video')
    assert.equal(+a.sample_rate, h)
    assert.equal(a.channels, 2)
    assert.equal(a.codec_name, video ? 'aac' : 'pcm_s24le')
    assert(Math.abs(+a.duration - seconds) < 0.024)
    if (video) {
      assert.equal(v.codec_name, 'h264')
      assert.equal(+v.nb_frames, seconds * 30)
      assert.equal(v.width, 1920)
      assert.equal(v.height, 1080)
      assert.equal(+v.duration, seconds)
    }
    const task = spawn(
      ff,
      [
        '-hide_banner',
        '-nostats',
        '-xerror',
        '-threads',
        '2',
        '-i',
        f,
        '-map',
        '0:a',
        '-af',
        'ebur128=peak=true:framelog=verbose',
        '-f',
        'f32le',
        'pipe:1',
        ...(video ? ['-map', '0:v', '-f', 'null', '-'] : [])
      ],
      { windowsHide: true }
    )
    const exit = new Promise((resolve) => task.once('close', resolve))
    let log = '',
      count = 0,
      peak = 0,
      over = 0,
      sum = 0
    const energy = new Float64Array(seconds * 10 + 1),
      blocks = probes.map(() => new Float32Array(24000))
    task.stderr.setEncoding('utf8').on('data', (s) => {
      log = (log + s).slice(-6000)
    })
    for await (const raw of task.stdout) {
      const data = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4)
      for (let i = 0; i < probes.length; i++) {
        const start = Math.round(probes[i] * h) * 2 - count,
          lo = Math.max(0, start),
          hi = Math.min(data.length, start + 24000)
        if (lo < hi) blocks[i].set(data.subarray(lo, hi), lo - start)
      }
      for (let i = 0; i < data.length; i++) {
        const amp = Math.abs(data[i])
        peak = Math.max(peak, amp)
        if (amp >= 1) over++
        energy[Math.floor((count + i) / 9600)] += amp * amp
        sum += amp * amp
      }
      count += data.length
    }
    assert.equal(await exit, 0, log)
    const summary = log.split('Summary:').at(-1)
    const tp = Number(summary.match(/Peak:\s*(-?[\d.]+)/)?.[1]),
      lufs = Number(summary.match(/I:\s*(-?[\d.]+) LUFS/)?.[1])
    assert(Number.isFinite(lufs) && Number.isFinite(tp), summary)
    assert(count / 2 >= total && count / 2 <= total + (video ? 1023 : 0))
    assert(peak > 0)
    assert.equal(over, 0, name)
    const row = {
      samples: count / 2,
      hz: +a.sample_rate,
      channels: a.channels,
      duration: +a.duration,
      frames: v ? +v.nb_frames : undefined,
      codec: a.codec_name,
      lufs,
      tp,
      peak: db(peak),
      rms: db(Math.sqrt(sum / count)),
      over
    }
    stats.files[name] = row
    waves.set(name, { energy, blocks })
    console.log(name, row.samples, lufs, tp)
  }
  for (const [i, sec] of probes.entries())
    stats.sync.push({ sec, ...lag(waves.get('Master_AutoMix').blocks[i], waves.get(id).blocks[i]) })
  assert(stats.sync.every((x) => x.r > 0.8 && Math.abs(x.samples) <= 2))
  if (!long) {
    for (const [key, depth] of [
      ['Music', 12],
      ['Ambient', 6]
    ]) {
      const before = waves.get(key + '_Original').energy,
        after = waves.get(key + '_Ducked').energy
      const mid = [],
        outside = []
      for (let i = 0; i < seconds * 10; i++) {
        const r = plan.voiceRegions.find(
          (r) => r.status === 'speech' && r.startSample / h < i / 10 - 0.4 && r.endSample / h > i / 10 + 0.2
        )
        if (!before[i]) continue
        const delta = 10 * Math.log10(before[i] / after[i])
        if (r) mid.push(delta)
        if ([4, 39, 81, 128, 173].includes(i / 10)) outside.push(delta)
      }
      const median = mid.sort((a, b) => a - b)[Math.floor(mid.length / 2)]
      stats.ratios.push({
        key,
        windows: mid.length,
        median,
        amplitude: 10 ** (-median / 20),
        min: mid[0],
        max: mid.at(-1),
        outside
      })
      assert(Math.abs(median - depth) < 0.02)
      assert(outside.every((x) => Math.abs(x) < 0.02))
    }
  }
  const cues = s.captions.tracks[0].cues
  stats.timing = {
    cues: cues.length,
    withVoice: cues.filter((c) =>
      plan.voiceRegions.some(
        (a) =>
          a.status === 'speech' &&
          a.startSample < (h * c.endFrame) / 30 &&
          a.endSample > (h * c.startFrame) / 30
      )
    ).length
  }
  console.log(stats.sync, stats.ratios, stats.timing)
  writeFileSync(join(root, 'Reports', 'Decoded.json'), JSON.stringify(stats, null, 2))
}
