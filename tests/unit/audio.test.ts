import { test, expect } from 'vitest'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { active, newProject, initialTransform, projectSchema } from '../../src/shared/project'
import {
  bounds,
  frameToSample,
  sampleToFrame,
  audioTimeToSample,
  sampleToAudioTime,
  synchronizeAudioVideo,
  scheduleAudioPlayback,
  audioPosition
} from '../../src/shared/audio/clock'
import {
  clamp,
  dbToGain,
  gainToDb,
  envelope,
  fadeCurve,
  zeroCrossing,
  normalized,
  processor,
  panGains,
  amplitude
} from '../../src/shared/audio/dsp'
import {
  allowedOverlap,
  split,
  trim,
  move,
  cutRanges,
  setFade,
  crossfade,
  removeCrossfade,
  rangeGain,
  edit
} from '../../src/shared/audio/edit'
import { type Clip, type Point, fades, interpolations, channels } from '../../src/shared/audio/model'
import {
  bins,
  combine,
  measure,
  resolution,
  detectSilence,
  silenceDefaults
} from '../../src/shared/audio/wave'
import {
  createAudioEditPlan,
  validateAudioEditPlan,
  applyAudioEditPlan,
  serializeAudioEditPlan,
  cancelAudioEditPlan,
  regenerateAudioEditPlan
} from '../../src/shared/audio/plan'
import { defaults } from '../../src/shared/time/model'
import { BufferPool, mixBlock } from '../../src/main/audio/mix'
import { WaveformCache } from '../../src/main/audio/waveform'
import { request } from '../../src/shared/audio/ipc'
import { plan } from '../../src/main/render/plan'
import { snapshotForRender } from '../../src/shared/render'
import { mediaSchema } from '../../src/shared/project'
import { verifyLane } from '../../src/renderer/src/timeline/ranges'
import { validate } from '../../src/renderer/src/history/content'
import { makeCue, emptyBook } from '../../src/shared/subtitles/model'
const p = newProject(),
  k = p.settings,
  hz = 48000,
  t = active(p).tracks[4]
const c: Clip = {
  id: 'one',
  type: 'audio',
  assetId: 'src',
  name: 'voice',
  trackId: t.id,
  enabled: true,
  transform: initialTransform,
  effects: [],
  keyframes: [],
  startFrame: 0,
  durationFrames: 60,
  sourceInFrame: 30,
  sourceOutFrame: 90,
  sourceSeconds: { start: 1, end: 3 },
  audio: { muted: false, pan: 0, gainDb: 0 }
}
const z = move({ ...c, id: 'two' }, k, 96000)
const pt = (sample: number, valueDb: number): Point => ({
  id: 'id' + sample,
  sample,
  valueDb,
  mode: 'linear'
})
function build() {
  const q = newProject(),
    seq = active(q)
  q.mediaAssets.push(
    mediaSchema.parse({
      id: 'src',
      name: 'Audio',
      originalName: 'source.wav',
      type: 'audio',
      bytes: 44,
      folderId: null,
      absolutePath: 'source.wav',
      relativePath: 'source.wav',
      modifiedAt: new Date().toISOString(),
      metadata: { duration: 4 }
    })
  )
  seq.tracks[4].clips = [structuredClone(c), structuredClone(z)]
  return q
}
for (const [num, den] of [
  [24, 1],
  [25, 1],
  [30, 1],
  [50, 1],
  [60, 1],
  [24000, 1001],
  [30000, 1001],
  [60000, 1001]
])
  test('Audio clock absolute ' + num + '/' + den, () => {
    for (const n of [0, 1, 20, 850, 36000, 60001])
      for (const hz of [44100, 48000, 96000]) {
        const index = frameToSample(n, { num, den }, hz)
        expect(index).toBe(Math.round(((n * den) / num) * hz))
        expect(Math.round(sampleToFrame(index, { num, den }, hz))).toBe(n)
      }
  })
test('Sequence sample clock, negative time, schedule and device cursor', () => {
  expect(frameToSample(1, k.frameRate, hz)).toBe(1600)
  expect(audioTimeToSample(-1, hz)).toBe(0)
  expect(audioTimeToSample(sampleToAudioTime(125, hz), hz)).toBe(125)
  expect(synchronizeAudioVideo(scheduleAudioPlayback(18553, 123, hz, 1.1, 1.5), 123, hz, 1.1, 1.5)).toBe(
    18553
  )
})
test('Finite gain and silence', () => {
  expect(gainToDb(0)).toBe(-Infinity)
  expect(dbToGain(-Infinity)).toBe(0)
  expect(dbToGain(NaN)).toBe(0)
  expect(dbToGain(0)).toBe(1)
  expect(dbToGain(10000)).toBeLessThan(300)
  expect(gainToDb(dbToGain(-6))).toBeCloseTo(-6)
  expect(normalized('peak', null, null, -3)).toBeNull()
  expect(normalized('peak', -90, -90, -3)).toBeNull()
  expect(normalized('peak', -6, -6, -3)).toBe(3)
  expect(normalized('rms', -40, -6, -12)).toBe(5)
  expect(normalized('lufs', -24, -4, -16)).toBe(3)
})
test('PCM bins extremes, peak, RMS and weighted incomplete tail', () => {
  const x = new Float32Array([-1, 0.25, 0, 0.75, 0.5, -0.5, 1, -1, 0.4, 0.1])
  const a = combine(bins(x, 2), 3),
    b = bins(x, 5)
  a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6))
  expect(a[0]).toBe(-1)
  expect(a[1]).toBe(1)
  expect(measure(a).peak).toBe(1)
  expect(measure(a).rms).toBeCloseTo(Math.sqrt(x.reduce((sum, y) => sum + y * y, 0) / x.length))
  expect(measure(new Float32Array()).count).toBe(0)
  expect(() => bins(new Float32Array([NaN, 0]), 16)).toThrow()
  expect([1, 20, 200, 1000, 5000, 100000].map(resolution)).toEqual([1, 16, 64, 256, 4096, 65536])
})
test('Silence threshold, transient retention, linked channel policy', () => {
  const data = new Float32Array(hz * 6)
  expect(detectSilence(bins(data, 256), hz)).toHaveLength(1)
  data[hz * 3 + 1] = 1
  expect(detectSilence(bins(data, 256), hz)).toHaveLength(2)
  expect(detectSilence(bins(data, 256), hz, { ...silenceDefaults, channel: 'left' })).toHaveLength(1)
})
test('Zero crossing respects direction and bounded search across both channels', () => {
  const x = new Float32Array([1, 1, 0, 0, 1, 1, 0, 1, 1, 1, -0.02, -0.01])
  expect(zeroCrossing(x, 3, 2, -1)).toBe(1)
  expect(zeroCrossing(x, 3, 2, 1)).toBe(5)
  expect(zeroCrossing(x, 3, 1, 1)).toBe(3)
})
test('Split and sample trim preserve exact range even inside a frame', () => {
  const [a, b] = split(c, k, 12345)
  expect(bounds(a, k).end).toBe(12345)
  expect(bounds(b, k).start).toBe(12345)
  expect(a.sourceSeconds!.end).toBe(b.sourceSeconds!.start)
  expect(bounds(trim(c, k, 123, 124), k)).toEqual({ start: 123, end: 124, length: 1 })
  expect(verifyLane([b, a], k)).toEqual([a, b])
  expect(() => verifyLane([a, move(b, k, 12344)], k)).toThrow()
  expect(() => trim(c, k, -1, 26)).toThrow()
  expect(bounds(move(a, k, 10), k).length).toBe(12345)
})
test('Mute, lift and remove affect distinct samples', () => {
  for (const mode of ['remove', 'shorten', 'natural', 'lift', 'mute'] as const) {
    const { clips, skip } = cutRanges(c, k, [[3200, 51200]], mode, 100)
    expect(clips.at(-1)!.sourceSeconds!.start).toBeCloseTo(1 + 51200 / hz)
    expect(skip).toBe(mode === 'remove' ? 48000 : mode === 'shorten' ? 47900 : mode === 'natural' ? 28800 : 0)
    expect(clips.some((x) => x.audio.muted)).toBe(mode === 'mute')
  }
})
for (const type of fades)
  test('Fade ' + type, () => {
    expect(fadeCurve(0, { type })).toBeCloseTo(0)
    expect(fadeCurve(1, { type })).toBeCloseTo(1)
    expect(fadeCurve(0.45, { type })).toBeGreaterThan(0)
    const v = setFade(setFade(c, k, 'in', 55555, { type }), k, 'out', 95000, { type })
    expect(v.audio.fadeOut! + v.audio.fadeIn!).toBeCloseTo(2)
    const fn = amplitude(v, t, hz, 0, 96000)
    expect(fn(0)).toBe(0)
    expect(fn(95999)).toBe(0)
  })
test('Constant gain, power and protected handles', () => {
  const x = 0.37
  expect(fadeCurve(x) + fadeCurve(1 - x)).toBeCloseTo(1)
  expect(fadeCurve(x, { type: 'power' }) ** 2 + fadeCurve(1 - x, { type: 'power' }) ** 2).toBeCloseTo(1)
  const o = { samples: 12001, align: 'center', curve: { type: 'power' }, policy: 'cancel' } as const
  const [a, b] = crossfade(c, z, k, 4, o)
  expect(allowedOverlap(a, b, k)).toBe(true)
  expect(bounds(a, k).end - bounds(b, k).start).toBe(12001)
  expect(() => crossfade(c, z, k, 3, o)).toThrow()
  expect(crossfade(c, z, k, 3, { ...o, policy: 'skip' })).toHaveLength(0)
  expect(crossfade(c, z, k, 3, { ...o, policy: 'adjust' })).toHaveLength(2)
})
test('Remove aligned crossfades and restore silence positions', () => {
  for (const align of ['start', 'center', 'end'] as const) {
    const r = edit(z, k, { silences: [[230, 367]] })
    const [l1, r1] = crossfade(c, r, k, 4, {
      samples: 12001,
      align,
      curve: { type: 'power' },
      policy: 'cancel'
    })
    const [l2, r2] = removeCrossfade(l1, r1, k)
    expect(bounds(l2, k)).toEqual(bounds(c, k))
    expect(bounds(r2, k)).toEqual(bounds(z, k))
    expect(r2.audio.edit!.silences).toEqual([[230, 367]])
    expect(l2.audio.edit!.crossOut).toBeUndefined()
  }
})
test('Selected sample gain without moving adjacent samples', () => {
  const v = rangeGain(c, k, 1242, 1243, -12)
  expect([1241, 1242, 1243].map((i) => envelope(v.audio.edit?.points, i))).toEqual([0, -12, 0])
  expect(() => rangeGain(edit(c, k, { locked: true }), k, 1242, 1243, -6)).toThrow()
})
for (const mode of interpolations)
  test('Automation ' + mode, () => {
    const points = [{ ...pt(0, -24), mode }, pt(48000, 0)]
    expect(envelope(points, 0)).toBe(-24)
    expect(envelope(points, 48000)).toBe(0)
    expect(envelope(points, 24000)).toBe(
      mode === 'hold' ? -24 : mode === 'in' ? -18 : mode === 'out' ? -6 : -12
    )
  })
for (const mode of channels)
  test('Channel matrix ' + mode, () => {
    const out = new Float32Array(2),
      v = edit(c, k, { mode })
    const run = processor(v, t, hz, 0, 96000, false)
    run(new Float32Array([1, 0]), out, 0)
    expect([...out]).toEqual(
      { stereo: [1, 0], mono: [0.5, 0.5], left: [1, 1], right: [0, 0], swap: [0, 1] }[mode]
    )
    expect(() => run(new Float32Array([Infinity, 0]), out, 0)).toThrow()
  })
test('Pan balance and inverted polarity, bypass and raw', () => {
  expect(panGains(-100)).toEqual([1, 0])
  expect(panGains(100, true)[1]).toBeCloseTo(Math.SQRT2)
  const v = edit(c, k, { invert: true, points: [pt(0, -6)] })
  const dst = new Float32Array(2)
  processor(v, { ...t, volume: -6 }, hz, 0, 100, false)(new Float32Array([1, 1]), dst, 0)
  expect(dst[0]).toBeCloseTo(-dbToGain(-12))
  expect(amplitude(v, t, hz, 0, 100, { raw: true })(5)).toBe(1)
  expect(clamp(1e6)).toBe(1)
})
test('Time mapping reverse, speed, freeze and audio policy', () => {
  expect(audioPosition(c, k, 4800).time).toBeCloseTo(1.1)
  expect(audioPosition({ ...c, remap: { ...defaults(60), reverse: true } }, k, 4800).time).toBeCloseTo(2.9)
  expect(audioPosition({ ...c, holdSeconds: 1 }, k, 1).silent).toBe(true)
  expect(audioPosition({ ...c, playbackRate: 2 }, k, 4800).time).toBeCloseTo(1.2)
})
test('Plan validation, serialization, cancellation, history safety and linked captions', () => {
  const q = build(),
    seq = active(q)
  const b = (seq.captions = emptyBook(seq)),
    row = b.tracks[0]
  row.cues = [
    { ...makeCue(row.id, 'Auto', 75, 85, 'Estimated'), audioId: z.id },
    { ...makeCue(row.id, 'User', 98, 106), audioId: z.id }
  ]
  const plan = createAudioEditPlan(q, 2, [
    { clipId: c.id, cut: { mode: 'remove', ranges: [[4800, 20800]], keep: 0 } }
  ])
  const raw = JSON.parse(serializeAudioEditPlan(plan))
  expect(() => validateAudioEditPlan(q, 3, raw)).toThrow('stale')
  const v = applyAudioEditPlan(q, 2, raw)
  expect(active(v).captions!.tracks[0].cues.map((c) => c.startFrame)).toEqual([65, 98])
  validate(v)
  expect(regenerateAudioEditPlan(q, 5, raw).sourceRevision).toBe(5)
  expect(cancelAudioEditPlan()).toBeNull()
  expect(seq.tracks[4].clips).toHaveLength(2)
  expect(projectSchema.safeParse(v).success).toBe(true)
})
test('Role defaults, export range and empty stem', () => {
  const q = build()
  expect(
    active(q)
      .tracks.slice(4)
      .map((t) => t.role)
  ).toEqual(['narration', 'music', 'soundEffects', 'ambience'])
  const p = plan(
    snapshotForRender({
      project: q,
      range: { start: 1, end: 59 },
      output: { audio: 'pcm_s24le', format: 'wav' },
      tracks: ['A4']
    })
  )
  expect(p.samples).toBe(92800)
  expect(p.audio).toHaveLength(0)
  expect(p.warnings).toContain('silence')
})
test('Cache is bounded, rejects invalid files and cancels', async () => {
  const pool = new BufferPool(16),
    stop = new AbortController(),
    signal = stop.signal
  let n = 0
  const make = async () => new Float32Array([++n, 0, 0])
  await pool.get('a', make, signal)
  await pool.get('a', make, signal)
  await pool.get('b', make, signal)
  expect(pool.hits).toBe(1)
  expect(pool.bytes).toBe(12)
  const wc = new WaveformCache(await mkdtemp(join(tmpdir(), 'bara-wave-')), pool)
  const input = {
    ff: 'invalid-missing-bara-executable.exe',
    stream: 0,
    path: 'missing.wav',
    key: 'x',
    hz,
    mono: false
  }
  await expect(wc.info(input, signal, 'generate')).rejects.toThrow()
  stop.abort()
  await expect(pool.get('c', make, signal)).rejects.toThrow()
  expect(request.safeParse({ op: 'tile', size: -1, count: Infinity }).success).toBe(false)
  expect(
    await mixBlock({ pool, hz, clock: k, signal: new AbortController().signal, ff: '' }, [], 10, 20)
  ).toEqual(new Float32Array(40))
})
