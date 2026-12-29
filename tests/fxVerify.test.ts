import { expect, test } from 'vitest'
import { resolve, join } from 'node:path'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { decode } from '../src/main/services/files'
import { active, sequenceSettings, newProject } from '../src/shared/project'
import { boardFor, writeBoard, createBus } from '../src/shared/mixer/board'
import { MixerEngine } from '../src/shared/mixer/engine'
import { makeFX } from '../src/shared/fx/model'
import { audition } from '../src/shared/fx/engine'
import { isSound } from '../src/shared/audio/model'
import { integrated } from '../src/shared/fx/match'
import { analyze } from '../src/shared/fx/voice'
import { mixBlock, BufferPool, type Channel } from '../src/main/audio/mix'
import { readWave } from '../src/main/audio/wav'
import { example, type Spec } from './examplePipeline'
import { engineRoot } from '../src/main/engine/binary'
import { patterns, signal, sampleRates, tones } from './fixtures/signals'
const base = engineRoot(process.cwd(), false),
  ff = join(base, 'ffmpeg.exe'),
  fp = join(base, 'ffprobe.exe'),
  hz = 48000,
  out = resolve('verification/fx')
const dir = (id: string) => resolve('test-output', id)
const project = async (id: string) => decode(await readFile(join(dir(id), id + '.barastudio'), 'utf8'))
const wav = { format: 'wav', audio: 'pcm_s24le', sample: hz, channels: 2 } as const
const save = async (name: string, x: unknown) => {
  await mkdir(out, { recursive: true })
  await writeFile(join(out, name + '.json'), JSON.stringify(x, null, 2))
}
const info = (f: string) =>
  JSON.parse(
    execFileSync(fp, ['-v', 'error', '-show_streams', '-of', 'json', f], {
      windowsHide: true,
      encoding: 'utf8'
    })
  ).streams[0]
function loud(file: string) {
  const r = spawnSync(
    ff,
    ['-nostdin', '-hide_banner', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'],
    { windowsHide: true, encoding: 'utf8', maxBuffer: 8000000 }
  )
  if (r.status || !r.stderr.includes('True peak:')) throw Error(r.stderr.slice(-500))
  const summary = r.stderr.split('Summary:').at(-1)!
  return {
    lufs: Number(summary.match(/I:\s+([-\d.]+)/)?.[1]),
    dBTP: Number(summary.match(/Peak:\s+([-\d.]+)/)?.[1])
  }
}
async function encode(dir: string, name: string, x: Float32Array, rate: number) {
  const file = join(dir, name + '.wav')
  if (!existsSync(file))
    execFileSync(
      ff,
      [
        '-nostdin',
        '-v',
        'error',
        '-n',
        '-f',
        'f32le',
        '-ar',
        String(rate),
        '-ac',
        '2',
        '-i',
        'pipe:0',
        '-c:a',
        'pcm_f32le',
        file
      ],
      { windowsHide: true, input: Buffer.from(x.buffer) }
    )
}
test('measure true peak and tails through production exports', async () => {
  const id = 'BARA_AUDIO_FX_CALIBRATION_V2',
    folder = join(dir(id), 'Media'),
    dest = join(dir(id), 'Exports')
  await mkdir(folder, { recursive: true })
  // A sine at one quarter of the sample rate, with the sample grid offset from the extrema.
  const x = Float32Array.from(
    { length: 4 * hz },
    (_, j) => 1.15 * Math.sin(Math.PI * 0.5 * (j >> 1) + Math.PI / 4)
  )
  await encode(folder, 'Grid', x, hz)
  const burst = new Float32Array(4 * hz)
  burst[4 * hz - 12] = burst[4 * hz - 11] = 0.7
  await encode(folder, 'Last', burst, hz)
  const tap = (id: string) => ({ mixerTap: { ids: [id], stage: 'postPan' as const } })
  const list: Spec = [
    ['Sample_peak', wav, 60, [], 0, undefined, tap('A1')],
    ['True_peak', wav, 60, [], 0, undefined, tap('A2')],
    ['Preserve', wav, 60, [], 0, undefined, { ...tap('A3'), tail: { seconds: 1, fade: false } }],
    ['Fade', wav, 60, [], 0, undefined, { ...tap('A3'), tail: { seconds: 1, fade: true } }],
    ['Trim', wav, 60, [], 0, undefined, tap('A3')],
    ['Audited', { format: 'aac', audio: 'aac', ab: 192 }, 60, [], 0, undefined, tap('A2')]
  ]
  for (const [format, audio] of [
    ['flac', 'flac'],
    ['mp3', 'libmp3lame'],
    ['aac', 'aac']
  ] as const)
    list.push(['Check_' + format, { format, audio, ab: 192 }, 60, [], 0, undefined, tap('A2')])
  for (const sample of [44100, 48000, 96000] as const)
    for (const audio of ['pcm_s16le', 'pcm_s24le', 'pcm_f32le'] as const)
      for (const channels of [1, 2] as const)
        list.push([
          audio + '_' + sample + '_' + channels,
          { format: 'wav', audio, sample, channels },
          60,
          [],
          0,
          undefined,
          tap('A2')
        ])
  await example(
    id,
    (put) => {
      put('Grid', 'A1', 0, 2)
      put('Grid', 'A2', 0, 2)
      put('Last', 'A3', 0, 2)
    },
    list,
    false,
    (p) => {
      const seq = active(p),
        b = boardFor(seq),
        c = (id: string) => b.channels.find((c) => c.id === id)!
      c('A1').inserts = [makeFX('limiter')]
      c('A2').inserts = [{ ...makeFX('limiter'), truePeak: true }]
      c('A3').inserts = [makeFX('room', { decay: 2.5 }, 75)]
      c('MASTER').faderDb = -12
      Object.assign(seq, writeBoard(seq, b))
      return p
    }
  )
  const data = []
  for (const [name, o] of list) {
    const f = join(dest, name + '.' + o.format),
      meta = info(f)
    if (o.format === 'wav') {
      expect(meta.channels).toBe(o.channels)
      expect(+meta.sample_rate).toBe(o.sample)
      expect(meta.duration_ts).toBe((['Preserve', 'Fade'].includes(name) ? 3 : 2) * o.sample!)
      expect(meta.codec_name).toBe(o.audio)
    }
    const { dBTP, lufs } = loud(f)
    data.push({
      name,
      dBTP,
      lufs,
      sample: meta.sample_rate,
      durationTicks: meta.duration_ts,
      codec: meta.codec_name,
      channels: meta.channels
    })
  }
  const report = JSON.parse(await readFile(join(dir(id), 'Reports/Audited.json'), 'utf8'))
  expect(report.outputPeakDbTP).toBe(data.find((v) => v.name === 'Audited')?.dBTP)
  if (report.outputPeakDbTP > 0) expect(report.warnings).toContain('clipping')
  await save('calibration', data)
  console.log(data.slice(0, 5))
  expect(data[0].dBTP).toBeGreaterThan(0)
  expect(data[1].dBTP).toBeLessThanOrEqual(-1)
  for (const v of data.filter((x) => x.name.startsWith('pcm_'))) expect(v.dBTP).toBeLessThanOrEqual(-1)
  const end = async (n: string) =>
    (await readWave(join(dest, n + '.wav'), hz * 2, hz, hz, new AbortController().signal))!.reduce(
      (a, v) => a + v * v,
      0
    )
  const full = await end('Preserve'),
    fade = await end('Fade')
  expect(full).toBeGreaterThan(fade)
  expect(fade).toBeGreaterThan(0)
}, 600000)

test('PCM compare · demo, multichannel and rendered file', async () => {
  const id = 'BARA_AUDIO_EFFECTS_DEMO',
    folder = join(dir(id), 'Exports')
  const p = await project(id),
    s = active(p),
    b = boardFor(s),
    m = new MixerEngine(b, hz)
  const channels: Channel[] = []
  for (const track of s.tracks)
    for (const clip of track.clips.filter(isSound)) {
      const a = p.mediaAssets.find((a) => a.id === clip.assetId)!
      channels.push({
        clip,
        track,
        source: { path: a.absolutePath, stream: 0, mono: a.metadata.channels === 1 }
      })
    }
  const req = {
    ff,
    hz,
    clock: sequenceSettings(p),
    signal: new AbortController().signal,
    pool: new BufferPool(),
    mixer: m
  }
  let max = 0,
    square = 0,
    stereo = 0
  for (let start = 0; start < 120 * hz;) {
    const n = Math.min(31817, 120 * hz - start)
    const data = await mixBlock(req, channels, start, n)
    const pcm = await readWave(join(folder, id + '.wav'), start, n, hz, req.signal)
    if (!pcm) throw Error('missing')
    for (let j = 0; j < data.length; j++) {
      const e = pcm[j] - data[j]
      square += e * e
      max = Math.max(max, Math.abs(e))
      if (!(j & 1) && pcm[j] !== pcm[j + 1]) stereo++
    }
    start += n
  }
  const stats = {
    max,
    rms: Math.sqrt(square / (240 * hz)),
    stereo,
    latency: m.timing.total,
    ...loud(join(folder, id + '.wav')),
    aac: loud(join(folder, id + '.mp4'))
  }
  console.log(stats)
  await save('pcm', stats)
  expect(max).toBeLessThan(2 / 8388608)
  expect(stereo).toBeGreaterThan(100000)
}, 180000)
test('compare voice chains', async () => {
  const id = 'BARA_VOICE_ENHANCEMENT_TEST',
    p = await project(id)
  const b = boardFor(active(p)),
    rows = []
  const input = (await readWave(
    join(dir(id), 'Exports/Voice_Original.wav'),
    0,
    10 * hz,
    hz,
    new AbortController().signal
  ))!
  for (const c of b.channels.filter((c) => c.type === 'track')) {
    const f = join(dir(id), 'Exports', c.name + '.wav')
    const x = (await readWave(f, 0, 10 * hz, hz, new AbortController().signal))!
    const v = analyze(x, hz)
    expect(Math.abs(integrated(x, hz)! - loud(f).lufs)).toBeLessThan(0.15)
    const monitor = audition(input, c.inserts, hz)
    rows.push({
      name: c.name,
      ...v,
      ...loud(f),
      noiseOnly: analyze(x.subarray(0, hz * 2), hz).rms,
      gr: Math.max(0, ...Array.from(monitor.meters.values()).map((m) => m.gr))
    })
  }
  await save('voice', rows)
  expect(rows[3].noiseOnly).toBeLessThan(rows[0].noiseOnly)
  expect(rows[4].high).toBeLessThan(rows[0].high)
}, 90000)
test('generate calibration bank', async () => {
  const folder = dir('BARA_AUDIO_FX_SIGNALS')
  await mkdir(folder, { recursive: true })
  for (const hz of sampleRates) {
    const parts = [
      ...patterns.map((k) => signal(k, hz)),
      ...tones.filter((f) => f < hz / 2).map((f) => signal('sine', hz, hz, f))
    ]
    const pcm = new Float32Array(2 * hz * parts.length)
    parts.forEach((x, i) => pcm.set(x, i * hz * 2))
    await encode(folder, 'Signals_' + hz, pcm, hz)
  }
})
test('timed WAV repeat', async () => {
  await example('BARA_AUDIO_EFFECTS_LONGFORM', () => {}, [['Timed_Master', wav, 36000]])
}, 600000)

test('16 track effect load with two returns', async () => {
  const seq = active(newProject()),
    track = seq.tracks.find((v) => v.id === 'A1')!
  const ids = Array.from({ length: 16 }, (_, i) => 'Test' + i)
  seq.tracks = ids.map((id) => ({ ...track, id }))
  let b = boardFor(seq)
  for (const id of ['wet', 'late']) b = createBus(b, id, 'return', [], id)
  for (const [i, id] of ids.entries()) {
    const c = b.channels.find((v) => v.id === id)!
    c.inserts = [
      makeFX('highPass'),
      makeFX('graphic10', { g2: 1, g5: -3 }),
      makeFX('compressor'),
      makeFX('limiter')
    ]
    if (i % 4 === 0) c.inserts.unshift(makeFX('reduce'))
    c.sends = ['wet', 'late'].map((target, slot) => ({
      id: id + target,
      slot,
      target,
      mode: 'post' as const,
      gainDb: -20,
      pan: 0,
      enabled: true,
      muted: false
    }))
  }
  b.channels.find((v) => v.id === 'MASTER')!.inserts = [makeFX('limiter')]
  b.channels.find((v) => v.id === 'wet')!.inserts = [makeFX('room', {}, 100)]
  b.channels.find((v) => v.id === 'late')!.inserts = [makeFX('stereoDelay', {}, 100)]
  const n = hz / 5,
    engine = new MixerEngine(b, hz)
  const data = signal('speech', hz, n).map((x) => x * 0.1)
  let peak = 0,
    rss = 0
  const t = performance.now(),
    cpu = process.cpuUsage()
  for (let i = 0; i < 50; i++) {
    const y = engine.process(new Map(ids.map((id) => [id, { data: data.slice(), mono: false }])), i * n, n)
    for (const v of y) peak = Math.max(peak, Math.abs(v))
    rss = Math.max(rss, process.memoryUsage.rss())
  }
  const ms = performance.now() - t,
    usage = process.cpuUsage(cpu)
  const stats = {
    ms,
    cpuOneCorePct: (usage.user + usage.system) / 10 / ms,
    peakRssMiB: rss / 1048576,
    latency: engine.timing.total,
    peak
  }
  console.log(stats)
  await save('load16', stats)
  expect(peak).toBeGreaterThan(0.01)
  expect(peak).toBeLessThanOrEqual(0.892)
}, 120000)
test('stateful seek matches stationary FFT, delay and limiter grid', () => {
  const board = boardFor(active(newProject()))
  const a = board.channels.find((c) => c.id === 'A1')!
  a.inserts = [
    makeFX('reduce', { fft: 2, adaptive: 0, temporal: 15 }),
    makeFX('stereoDelay', { time: 15, right: 25, feedback: 20 }),
    makeFX('limiter')
  ]
  const m = new MixerEngine(board, hz),
    seek = hz * 3 + 123,
    count = hz / 2
  const x = signal('white', hz, seek + count + m.timing.total).map((v) => v * 0.2)
  const block = (start: number, n: number) =>
    m.process(new Map([['A1', { data: x.slice(2 * start, 2 * (start + n)), mono: false }]]), start, n)
  const original = block(0, x.length / 2).subarray(2 * (seek + m.timing.total))
  const start = m.warmStart(seek)
  expect(start).toBeGreaterThan(0)
  block(start, seek + m.timing.total - start)
  const y = block(seek + m.timing.total, count)
  const diff = y.reduce((e, v, i) => Math.max(e, Math.abs(v - original[i])), 0)
  console.log('seek max error', diff)
  expect(diff).toBeLessThan(1e-5)
})
