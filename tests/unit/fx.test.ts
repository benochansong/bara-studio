import { expect, test } from 'vitest'
import { active, newProject, projectSchema, initialTransform } from '../../src/shared/project'
import { advanced, filters, slopes, fftSizes } from '../../src/shared/fx/registry'
import { groups, preset } from '../../src/shared/fx/presets'
import {
  makeFX as fx,
  removeBandLanes,
  latency,
  tail,
  bell,
  effectPath,
  delayMs
} from '../../src/shared/fx/model'
import { audition, Effects } from '../../src/shared/fx/engine'
import { response, design } from '../../src/shared/fx/filters'
import { spectrum, capture } from '../../src/shared/fx/fft'
import { reduction, amp, db } from '../../src/shared/fx/dynamics'
import { effect, rack, type Effect } from '../../src/shared/mixer/schema'
import { boardFor, createBus } from '../../src/shared/mixer/board'
import { MixerEngine } from '../../src/shared/mixer/engine'
import { dot } from '../../src/shared/mixer/automation'
import {
  applyAudioEffectPlan,
  createAudioEffectPlan,
  previewAudioEffectPlan,
  regenerateAudioEffectPlan,
  serializeAudioEffectPlan
} from '../../src/shared/fx/plan'
import { analyze, enhance } from '../../src/shared/fx/voice'
import { signal, tones, sampleRates, patterns } from '../fixtures/signals'
const hz = 48000
const run = (x: Float32Array, f: Effect, rate = hz) => audition(x, [f], rate).data
const max = (x: Float32Array) => x.reduce((a, v) => Math.max(a, Math.abs(v)), 0)
const rms = (x: Float32Array) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length)
const error = (x: Float32Array, y: Float32Array) => max(x.map((v, i) => v - y[i]))
for (const rate of sampleRates) {
  test('synthetic signals and frequency limits ' + rate, () => {
    for (const k of patterns) expect(signal(k, rate).every(Number.isFinite)).toBe(true)
    for (const f of tones.filter((f) => f < rate / 2)) {
      const x = signal('sine', rate, rate, f)
      expect(rms(x)).toBeCloseTo(0.5 / Math.SQRT2, 5)
      for (const t of ['parametric', 'graphic10', 'graphic31'] as const)
        expect(error(x, run(x, fx(t), rate))).toBe(0)
    }
  })
}
for (const k of advanced)
  test('streaming DSP · ' + k, () => {
    const f = effect.parse(fx(k))
    expect(run(new Float32Array(0), f).length).toBe(0)
    for (const hz of sampleRates) {
      expect(max(run(new Float32Array(130), f, hz))).toBe(0)
      const x = signal('stereo', hz, 2301)
      expect(error(x, run(x, { ...f, bypass: true }, hz))).toBe(0)
      expect(error(x, run(x, { ...f, wet: 0 }, hz))).toBe(0)
      const expected = run(x, f, hz)
      expect(expected.every(Number.isFinite)).toBe(true)
      const e = new Effects(),
        pcm = new Float32Array(x.length + latency(f, hz) * 2)
      pcm.set(x)
      for (let i = 0; i < pcm.length; i += 386) e.process(pcm.subarray(i, i + 386), f, hz, i / 2)
      expect(error(expected, pcm.subarray(2 * latency(f, hz)))).toBeLessThan(2e-6)
    }
  })
for (const [i, list] of groups.entries())
  test('preset recipes ' + i, () => {
    const x = signal('speech', hz, 5000)
    const unique = new Set<string>()
    for (let j = 0; j < list.length; j++) {
      const effects = rack.parse(preset(i, j))
      unique.add(JSON.stringify(effects.map((f) => ({ ...f, id: '', presetId: '' }))))
      const out = audition(x, effects, hz).data
      expect(out.every(Number.isFinite)).toBe(true)
    }
    expect(unique.size).toBe(list.length)
  })
test('reject malformed parameters, profile and unsafe IR', () => {
  const v = fx('compressor')
  for (const bad of [-1, NaN, Infinity, 0, 31])
    expect(effect.safeParse({ ...v, params: { ...v.params, ratio: bad } }).success).toBe(false)
  expect(effect.safeParse({ ...fx('convolution'), ir: { path: 'user' } }).success).toBe(false)
  expect(effect.safeParse({ ...fx('reduce'), profile: { power: [0] } }).success).toBe(false)
  expect(() => analyze(new Float32Array([NaN, 1]), hz)).toThrow()
})
for (const type of filters)
  test('response matches PCM · ' + type, () => {
    const f = { ...fx('parametric'), bands: [bell(1000, 6, 1, type)] }
    for (const tone of [250, 1000, 3000]) {
      const input = signal('sine', hz, hz / 2, tone)
      const measured = db(rms(run(input, f).subarray(19200)) / rms(input.subarray(19200)))
      const graph = response(design(f, hz), hz, tone)
      if (type === 'notch' && tone === 1000) expect(measured).toBeLessThan(-100)
      else expect(measured).toBeCloseTo(graph, 3)
      if (type === 'bell' && tone === 1000) expect(measured).toBeCloseTo(6, 4)
    }
  })
test('HP/LP all slopes and graphic bands', () => {
  slopes.forEach((_, slope) => {
    for (const k of ['highPass', 'lowPass'] as const) {
      const bank = design(fx(k, { frequency: 1000, slope }), hz)
      expect(response(bank, hz, k === 'highPass' ? 100 : 10000)).toBeLessThan(-18)
    }
  })
  expect(response(design(fx('graphic31', { g17: 6 }), hz), hz, 1000)).toBeCloseTo(6)
  expect(design(fx('graphic31', { g30: 6 }), 16000)).toHaveLength(26)
})
test('compressor knee, attack release and makeup', () => {
  const step = signal('step', hz)
  const f = fx('compressor', { threshold: -18, knee: 0 })
  expect(error(step, run(step, fx('compressor', { ratio: 1 })))).toBe(0)
  const x = run(step, f)
  expect(x[15000]).toBe(step[15000])
  expect(x[32000]).toBeGreaterThan(x[43000])
  expect(x[65000]).toBeLessThan(x[95000])
  expect(db(x[60000])).toBeCloseTo(-18 + (db(0.7) + 18) / 3, 3)
  expect(run(step, fx('compressor', { makeup: 6 }))[0]).toBeCloseTo(0.01 * amp(6), 5)
  for (const v of [-21, -15])
    expect(
      Math.abs(
        reduction(v - 0.001, fx('compressor').params!) - reduction(v + 0.001, fx('compressor').params!)
      )
    ).toBeLessThan(0.002)
})
test('linked limiter threshold and latency', () => {
  const f = fx('limiter', { ceiling: -6, threshold: -12, lookahead: 5 })
  const x = new Float32Array(1000)
  x[30] = 1
  x[31] = 0.25
  new Effects().process(x, f, hz, 0)
  expect(x.findIndex((v) => v !== 0)).toBe(510)
  expect(max(x)).toBeCloseTo(amp(-6), 6)
  expect(x[511] / x[510]).toBeCloseTo(0.25)
})
test('gate, downward expander, de-esser, plosive and impulse', () => {
  const x = signal('step', hz)
  const g = run(x, fx('gate', { sidechain: 0, threshold: -22, hold: 5, release: 20 }))
  expect(g[30000]).toBeLessThan(0.002)
  expect(g[55000]).toBeCloseTo(0.7, 3)
  expect(g[95000]).toBeLessThan(0.01)
  const e = run(x, fx('expander', { sidechain: 0, threshold: -22, release: 20 }))
  expect(e[30000]).toBeGreaterThan(g[30000])
  expect(e[30000]).toBeLessThan(0.01)
  const burst = signal('burst', hz)
  expect(rms(run(burst, fx('deEsser')))).toBeLessThan(rms(burst) * 0.8)
  const bottom = signal('50 Hz', hz)
  expect(rms(run(bottom, fx('dePop')))).toBeLessThan(rms(bottom) * 0.5)
  expect(max(run(signal('click', hz), fx('deClick')))).toBeLessThan(0.11)
})
for (const frequency of [50, 60])
  test('mains rejection ' + frequency, () => {
    const x = signal('sine', hz, hz, frequency)
    expect(analyze(x, hz).hum).toBe(frequency)
    const y = run(x, fx('deHum', { frequency }))
    expect(db(rms(y.subarray(60000)) / rms(x.subarray(60000)))).toBeLessThan(-27)
  })
for (const [fft, n] of fftSizes.entries())
  test('FFT calibrated ' + n, () => {
    const x = signal('sine', hz, n, (32 * hz) / n)
    for (let i = 0; i < 5; i++) expect(spectrum(x, n, i)[32]).toBeCloseTo(db(0.5), 3)
    if (fft >= 5) return
    const input = signal('white', hz)
    const f = { ...fx('reduce', { fft, reduction: 0 }), profile: capture(input, hz, n) }
    expect(error(input, run(input, f))).toBeLessThan(1e-6)
    expect(rms(run(input, { ...f, params: { ...f.params, reduction: 12 } }))).toBeLessThan(0.75 * rms(input))
  })

test('stereo delay, sync, feedback, reverb decay, convolution latency', () => {
  const x = signal('impulse', hz)
  const f = fx('stereoDelay', { time: 100, right: 150, feedback: 50 }, 100)
  const y = run(x, f)
  expect(y.findIndex((v) => v !== 0)).toBe(2 * (17 + 4800))
  expect(y[2 * (17 + 7200) + 1]).toBeGreaterThan(0.2)
  expect(y[2 * (17 + 9600)]).toBeLessThan(y[2 * (17 + 4800)])
  expect(delayMs({ ...f.params, sync: 3, bpm: 120, rhythm: 1 })).toBe(750)
  expect(run(x, { ...f, wet: 50 })[34]).toBe(0.25)
  const room = fx('room', { decay: 0.5 }, 100)
  const out = run(x, room)
  expect(tail(room, hz)).toBeGreaterThan(24000)
  expect(max(out.subarray(10000, 20000))).toBeGreaterThan(max(out.subarray(64000)))
  const ir = { name: 'ref', hz, data: [1, 0.5, 0, -0.25] }
  const conv = run(x, { ...fx('convolution', { normalize: 0 }, 100), ir })
  expect(conv[34]).toBe(0.5)
  expect(conv[40]).toBe(-0.125)
})
test('align parallel effects through returns, submix and master', () => {
  let b = createBus(boardFor(active(newProject())), 'Wet', 'return', [], 'R1')
  b = createBus(b, 'Music', 'submix', ['A1'], 'S')
  const find = (id: string) => b.channels.find((x) => x.id === id)!
  find('A1').sends.push({
    id: 's',
    slot: 0,
    target: 'R1',
    mode: 'post',
    gainDb: 0,
    pan: 0,
    enabled: true,
    muted: false
  })
  find('R1').inserts = [fx('reduce', { reduction: 0 })]
  find('S').inserts = [fx('limiter', { lookahead: 2 })]
  find('MASTER').inserts = [fx('limiter', { lookahead: 3 })]
  const m = new MixerEngine(b, hz)
  expect(m.timing.total).toBe(1024 + 144)
  const v = signal('impulse', hz, 4800).map((x) => x * 0.25)
  const y = m.process(new Map([['A1', { data: v, mono: true }]]), 0, 4800)
  expect(y.findIndex((v) => Math.abs(v) > 0.001)).toBe((17 + 1168) * 2)
  expect(max(y)).toBeCloseTo(0.25, 6)
})
test('voice plan · stale revision, regeneration, 100 tracks, one transaction', () => {
  const project = newProject(),
    s = active(project)
  const ref = s.tracks.find((t) => t.id === 'A1')!
  const ids = Array.from({ length: 100 }, (_, i) => 'track-' + i)
  s.tracks.push(...ids.map((id) => ({ ...ref, id })))
  const analysis = analyze(signal('speech', hz), hz)
  const effects = enhance(analysis)
  const p = createAudioEffectPlan(s, 0, {
    clipIds: [],
    channelIds: ids,
    name: 'test',
    hz,
    effects,
    policy: 'preserve',
    analysis
  })
  const before = JSON.stringify(s)
  const out = previewAudioEffectPlan(p, s, 0)
  expect(JSON.stringify(s)).toBe(before)
  expect(boardFor(out).channels.filter((c) => c.inserts.length)).toHaveLength(100)
  expect(() => applyAudioEffectPlan(p, s, 1)).toThrow('stale')
  const seq = applyAudioEffectPlan(regenerateAudioEffectPlan(p, s, 1), s, 1)
  expect(projectSchema.safeParse({ ...project, sequences: [seq] }).success).toBe(true)
  expect(JSON.parse(serializeAudioEffectPlan(p)).targetChannelIds.length).toBe(100)
})
test('automation lands at same time across block sizes', () => {
  const f = fx('highPass', { frequency: 100 }),
    x = signal('sine', hz, hz, 440)
  const lanes = [{ hz, path: effectPath(f.id, 'frequency'), points: [dot(0, 100), dot(hz, 4500)] }]
  const y = audition(x, [f], hz, 0, lanes).data
  expect(rms(y.subarray(0, 1000))).toBeGreaterThan(10 * rms(y.subarray(-1000)))
  const engine = new Effects(),
    z = x.slice()
  for (let j = 0; j < z.length; j += 762) engine.process(z.subarray(j, j + 762), f, hz, j / 2, lanes)
  expect(error(y, z)).toBeLessThan(0.00001)
})

test('IPC copies preserve convolution history across 193-frame blocks', () => {
  const engine = new Effects(),
    x = signal('impulse', hz, 4096)
  const data = Array.from({ length: 1200 }, (_, i) => (i === 0 ? 1 : i === 1010 ? -0.75 : 0))
  const f = { ...fx('convolution', { normalize: 0 }, 100), ir: { name: 'ref', hz, data } }
  for (let i = 0; i < x.length; i += 386)
    engine.process(x.subarray(i, i + 386), structuredClone(f), hz, i / 2)
  expect(x[2 * (17 + 512)]).toBeCloseTo(0.5, 6)
  expect(x[2 * (17 + 512 + 1010)]).toBeCloseTo(-0.375, 6)
})
test('processor resets on sample rate changes and contains non-finite samples', () => {
  const engine = new Effects(),
    f = fx('stereoDelay', { time: 1, right: 1 }, 100)
  engine.process(signal('impulse', 16000, 25), f, 16000, 0)
  const blank = new Float32Array(2048)
  blank.set([NaN, Infinity, -Infinity])
  engine.process(blank, f, hz, 0)
  expect(max(blank)).toBe(0)
  expect(() => engine.process(new Float32Array(3), f, hz, 1024)).toThrow('stereo')
})
test('compressor anticipation and inter-sample detection maintain position', () => {
  for (const f of [
    { ...fx('compressor'), anticipationMs: 5 },
    { ...fx('limiter'), truePeak: true }
  ]) {
    const x = signal('impulse', hz, 4096)
    const y = run(x, f)
    expect(y.findIndex((v) => Math.abs(v) > 0.01)).toBe(34)
    new Effects().process(x, f, hz, 0)
    expect(x.findIndex((v) => Math.abs(v) > 0.01)).toBe(34 + 2 * (f.type === 'compressor' ? 240 : 176))
  }
  const x = Float32Array.from(
    { length: 8192 },
    (_, i) => 1.15 * Math.sin(Math.PI / 4 + (Math.PI / 2) * (i >> 1))
  )
  expect(max(run(x, { ...fx('limiter'), truePeak: true }).subarray(1024))).toBeLessThan(
    0.8 * max(run(x, fx('limiter')))
  )
})
test('100 clips apply together and a locked track rejects the plan', () => {
  const s = active(newProject()),
    track = s.tracks.find((t) => t.id === 'A1')!
  const ids = Array.from({ length: 100 }, (_, i) => 'clip' + i)
  track.clips = ids.map((id, i) => ({
    id,
    type: 'audio' as const,
    trackId: track.id,
    name: id,
    assetId: 'src',
    enabled: true,
    transform: initialTransform,
    effects: [],
    keyframes: [],
    startFrame: i * 60,
    durationFrames: 60,
    sourceInFrame: 0,
    sourceOutFrame: 60,
    sourceSeconds: { start: 0, end: 2 },
    audio: { muted: false, pan: 0, gainDb: 0, rack: [fx('highPass')] }
  }))
  const req = {
    clipIds: ids,
    channelIds: [],
    effects: [fx('limiter')],
    name: 'limit',
    hz,
    policy: 'preserve' as const
  }
  const p = createAudioEffectPlan(s, 0, req)
  const next = applyAudioEffectPlan(p, s, 0).tracks.find((t) => t.id === track.id)!
  expect(new Set(next.clips.map((c) => c.type === 'audio' && c.audio.rack?.[1].id)).size).toBe(100)
  expect(track.clips.every((c) => c.type === 'audio' && c.audio.rack?.length === 1)).toBe(true)
  track.locked = true
  expect(createAudioEffectPlan(s, 0, req).conflicts).toHaveLength(100)
  expect(() => applyAudioEffectPlan(p, s, 0)).toThrow()
})

test('deleting an EQ band keeps automation with the remaining bands', () => {
  const paths = ['fx/a:0.q', 'fx/a:1.frequency', 'fx/a:2.gain', 'fx/b:2.gain', 'fx/a:wet']
  const lanes = paths.map((path) => ({ hz, path, points: [dot(0, 1)] }))
  expect(removeBandLanes(lanes, { effect: 'a', index: 1 }).map((x) => x.path)).toEqual([
    'fx/a:0.q',
    'fx/a:1.gain',
    'fx/b:2.gain',
    'fx/a:wet'
  ])
})
test('click event preview aligns through preceding latency', () => {
  const x = signal('impulse', hz, hz / 4)
  const f = { ...fx('deClick'), padding: 6 }
  const y = audition(x, [fx('limiter'), f], hz, 1000)
  expect(y.meters.get(f.id)?.eventsAt).toEqual([1017])
  expect(max(y.data)).toBeLessThan(0.1)
  expect(effect.safeParse({ ...f, padding: 99 }).success).toBe(false)
})
