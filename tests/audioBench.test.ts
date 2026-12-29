import { test, expect } from 'vitest'
import { readFile, writeFile, mkdir, stat, readdir } from 'node:fs/promises'
import { cpus } from 'node:os'
import { resolve, join } from 'node:path'
import { WaveformCache, fingerprint } from '../src/main/audio/waveform'
import { BufferPool, mixBlock, type Channel } from '../src/main/audio/mix'
import { defaults } from '../src/shared/time/model'
import { decode as pcm } from '../src/main/time/audio'
import { decode } from '../src/main/services/files'
import { probe } from '../src/main/engine/probe'
import { active, initialTransform, newProject, mediaSchema } from '../src/shared/project'
import { isSound, type Clip } from '../src/shared/audio/model'
import { createAudioEditPlan, applyAudioEditPlan } from '../src/shared/audio/plan'
import { validate } from '../src/renderer/src/history/content'
import { measure, bins } from '../src/shared/audio/wave'
const root = resolve('test-output/audio-fixtures'),
  base = resolve('test-output/BARA_AUDIO_ENGINE_DEMO')
const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe'),
  fp = ff.replace('ffmpeg.exe', 'ffprobe.exe')
const file = (name: string) => join(root, name + '.wav')
const out = resolve('verification/audio'),
  hz = 48000
const signal = new AbortController().signal
test('Decoded channels, formats, streams and samples', async () => {
  const formats = []
  for (const name of (await readdir(root)).filter((f) => /^(Format\.|시험 |dual|impulse)/.test(f))) {
    const path = join(root, name),
      p = await probe(fp, path)
    for (const s of p.streams.filter((x) => x.type === 'audio')) {
      const x = await pcm({ ff, path, hz, signal, stream: s.index }, 0, hz)
      const stats = measure(bins(x, 256))
      expect(stats.peak).toBeGreaterThan(0.001)
      if (name === 'impulse.wav') expect(x.findIndex((v) => Math.abs(v) > 0.1)).toBe(12345 * 2)
      if (name === 'dual.mkv') expect(s.language === 'kor' ? stats.right : stats.left).toBe(0)
      formats.push({
        name,
        sample: s.sample,
        stream: s.index,
        channels: s.channels,
        codec: s.codec,
        peak: stats.peak
      })
    }
  }
  await writeFile(join(out, 'formats.json'), JSON.stringify(formats, null, 2))
  expect(formats.length).toBeGreaterThan(36)
}, 180000)
test('Schedule mix against exported WAVs and realigned stems', async () => {
  const p = decode(await readFile(join(base, 'BARA_AUDIO_ENGINE_DEMO.barastudio'), 'utf8')),
    s = active(p),
    list: Channel[] = []
  const req = { ff, hz, signal, clock: p.settings, pool: new BufferPool() }
  for (const t of s.tracks)
    for (const c of t.clips.filter(isSound)) {
      const a = p.mediaAssets.find((x) => x.id === c.assetId)!
      list.push({
        track: t,
        clip: c,
        source: { path: a.absolutePath, stream: 0, mono: a.metadata.channels === 1 }
      })
    }
  const stems = ['Narration', 'Background_Music', 'Sound_Effects', 'Ambient_Sound'].map((n, i) => {
    const track = { ...s.tracks[i + 4], volume: 0, pan: 0 }
    const c: Clip = {
      ...list[0].clip,
      startFrame: 0,
      durationFrames: 1800,
      sourceSeconds: { start: 0, end: 60 },
      audio: { gainDb: 0, muted: false, pan: 0 }
    }
    return { clip: c, track, source: { path: join(base, 'Exports', n + '.wav'), stream: 0, mono: false } }
  })
  const rows = []
  for (const start of [0, 5 * hz, 1234567, 31 * hz, 32 * hz, 35 * hz, 45 * hz, 50 * hz, 59 * hz]) {
    const result = await mixBlock(req, list, start, 24000),
      sum = await mixBlock(req, stems, start, 24000)
    const master = await pcm(
      { ff, path: join(base, 'Exports/Master_Mix.wav'), hz, stream: 0, signal },
      start,
      24000
    )
    let error = 0,
      errSum = 0
    for (let i = 0; i < result.length; i++) {
      error = Math.max(error, Math.abs(result[i] - master[i]))
      errSum = Math.max(errSum, Math.abs(master[i] - sum[i]))
    }
    rows.push({ start, error, errSum })
    expect(error).toBeLessThan(0.000002)
    expect(errSum).toBeLessThan(0.000002)
  }
  await writeFile(join(out, 'monitor.json'), JSON.stringify(rows))
}, 180000)
test('Monitor taps, pitch-preserving block boundary, reverse and malformed PCM', async () => {
  const p = decode(await readFile(join(base, 'BARA_AUDIO_ENGINE_DEMO.barastudio'), 'utf8')),
    track = active(p).tracks.find((t) => t.id === 'A2')!
  const clip: Clip = {
    ...track.clips.filter(isSound)[0],
    sourceSeconds: { start: 8, end: 16 },
    startFrame: 0,
    durationFrames: 240,
    sourceInFrame: 240,
    sourceOutFrame: 480,
    audio: { pan: 0, gainDb: 0, muted: false },
    remap: defaults(240)
  }
  const source = { path: join(base, 'Media/Music.wav'), stream: 0, mono: false }
  const pool = new BufferPool()
  const selected = { id: clip.id, pre: new Float32Array(4800 * 2) }
  const req = { pool, ff, signal, hz, clock: p.settings, selected }
  const boundary = Math.round((4 * hz) / 576) * 576
  const run = (c: Clip) =>
    mixBlock(req, [{ clip: c, track: { ...track, volume: -6 }, source }], boundary - 2400, 4800, () => {})
  const rows = []
  for (const audio of ['pitch', 'varispeed', 'mute'] as const) {
    for (const reverse of [true, false]) {
      selected.pre.fill(0)
      const x = await run({ ...clip, remap: { ...defaults(240), reverse, audio } })
      const values = [0, 2000, 2400, 2800, 4400].map(
        (a) => measure(bins(x.subarray(a * 2, (a + 400) * 2), 400)).rms
      )
      if (audio === 'mute') expect(Math.max(...values)).toBe(0)
      else {
        expect(Math.min(...values)).toBeGreaterThan(0.003)
        expect(measure(bins(selected.pre, 4800)).peak * 10 ** (-6 / 20)).toBeCloseTo(
          measure(bins(x, 4800)).peak,
          6
        )
      }
      rows.push({ audio, reverse, values })
    }
  }
  await expect(pcm({ ff, signal, hz, path: source.path, stream: 0, speed: 0 }, 0, 1)).rejects.toThrow()
  await expect(pcm({ ff, signal, hz, path: source.path, stream: 0 }, 0, 0)).rejects.toThrow()
  await writeFile(join(out, 'boundary.json'), JSON.stringify(rows))
}, 90000)
test('Performance, cache, cancellation and batch', async () => {
  await mkdir(out, { recursive: true })
  const pool = new BufferPool(),
    cache = new WaveformCache(resolve('.tools/audio-cache'), pool)
  const usage = process.cpuUsage(),
    start = performance.now(),
    ram = process.memoryUsage().rss
  const path = file('Hour'),
    key = await fingerprint(path),
    a = { ff, path, stream: 0, key, mono: true, hz: 16000 }
  const ctrl = new AbortController()
  const cancel = cache.info(a, ctrl.signal, 'rebuild')
  setTimeout(() => ctrl.abort(), 100)
  await expect(cancel).rejects.toThrow()
  const cold = await cache.info(a, signal, 'rebuild'),
    warm = await cache.info(a, signal, 'generate')
  expect(warm.hit).toBe(true)
  expect((await stat(path)).size).toBeGreaterThan(100000000)
  const tile = await cache.tile(a, signal, 16000 * 3590, 4096, 12)
  expect(tile[0]).toBeCloseTo(-0.5, 3)
  const release = await cache.info(a, signal, 'clear')
  expect(release.bytes).toBe(0)
  expect(await fingerprint(path)).toBe(key)
  const q = newProject(),
    s = active(q)
  const names = ['speech', 'left', 'right', 'white', 'pink', 'tone', 'sweep', 'impulse', 'clock', 'effect']
  const list: Channel[] = []
  s.tracks = names.map((name, i) => {
    const t = { ...s.tracks[4], name, id: 'T' + i }
    q.mediaAssets.push(
      mediaSchema.parse({
        id: name,
        originalName: name + '.wav',
        name,
        bytes: 44,
        type: 'audio',
        folderId: null,
        absolutePath: file(name),
        relativePath: name + '.wav',
        modifiedAt: new Date().toISOString()
      })
    )
    for (let j = 0; j < 50; j++) {
      const c: Clip = {
        id: name + j,
        assetId: name,
        trackId: t.id,
        name,
        type: 'audio',
        startFrame: j * 60,
        durationFrames: 60,
        sourceInFrame: 0,
        sourceOutFrame: 60,
        enabled: true,
        transform: initialTransform,
        effects: [],
        keyframes: [],
        audio: { pan: 0, gainDb: -20, muted: false }
      }
      list.push({ clip: c, track: t, source: { path: file(name), stream: 0, mono: false } })
    }
    return { ...t, clips: list.filter((x) => x.track.id === t.id).map((v) => v.clip) }
  })
  const tick = performance.now()
  const plan = createAudioEditPlan(
    q,
    1,
    list.map((x) => ({ clipId: x.clip.id, gainDb: -16, fadeIn: 240, fadeOut: 240 }))
  )
  const next = applyAudioEditPlan(q, 1, plan)
  validate(next)
  expect(plan.targetClipIds.length).toBe(500)
  const batch = performance.now() - tick
  const req = { ff, signal, hz, pool, clock: q.settings }
  const rows = []
  for (const offset of [0, 48000, 12345, 100000, 1800000, 4620000, 0]) {
    const before = performance.now()
    const x = await mixBlock(req, list, offset, 24000)
    rows.push({ offset, ms: performance.now() - before, rss: process.memoryUsage().rss })
    expect(measure(bins(x, 256)).peak).toBeGreaterThan(0.001)
  }
  const elapsed = performance.now() - start,
    cpu = process.cpuUsage(usage),
    cpuPct = (cpu.user + cpu.system) / (elapsed * 10 * cpus().length)
  const metrics = {
    cold,
    warm,
    release,
    batch,
    rows,
    elapsed,
    cpu,
    cpuPct,
    ram,
    rss: process.memoryUsage().rss,
    peak: process.resourceUsage().maxRSS,
    read: pool.reads,
    hits: pool.hits,
    bytes: pool.bytes
  }
  console.log('AUDIOPERF', metrics)
  await writeFile(
    join(out, process.env.BARA_BASELINE ? 'before.json' : 'after.json'),
    JSON.stringify(metrics, null, 2)
  )
  pool.clear()
  expect(pool.bytes).toBe(0)
}, 180000)

test('Bulk waveform generation and fresh cache reader', async () => {
  const sources: { ff: string; path: string; hz: number; stream: number; key: string; mono: boolean }[] = []
  const dir = resolve('.tools/audio-bulk'),
    names = (await readdir(root)).filter((x) => x.endsWith('.wav') && x !== 'Hour.wav')
  const cache = new WaveformCache(dir, new BufferPool())
  for (const n of names) {
    const path = join(root, n)
    const audio = (await probe(fp, path)).streams.find((v) => v.type === 'audio')!
    sources.push({
      ff,
      path,
      hz: audio.sample!,
      stream: audio.index,
      key: await fingerprint(path),
      mono: audio.channels === 1
    })
  }
  const started = performance.now()
  let bytes = 0
  for (let i = 0; i < sources.length; i += 4) {
    const result = await Promise.all(sources.slice(i, i + 4).map((a) => cache.info(a, signal, 'rebuild')))
    for (const r of result) {
      expect(r.bytes).toBeGreaterThan(16)
      bytes += r.bytes
    }
  }
  const cold = performance.now() - started,
    reader = new WaveformCache(dir, new BufferPool()),
    start = performance.now()
  for (const a of sources) {
    const r = await reader.info(a, signal, 'generate')
    expect(r.hit).toBe(true)
    const tile = await reader.tile(a, signal, 0, 256, 1024)
    expect(tile.every(Number.isFinite)).toBe(true)
  }
  const warm = performance.now() - start
  for (const a of sources) await reader.clear(a)
  await writeFile(join(out, 'bulk.json'), JSON.stringify({ cold, warm, count: sources.length, bytes }))
  expect(sources.length).toBeGreaterThanOrEqual(30)
}, 180000)
