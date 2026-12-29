import { test, expect } from 'vitest'
import { active, newProject, projectSchema } from '../../src/shared/project'
import { panGains, gainToDb } from '../../src/shared/audio/dsp'
import { boardFor, createBus, removeBus, writeBoard } from '../../src/shared/mixer/board'
import { board, makeEffect, type Board, type Channel, type Stage } from '../../src/shared/mixer/schema'
import { compile, latencyPlan } from '../../src/shared/mixer/routing'
import { MixerEngine, gain, evaluate } from '../../src/shared/mixer/engine'
import { level, marks, decibels, position, stepped, type Frame } from '../../src/shared/mixer/meter'
import { dot, simplify, written } from '../../src/shared/mixer/automation'
import {
  applyMixerPlan,
  createMixerPlan,
  linked,
  preset,
  restore,
  saveSnapshot,
  labels,
  policies,
  serializeMixerPlan
} from '../../src/shared/mixer/plan'
const base = () => boardFor(active(newProject()))
function get(b: Board, id = 'A1') {
  return b.channels.find((c) => c.id === id)!
}
function input(x = [1, 1], id = 'A1', mono = false) {
  return [id, { data: Float32Array.from(x), mono }] as const
}
function run(b: Board, x = [1, 1], id?: string, stage: Stage = 'postPan') {
  return new MixerEngine(b, 48000, { mixerTap: id ? { ids: [id], stage } : undefined }).process(
    new Map([input(x)]),
    0,
    x.length / 2
  )
}
function send(c: Channel, target: string, mode: 'pre' | 'post' = 'post') {
  c.sends.push({
    id: crypto.randomUUID(),
    slot: 0,
    target,
    mode,
    gainDb: -6.0206,
    pan: 0,
    enabled: true,
    muted: false
  })
}
test('migration, channel creation, save and restore canonical track fields', () => {
  const p = newProject(),
    s = active(p),
    b = base()
  expect(b.channels).toHaveLength(5)
  get(b).faderDb = -120
  get(b).pan = -13
  get(b).inputGainDb = 12
  p.sequences[0] = writeBoard(s, b, [saveSnapshot(b, 'Ref', true)])
  expect(boardFor(active(projectSchema.parse(JSON.parse(JSON.stringify(p)))))).toEqual(b)
  expect(active(p).tracks[4].volume).toBe(-120)
  expect(run(b)[0]).toBe(0)
})
for (const [db, v] of [
  [0, 1],
  [-6.0206, 0.5],
  [-12.0412, 0.25],
  [6.0206, 2],
  [-120, 0]
])
  test('Gain PCM ' + db, () => {
    const b = base()
    get(b).inputGainDb = 6.0206
    get(b).faderDb = db
    expect(run(b, [0.5, 0.5])[0]).toBeCloseTo(v, 6)
    expect(run(b, [0.5, 0.5], 'A1', 'preFader')[0]).toBeCloseTo(1, 6)
    expect(gainToDb(gain(db))).toEqual(db === -120 ? -Infinity : expect.closeTo(db, 6))
  })
test('scale, steps and mute detent', () => {
  for (const x of marks) expect(decibels(position(x))).toBeCloseTo(x, 6)
  expect(stepped(-61)).toBe(-120)
  expect(stepped(-0.29)).toBe(-0.5)
  expect(stepped(-0.29, true)).toBe(-0.3)
})
for (const pan of [-100, 0, 100])
  test('mono power and balance ' + pan, () => {
    const b = base()
    get(b).pan = pan
    const v = 1 / Math.sqrt(2)
    const x = new MixerEngine(b, 48000).process(new Map([input([v, v], 'A1', true)]), 0, 1)
    const a = ((pan + 100) * Math.PI) / 400
    expect(x[0]).toBeCloseTo(Math.cos(a), 6)
    expect(x[1]).toBeCloseTo(Math.sin(a), 6)
    expect(panGains(0, false)).toEqual([1, 1])
    get(b).pan = 0
    get(b).balance = pan
    expect([...run(b, [1, 0.5])]).toEqual([pan === 100 ? 0 : 1, pan === -100 ? 0 : 0.5])
  })
test('stereo width, inversion, swap, silence and phase', () => {
  const b = base(),
    c = get(b)
  c.width = 0
  expect([...run(b, [1, 0])]).toEqual([0.5, 0.5])
  c.width = 200
  c.phaseInvert = true
  c.swap = true
  expect([...run(b, [1, 0])]).toEqual([0.5, -1.5])
  expect(level(run(b, [1, -1])).correlation).toBe(-1)
  expect(level(run(b, [0, 0])).correlation).toBeNull()
  expect(level(Float32Array.of(1, 1, 0, 0)).rmsL).toBeCloseTo(Math.SQRT1_2)
  expect(level(Float32Array.of(1, 1)).overload).toBe(true)
  expect(() => level(Float32Array.of(NaN, 0))).toThrow()
})
test('nested bus, solo upstream isolation, safe, muted sends, master', () => {
  const b = createBus(createBus(base(), 'One', 'bus', ['A1', 'A2'], 'B'), 'Two', 'submix', ['B'], 'C')
  const play = () =>
    new MixerEngine(b, 48000).process(new Map([input(), input([2, 2], 'A2'), input([4, 4], 'A3')]), 0, 1)[0]
  expect(play()).toBe(7)
  get(b, 'C').solo = true
  expect(play()).toBe(3)
  get(b, 'A3').soloSafe = true
  expect(play()).toBe(7)
  get(b, 'C').solo = false
  get(b).solo = true
  expect(play()).toBe(5)
  get(b).muted = true
  expect(play()).toBe(4)
  get(b, 'MASTER').muted = true
  expect(play()).toBe(0)
  expect(removeBus(b, 'B').channels[0].output).toBe('C')
  expect(() => removeBus(b, 'MASTER')).toThrow()
})
for (const mode of ['pre', 'post'] as const)
  test('Send and return ' + mode, () => {
    const b = createBus(base(), 'R', 'return', [], 'R')
    send(get(b), 'R', mode)
    get(b).faderDb = -6.0206
    expect(run(b)[0]).toBeCloseTo(mode === 'pre' ? 1 : 0.75, 6)
    expect(run(b, [1, 1], 'R')[0]).toBeCloseTo(mode === 'pre' ? 0.5 : 0.25, 6)
    get(b).muted = true
    expect(run(b)[0]).toBe(0)
  })
test('invalid graph, stale refs, duplicate and finite numbers', () => {
  const b = createBus(base(), 'R', 'bus', ['A1'], 'R')
  send(get(b), 'R')
  expect(() => compile(b)).toThrow('duplicate')
  get(b).sends = []
  get(b, 'R').output = 'R'
  expect(() => compile(b)).toThrow('cycle')
  get(b, 'R').output = '?'
  expect(() => compile(b)).toThrow('missing')
  for (const n of [NaN, Infinity, -Infinity, 25]) {
    get(b).inputGainDb = n
    expect(board.safeParse(b).success).toBe(false)
  }
})
test('insert order and bypass, stem pickoffs and meter point', () => {
  const b = base(),
    c = get(b)
  c.inserts = [
    { ...makeEffect('width'), value: 0 },
    { ...makeEffect('balance'), value: 100 }
  ]
  expect([...run(b, [1, 0])]).toEqual([0, 0.5])
  c.inserts.reverse()
  expect([...run(b, [1, 0])]).toEqual([0, 0])
  c.inserts[0].bypass = true
  expect([...run(b, [1, 0])]).toEqual([0.5, 0.5])
  expect([...run(b, [1, 0], 'A1', 'preFX')]).toEqual([1, 0])
  c.faderDb = -120
  const frames: Frame[] = [{}]
  new MixerEngine(b, 48000).process(new Map([input()]), 0, 1, frames, 'preFader')
  expect(frames[0].A1.left).toBe(1)
  expect(frames[0].MASTER.left).toBe(0)
})
test('parallel compensation metadata, intentional delay across blocks and seek reset', () => {
  const b = createBus(base(), 'R', 'return', [], 'R')
  send(get(b), 'R')
  get(b, 'R').inserts = [{ ...makeEffect('delay'), value: 1 }]
  const engine = new MixerEngine(b, 48000)
  expect(latencyPlan(engine.graph).total).toBe(0)
  expect(latencyPlan(engine.graph, (c) => (c.id === 'R' ? 32 : 0)).compensation.get('["A1","MASTER"]')).toBe(
    32
  )
  const y = engine.process(new Map([input()]), 0, 1)
  expect(y[0]).toBe(1)
  expect(engine.process(new Map(), 1, 48)[94]).toBeCloseTo(0.5)
  expect(engine.process(new Map(), 0, 48).every((x) => !x)).toBe(true)
})
test('automation, touch release, off, linked ratios, restore with new track', () => {
  let b = base()
  const c = written(get(b), 'fader', 48000, [dot(5, -10), dot(15, -20)], true)
  expect(evaluate(c, 'fader', 10, 48000, 0)).toBe(-15)
  expect(evaluate(c, 'fader', 16, 48000, 0)).toBe(0)
  c.mode = 'off'
  expect(evaluate(c, 'fader', 10, 48000, 0)).toBe(0)
  expect(simplify([dot(0, 0), dot(5, 1), dot(10, 2)])).toHaveLength(2)
  b.groups = [
    { id: 'g', name: 'Test', links: ['faderDb'], members: ['A1', 'A2'], suspended: false, color: '#000000' }
  ]
  get(b, 'A2').faderDb = -3
  const s = saveSnapshot(b, 'A', true)
  b = linked(b, 'A1', 'faderDb', -3)
  expect(get(b, 'A2').faderDb).toBe(-6)
  expect(get(restore(b, s), 'A2').faderDb).toBe(-3)
})
for (const [i, label] of labels.entries())
  test('mixer plan ' + label, () => {
    const b = base()
    get(b, 'A4').locked = true
    for (const policy of policies) {
      const next = preset(
        b,
        i,
        b.channels.map((c) => c.id),
        policy
      )
      const p = createMixerPlan(b, next, 'seq', 1, label)
      expect(applyMixerPlan(JSON.parse(serializeMixerPlan(p)), b, 'seq', 1)).toEqual(next)
      expect(() => applyMixerPlan(p, b, 'seq', 2)).toThrow('stale')
      if (i === 6 && policy === 'complete') expect(get(next, 'A2').faderDb).toBe(-18)
    }
  })

test('post bus collapses shared destinations, master stage includes final gain once', () => {
  const b = createBus(base(), 'Voice', 'submix', ['A1', 'A2'], 'B')
  get(b, 'B').faderDb = -6.0206
  get(b, 'MASTER').faderDb = -6.0206
  const pass = (stage: Stage, ids = ['A1', 'A2']) =>
    new MixerEngine(b, 48000, { mixerTap: { stage, ids } }).process(
      new Map([input(), input([1, 1], 'A2')]),
      0,
      1
    )[0]
  expect(pass('postPan')).toBe(2)
  expect(pass('postBus')).toBeCloseTo(1, 6)
  expect(pass('master')).toBeCloseTo(0.5, 6)
  expect(() => pass('postPan', ['A1', 'B'])).toThrow('duplicate')
})
test('Independent sends, parameter ramps, master mute and safe restore', () => {
  const b = createBus(base(), 'Return', 'return', [], 'R')
  const x = get(b)
  send(x, 'R', 'pre')
  x.lanes = [{ path: 'send/' + x.sends[0].id, hz: 48000, points: [dot(0, -120), dot(1, 0)] }]
  expect([...run(b, [1, 1, 1, 1])]).toEqual([1, 1, 2, 2])
  x.sends[0].muted = true
  expect([...run(b, [1, 1, 1, 1])]).toEqual([1, 1, 1, 1])
  x.lanes = [{ path: 'mute', hz: 48000, points: [dot(0, 0)] }]
  x.muted = true
  expect(run(b)[0]).toBe(0)
  const saved = saveSnapshot(b, 'Ignore automation', false)
  x.lanes = [{ path: 'fader', hz: 48000, points: [dot(0, -20)] }]
  expect(get(restore(b, saved)).lanes[0].path).toBe('fader')
})
test('reject invalid projects and effect lane references before processing', () => {
  const p = newProject(),
    s = active(p)
  const b = createBus(base(), 'Bus', 'bus', [], 'B')
  p.sequences[0] = writeBoard(s, b)
  p.sequences[0].mixer!.buses[0].output = 'B'
  expect(projectSchema.safeParse(p).success).toBe(false)
  get(b).lanes = [{ path: 'fx/deleted', hz: 48000, points: [dot(0, 1)] }]
  expect(() => compile(b)).toThrow('missing')
})
test('delay continuity on parameter edits and reset on jump', () => {
  const b = base()
  get(b).inserts = [{ ...makeEffect('delay'), value: 1 }]
  const e = new MixerEngine(b, 48000)
  e.process(new Map([input()]), 0, 1)
  const next = structuredClone(b)
  get(next).faderDb = -6.0206
  e.update(next)
  expect(e.process(new Map(), 1, 48)[94]).toBeCloseTo(0.5, 5)
  e.process(new Map([input()]), 49, 1)
  expect(e.process(new Map(), 2000, 48).every((v) => !v)).toBe(true)
})
