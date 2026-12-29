import { expect, test } from 'vitest'
import { active, newProject, projectSchema } from '../../src/shared/project'
import { MixerEngine } from '../../src/shared/mixer/engine'
import { boardFor, createBus } from '../../src/shared/mixer/board'
import { compile } from '../../src/shared/mixer/routing'
import { PCMDetector, interval, isSpeech, preserve } from '../../src/shared/duck/detect'
import { plan, config, runtime, revision, type DuckingConfig } from '../../src/shared/duck/model'
import { preset, initialRoles, names, relations } from '../../src/shared/duck/presets'
import {
  createAudioAutomationPlan,
  regenerateAudioAutomationPlan,
  applyAudioAutomationPlan,
  validateAudioAutomationPlan,
  match,
  voiceGain,
  selectRegions
} from '../../src/shared/duck/plan'
import { shape, combine, dot, value, gainReduction, simplify } from '../../src/shared/duck/envelope'
import { Detector } from '../../src/shared/duck/runtime'
import { reduction } from '../../src/shared/fx/dynamics'
const seq = active(newProject()),
  base = boardFor(seq),
  hz = 48000
const defaults = () => preset(initialRoles(base))
const tone = (seconds = 1, peak = 0.2, h = hz, f = 400) => {
  const a = new Float32Array(2 * Math.round(h * seconds))
  for (let i = 0; i < a.length; i += 2) a[i] = a[i + 1] = peak * Math.sin((i * Math.PI * f) / h)
  return a
}
function detect(x: Float32Array, c = defaults()) {
  const d = new PCMDetector(hz, c)
  for (let i = 0; i < x.length; i += 2026) d.push(x.subarray(i, i + 2026))
  return d.finish('A1')
}
export function example(c: Partial<DuckingConfig> = {}, gap = 5) {
  const p = createAudioAutomationPlan(seq, { ...defaults(), ...c }, hz, hz * 25)
  p.voiceRegions = [interval('A1', hz * 5, hz * 10), interval('A1', hz * (10 + gap), hz * 18)]
  return regenerateAudioAutomationPlan(p)
}
function at(t: number, gap = 5, c: Partial<DuckingConfig> = {}) {
  return value(example(c, gap).generatedEnvelopes[0].points, t * hz)
}
function signal(x: Float32Array) {
  return { data: x, mono: false }
}
test('PCM Envelope Detection across uneven block boundaries', () => {
  const x = tone(2)
  x.fill(0, 0, hz)
  x.fill(0, hz * 3)
  const r = detect(x).regions.filter(isSpeech)
  expect(r).toHaveLength(1)
  expect(r[0].startSample / hz).toBeCloseTo(0.5, 2)
  expect(r[0].endSample / hz).toBeGreaterThanOrEqual(1.5)
})
test('RMS Detection', () => expect(detect(tone()).stats.rms).toBeCloseTo(-16.9897, 3))
test('Noise Floor Detection', () => {
  const x = tone(1, 0.01)
  x.set(tone(0.5), hz)
  expect(detect(x).stats.floor).toBeCloseTo(-43.01, 1)
  expect(detect(tone(1, 0.02)).stats.threshold).toBeGreaterThan(-35)
})
test('Speech Region Merge', () => {
  const x = tone()
  x.fill(0, hz, hz * 1.3)
  expect(detect(x).regions.filter(isSpeech)).toHaveLength(1)
})
test('Silence Region Detection', () => {
  const x = tone(2)
  x.fill(0, 0, hz)
  expect(detect(x).regions[0].status).toBe('silence')
})
test('Attack Calculation', () => {
  expect(at(4.95)).toBeCloseTo(6)
  expect(at(5.05)).toBeCloseTo(12)
})
test('Hold Calculation without doubled post roll', () => {
  expect(at(10.35)).toBe(12)
  expect(at(10.36)).toBeLessThan(12)
})
test('Release Calculation', () => {
  expect(at(10.8)).toBeCloseTo(6)
  expect(at(11.25)).toBe(0)
})
test('Lookahead aligns trigger and unducked routes without voice duplication', () => {
  const p = example({ mode: 'external', lookaheadMs: 5, sideThreshold: 0 }),
    m = new MixerEngine({ ...base, autoMix: runtime(p) }, hz)
  const x = tone(0.2, 0)
  x[0] = 0.2
  const y = m.process(new Map([['A1', signal(x)]]), 0, x.length / 2)
  expect(m.timing.total).toBe(240)
  expect(y[480]).toBeCloseTo(0.2)
  expect(y.reduce((a, b) => a + b)).toBeCloseTo(0.2)
})
test('Pre Roll', () => {
  expect(at(4.85)).toBe(0)
  expect(at(4.9)).toBeGreaterThan(0)
})
test.each([0, 3, 6, 9, 12, 18, 24])('Ducking Gain %i dB actual PCM', (d) => {
  const p = example({ music: d, maximumReductionDb: 40 }),
    m = new MixerEngine({ ...base, autoMix: runtime(p) }, hz)
  const a = tone(0.2, gainReduction(12)),
    b = a.slice()
  const y = m.process(new Map([['A2', signal(a)]]), hz * 6, a.length / 2)
  expect(y[60] / b[60]).toBeCloseTo(10 ** (-d / 20), 6)
})
test('Maximum Reduction', () => expect(at(6, 5, { music: 40, maximumReductionDb: 8 })).toBe(8))
test('Sidechain Threshold', () => expect(reduction(-21, { threshold: -20, knee: 0, ratio: 4 })).toBe(0))
test('Sidechain Ratio, actual hard knee after settling', () => {
  const d = new Detector(
    { ...defaults(), detector: 'peak', attackMs: 2, holdMs: 0, sideThreshold: -20, knee: 0 },
    hz
  )
  expect(d.process(new Float32Array(96000).fill(10 ** (-10 / 20)), 12).at(-1)).toBeCloseTo(7.5, 4)
})
test('Compressor Knee', () => expect(reduction(-20, { threshold: -20, knee: 8, ratio: 4 })).toBeCloseTo(0.75))
test('Automation Curve', () => {
  for (const interpolation of config.shape.curveType.options) {
    const p = dot(0, 0, interpolation),
      b = dot(100, 12)
    expect(shape(0, p, b)).toBe(0)
    expect(shape(1, p, b)).toBeCloseTo(1)
    expect(value([p, b], 25)).toBeGreaterThan(0)
  }
  expect(simplify([dot(0, 0), dot(1, 1), dot(2, 2)])).toHaveLength(2)
})
test('Gain Reduction Meter and fader preservation', () => {
  const b = boardFor(seq)
  b.channels[1].faderDb = -6
  const m = new MixerEngine({ ...b, autoMix: runtime(example()) }, hz)
  const y = m.process(new Map([['A2', signal(tone())]]), hz * 6, hz)
  expect(m.duck?.meters.find((x) => x.id === 'A2')?.average).toBe(12)
  expect(y[60]).toBeCloseTo(0.2 * gainReduction(18), 6)
  expect(b.channels[1].faderDb).toBe(-6)
})
test('Multi Source Ducking', () => {
  const c = defaults()
  c.roles[2].kind = 'important'
  c.roles[2].priority = 2
  const links = relations(c).filter((l) => l.target === 'A2')
  expect(links).toHaveLength(2)
  expect(combine(links, c)).toBe(12)
  expect(combine(links, { ...c, maximumReductionDb: 30, combine: 'weighted' })).toBe(15)
})
test('Priority Resolution', () => {
  const c = defaults()
  c.roles[0].priority = 4
  expect(relations(c)).toHaveLength(0)
})
test('Auto Voice Leveling', () => {
  const c = defaults()
  expect(voiceGain(c, -90, -81, -80)).toBe(0)
  expect(voiceGain(c, -40, -14, -55)).toBe(6)
  expect(voiceGain(c, -12, -4, -50)).toBeLessThan(0)
})
test('Loudness Matching', () =>
  expect(match(defaults(), { i: -20, tp: -3 })).toEqual({ gain: 2, limited: true }))
test('Zero Input', () => expect(detect(tone(1, 0)).regions.filter(isSpeech)).toEqual([]))
test('Continuous Speech on both boundaries', () => {
  const s = detect(tone()).regions[0]
  expect(s.startSample).toBe(0)
  expect(s.endSample).toBe(hz)
})
test('Short Pause', () => expect(at(10.1, 0.2)).toBe(12))
test('Long Pause', () => expect(at(14, 5)).toBe(0))
test('Manual Correction', () => {
  const r = interval('A1', 10, 20)
  r.status = 'excluded'
  expect(
    preserve([interval('A1', 0, 30)], [r])
      .filter(isSpeech)
      .map((a) => a.endSample)
  ).toEqual([10, 30])
})
test('Locked Regions', () => {
  const r = { ...interval('A1', 30, 40), locked: true, manuallyEdited: false }
  expect(selectRegions(example(), [], [], [r])[0]).toEqual(r)
})
test('Invalid Source Reference', () => {
  const p = example()
  p.duckingRelationships[0].source = 'bad'
  expect(() => compile({ ...base, autoMix: runtime(p) })).toThrow('missing')
})
test('Routing Cycle Prevention', () => {
  const b = createBus(base, 'bed', 'bus', ['A2'], 'bus')
  const p = example()
  p.config.roles.push({ ...p.config.roles[1], id: 'bus' })
  expect(() => compile({ ...b, autoMix: runtime(p) })).toThrow('duplicate')
  b.channels.find((c) => c.id === 'bus')!.output = 'bus'
  expect(() => compile(b)).toThrow('cycle')
})
test('Timeline revisions preserve old schema and reject stale application', () => {
  const project = newProject(),
    seq = active(project),
    p = createAudioAutomationPlan(seq, defaults(), hz, hz)
  const next = applyAudioAutomationPlan(p, seq)
  expect(boardFor(next).autoMix).toBeDefined()
  const s = projectSchema.parse({ ...project, sequences: [next] }).sequences[0]
  expect(revision(s)).toBe(p.sourceRevision)
  s.tracks[4].muted = true
  expect(() => validateAudioAutomationPlan(p, s)).toThrow('stale')
  expect(boardFor(s).autoMix).toBeUndefined()
  expect(() => plan.parse({ ...p, length: Infinity })).toThrow()
})
test('Thirty distinct profiles', () => {
  const all = names.map((_, i) => config.parse(preset(initialRoles(base), i)))
  expect(new Set(all.map((a) => [a.music, a.attackMs, a.releaseMs].join('/'))).size).toBe(30)
  expect(all[5].music).toBe(15)
})
test('Frequency selective band preserves more bass', () => {
  const calc = (f: number) => {
    const m = new MixerEngine({ ...base, autoMix: runtime(example({ selective: 'dynamicEQ' })) }, hz)
    const x = m.process(new Map([['A2', signal(tone(1, 0.2, hz, f))]]), hz * 6, hz)
    return Math.sqrt(x.subarray(hz).reduce((n, v) => n + v * v, 0) / hz)
  }
  expect(calc(1600)).toBeLessThan(calc(80) * 0.3)
})
test('Inactive mix bit equality', () => {
  const p = example()
  p.config.enabled = false
  const m = new MixerEngine({ ...base, autoMix: runtime(p) }, hz),
    x = tone(0.04),
    y = m.process(new Map([['A2', signal(x.slice())]]), hz * 6, x.length / 2)
  expect(y).toEqual(x)
})
