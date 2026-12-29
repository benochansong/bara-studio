import { test, expect } from 'vitest'
import { active, newProject, projectSchema } from '../../src/shared/project'
import { MixerEngine } from '../../src/shared/mixer/engine'
import { boardFor } from '../../src/shared/mixer/board'
import { config, runtime, revision, mediaRevision, profile, curves } from '../../src/shared/duck/model'
import { initialRoles, preset } from '../../src/shared/duck/presets'
import { interval } from '../../src/shared/duck/detect'
import {
  createAudioAutomationPlan,
  applyAudioAutomationPlan,
  regenerateAudioAutomationPlan,
  timing,
  selectRegions
} from '../../src/shared/duck/plan'
import { emptyBook, makeCue } from '../../src/shared/subtitles/model'
import { fillCurve, dot, value } from '../../src/shared/duck/envelope'
import { Detector } from '../../src/shared/duck/runtime'
import { plan as render } from '../../src/main/render/plan'
import { snapshotForRender } from '../../src/shared/render'
import { options } from '../../src/shared/engine'
const p = newProject(),
  seq = active(p),
  b = boardFor(seq),
  c = preset(initialRoles(b)),
  hz = 48000
function fixed() {
  const seed = createAudioAutomationPlan(seq, c, hz, hz * 10)
  seed.voiceRegions = [interval('A1', hz, 3 * hz)]
  return regenerateAudioAutomationPlan(seed)
}
const stem = { mixerTap: { ids: ['A2'], stage: 'postPan' as const } }
function mix(m: MixerEngine, n = 2 * hz) {
  return m.process(
    new Map([
      ['A1', { data: new Float32Array(hz * 2).fill(0.3), mono: false }],
      ['A2', { data: new Float32Array(hz * 2).fill(0.1), mono: false }]
    ]),
    n,
    hz
  )
}
test('Printed automation is editable on mixer, fader untouched and never doubled', () => {
  const x = fixed()
  x.config = { ...c, automationPolicy: 'manual' }
  const result = applyAudioAutomationPlan(x, seq)
  const next = boardFor(result),
    ch = next.channels.find((a) => a.id === 'A2')!
  expect(ch.lanes[0].path).toBe('duck')
  expect(ch.faderDb).toBe(0)
  expect(mix(new MixerEngine(next, hz, stem))[1000]).toBeCloseTo(0.02511886, 6)
  expect(next.autoMix!.generatedEnvelopes[0].enabled).toBe(false)
  expect(projectSchema.parse({ ...p, sequences: [result] }).sequences[0].autoMix!.sourceRevision).toBe(
    revision(result)
  )
})
test.each(curves)('Block interpolation / resample %s', (mode) => {
  const pts = [dot(100, 1, mode), dot(400, 8, mode), dot(509, 0, mode)]
  const arr = new Float32Array(621)
  fillCurve(arr, pts, 49, 48000 / 44100, 12)
  let err = 0
  arr.forEach((v, i) => (err = Math.max(err, Math.abs(v - value(pts, ((49 + i) * 48000) / 44100)))))
  expect(err).toBeLessThan(1e-6)
})
test('Long edits, split chunk boundaries and deterministic seek', () => {
  const pts = Array.from({ length: 10000 }, (_, i) => dot(i * 17280, (i % 2) * 12, 'smooth'))
  const x = new Float32Array(hz),
    y = x.slice()
  fillCurve(x, pts, 12345678, 1, 18)
  fillCurve(y.subarray(0, 145), pts, 12345678, 1, 18)
  fillCurve(y.subarray(145), pts, 12345678 + 145, 1, 18)
  expect(Buffer.from(x.buffer).equals(Buffer.from(y.buffer))).toBe(true)
})
test('One hour / 16 channels / 1000 regions / 10,000+ points', () => {
  const seq = active(newProject()),
    track = seq.tracks[5]
  for (let i = 5; i <= 16; i++) seq.tracks.push({ ...track, id: 'A' + i })
  const board = boardFor(seq),
    c = preset(initialRoles(board))
  const seed = createAudioAutomationPlan(seq, c, hz, hz * 3600)
  seed.voiceRegions = Array.from({ length: 1000 }, (_, i) => interval('A1', i * hz * 3, i * hz * 3 + hz))
  const p = regenerateAudioAutomationPlan(seed)
  expect(p.generatedEnvelopes.reduce((n, e) => n + e.points.length, 0)).toBeGreaterThan(10000)
  const m = new MixerEngine({ ...board, autoMix: runtime(p) }, hz, stem)
  expect(mix(m, hz * 2700)[50000]).toBeCloseTo(0.02511886, 6)
})
test('External key remains active on stem, silence releases while internal sidechain follows target', () => {
  const p = fixed()
  p.config = {
    ...c,
    attackMs: 2,
    holdMs: 0,
    releaseMs: 25,
    mode: 'external',
    lookaheadMs: 0,
    sideThreshold: -20,
    knee: 0,
    detector: 'peak'
  }
  const m = new MixerEngine({ ...b, autoMix: runtime(p) }, hz, stem)
  const first = mix(m)
  expect(first.at(-1)).toBeCloseTo(0.1 * 10 ** ((-(20 * Math.log10(0.3) + 20) * 0.75) / 20), 5)
  const a = m.process(
    new Map([['A2', { data: new Float32Array(hz * 2).fill(0.1), mono: false }]]),
    hz * 3,
    hz
  )
  expect(a.at(-1)).toBeCloseTo(0.1, 5)
  p.config.mode = 'internal'
  p.config.sideThreshold = -32
  const internal = new MixerEngine({ ...b, autoMix: runtime(p) }, hz, stem)
  expect(mix(internal).at(-1)).toBeCloseTo(0.1 * 10 ** (-9 / 20), 5)
})
test('Filter only changes key detector', () => {
  const original = new Float32Array(hz * 2).fill(0.5),
    x = original.slice()
  const d = new Detector({ ...c, attackMs: 1, releaseMs: 10, holdMs: 0, detectionFilter: 'voice' }, hz)
  expect(d.process(x, 12).at(-1)).toBeCloseTo(0, 4)
  expect(original[0]).toBe(0.5)
})
test('Empty voice project uses estimated cue time', () => {
  const s = active(newProject())
  const book = (s.captions = emptyBook(s))
  book.tracks[0].cues = [makeCue('S1', 'example', 60, 90)]
  const seed = createAudioAutomationPlan(
    s,
    { ...c, roles: c.roles.slice(1), detectionMode: 'subtitle' },
    hz,
    10 * hz
  )
  seed.voiceRegions = selectRegions(seed, [], timing(s, seed.config, p.settings), [])
  const q = regenerateAudioAutomationPlan(seed)
  expect(q.voiceRegions[0].detectionSource).toContain('subtitle')
  expect(value(q.generatedEnvelopes[0].points, hz * 2.5)).toBe(12)
  expect(boardFor(applyAudioAutomationPlan(q, s)).autoMix).toBeDefined()
})
test('Protect only chosen clip and respect automation bypass', () => {
  const q = fixed()
  q.protections = [{ id: 'A2', priority: 0, startSample: 2 * hz, endSample: 2 * hz + 100 }]
  const m = new MixerEngine({ ...b, autoMix: runtime(q) }, hz, stem)
  const x = mix(m)
  expect(x[0]).toBeCloseTo(0.1)
  expect(x[500]).toBeCloseTo(0.02511886)
  expect(
    mix(new MixerEngine({ ...b, autoMix: runtime(q) }, hz, { ...stem, trackAutomation: false }))[500]
  ).toBeCloseTo(0.1)
})
test('Stale mute and changed settings invalidate render', () => {
  const project = newProject('demo', undefined, true),
    s = active(project)
  const q = createAudioAutomationPlan(s, c, hz, 5 * hz)
  q.mediaRevision = mediaRevision(project)
  s.autoMix = q
  project.settings.sampleRate = 44100
  const input = snapshotForRender({
    project,
    range: { start: 0, end: 1 },
    output: options.parse({ format: 'wav', audio: 'pcm_s24le', sample: 48000, channels: 2 })
  })
  expect(render(input).errors).toContain('staleAutoMix')
})
test('Reject invalid profile, slope, source timing, and malformed gain', () => {
  expect(
    profile.safeParse({ name: 'x', config: c, primary: true, favorite: true, command: 'no' }).success
  ).toBe(false)
  for (const patch of [{ windowMs: 5, hopMs: 10 }, { slope: 3 }, { attackMs: NaN }, { music: Infinity }])
    expect(config.safeParse({ ...c, ...patch }).success).toBe(false)
})
