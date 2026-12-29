import { test, expect } from 'vitest'
import { active, newProject, projectSchema } from '../../src/shared/project'
import { ProgramMeter } from '../../src/main/mixer/measure'
import { masterDefaults, propose, constrained } from '../../src/shared/mixer/mastering'
import { boardFor } from '../../src/shared/mixer/board'
import { MixerEngine, gain } from '../../src/shared/mixer/engine'
import { Workload } from '../../src/main/engine/workload'
import { BufferPool } from '../../src/main/audio/mix'
import { syncBreaks } from '../../src/shared/sync/subtitles'
import { classify, normalize } from '../../src/shared/speech/compare'
import { stemNames, stemPack } from '../../src/shared/mixer/stems'
import { continuity } from '../../src/shared/mixer/preflight'
import { renderRequest } from '../../src/shared/render'
import { productionDuck as duck, initialRoles } from '../../src/shared/duck/presets'
import { apply, build, analyze } from '../../src/shared/sync/engine'
import { preset } from '../../src/shared/sync/model'
import { p as initial, clips } from './historyFixture'
import { request } from '../../src/shared/audio/ipc'
import { record, navigate } from '../../src/renderer/src/history/core'
import { defaults, startHistory } from '../../src/renderer/src/history/model'
import { encode, decode } from '../../src/main/services/files'
const reading = { integrated: -22, truePeak: -11, peak: 0.25, short: -23, momentary: -19 }
test.each(masterDefaults.map((d, i) => [i, ...d]))('Master preset %i', (i, t, limit) => {
  const m = propose(reading, i)
  expect(m).toMatchObject({ target: t, ceiling: limit, gain: t + 22 })
  expect(constrained(m)).toBe(false)
})
test('Protect peaks, reject silence and preserve manual gain through undo and reopen', () => {
  const m = propose({ ...reading, truePeak: -1.1 }, 2)
  expect(m.gain).toBe(-0.8)
  expect(constrained(m)).toBe(true)
  expect(() => propose({ ...reading, peak: 0 }, 3)).toThrow('silent')
  expect(() => propose(reading, 5, -8, 1)).toThrow()
  const p = newProject(),
    next = structuredClone(p)
  active(next).mastering = propose(reading, 5, -17, -2)
  const result = decode(encode(next))
  expect(active(result).mastering).toEqual(active(next).mastering)
  const h = record(startHistory(p), p, next, { type: 'edit', label: 'audio' }, defaults)
  const undo = navigate(h, next, 0)!
  expect(active(undo.project).mastering).toBeUndefined()
  expect(navigate(undo.history, undo.project, 1)!.project).toEqual(next)
  const b = boardFor(active(result))
  b.channels.find((c) => c.type === 'master')!.faderDb = -3
  const play = (stem = false) =>
    new MixerEngine(b, 48000, stem ? { mixerTap: { ids: ['A1'], stage: 'postPan' } } : {}).process(
      new Map([['A1', { data: Float32Array.of(0.25, 0.25), mono: false }]]),
      0,
      1
    )[0]
  expect(play()).toBeCloseTo(0.25 * gain(2))
  expect(play(true)).toBeCloseTo(0.25)
  b.mastering = propose(reading, 5, -17, -2)
  expect(play()).toBeCloseTo(0.25 * gain(2))
  expect(b.channels.at(-1)?.faderDb).toBe(-3)
  expect(
    projectSchema.safeParse({ ...result, sequences: [{ ...active(result), mastering: { ...m, gain: 50 } }] })
      .success
  ).toBe(false)
})
test('Silence, non-finite values, clip points and split ebur128 logs', () => {
  const a = new ProgramMeter(48000, 1)
  a.pcm(new Float32Array(96000))
  a.stderr('Summary: I: -70.0 LUFS')
  expect(a.result()).toMatchObject({ peak: 0, silenceSeconds: 1, integrated: null, truePeak: null, clips: 0 })
  expect(() => a.pcm(Float32Array.of(1, NaN))).toThrow()
  const b = new ProgramMeter(48000, 1)
  const x = new Float32Array(96000)
  x[0] = x[1] = x[2] = x[48000] = 1
  b.pcm(x)
  b.stderr('t: 0.3 TARGET:-23 LUFS M: -1')
  b.stderr('4.1 S: -18.2\nSummary: I: -14.8 LUFS LRA: 6 LU Peak: 1.3 dBFS')
  expect(b.result()).toMatchObject({
    peak: 1,
    clips: 3,
    clipTimes: [0, 0.5],
    truePeak: 1.3,
    short: -18.2,
    momentary: -14.1,
    integrated: -14.8
  })
})
test('WAV roles share interval and do not normalize individual tracks', () => {
  const input = renderRequest.parse({
    project: newProject(),
    range: { start: 7, end: 91 },
    output: { name: 'wav', format: 'wav', audio: 'pcm_s24le' }
  })
  const files = stemPack(input, 'postPan')
  expect(files.map((f) => f.output.name)).toEqual(stemNames)
  expect(files.map((f) => f.tracks)).toEqual([['A1'], ['A2'], ['A3'], ['A4'], []])
  expect(files.every((f) => f.range === input.range && f.output.sample === 48000)).toBe(true)
  expect(files.at(-1)?.mixerTap).toBeUndefined()
  expect(continuity(input, [], [])).toContain('pictureGap|#7||7')
  expect(duck(initialRoles(boardFor(active(input.project))))).toMatchObject({
    attackMs: 200,
    holdMs: 250,
    releaseMs: 600,
    lookaheadMs: 100
  })
})
test.each([
  ['연봉은 5,000만 원입니다.', '연봉은 오천만 원입니다.', 'matched'],
  ['연봉은 5,000만 원입니다.', '연봉은 삼천만 원입니다.', 'number'],
  ['첫 번째는 인공지능입니다.', '첫 번째는 첫 번째는 인공지능입니다.', 'repeat'],
  ['첫 번째는 인공지능입니다.', '첫 번째는 입니다.', 'omission']
])('Review %s compared to %s', (a, b, status) => expect(classify(normalize(a), normalize(b))).toBe(status))
test('Keep a two-row caption intact and trim 15s source to the focused 8s', () => {
  const text = '같은 무늬처럼 보여도 빛이 비치는 방향에 따라 색과 그림자가 달라집니다.'
  expect(syncBreaks(text, 20)).toHaveLength(1)
  const p = structuredClone(initial),
    config = preset()
  p.scriptScenes = [{ id: 'one', script: text, durationFrames: 240 }]
  Object.assign(p.mediaAssets[0].metadata, { duration: 15, hasAudio: false })
  config.links = [{ id: analyze(p, config).blocks[0].scene.id, assets: [p.mediaAssets[0].id], focus: 13 }]
  const next = apply(p, build({ p, config }))
  expect(clips(next)[0].sourceSeconds).toEqual({ start: 7, end: 15 })
  expect(active(next).captions!.tracks[0].cues[0].text).toBe(text)
})
test('Native work waits, cancellation removes only the waiter, failure releases the slot', async () => {
  const gate = new Workload(),
    a = new AbortController(),
    b = new AbortController(),
    events: number[] = []
  let release!: () => void
  const hold = new Promise<void>((resolve) => {
    release = resolve
  })
  const first = gate.run(a.signal, async () => {
    events.push(1)
    await hold
    throw Error('stop')
  })
  const second = gate.run(b.signal, async () => events.push(2))
  const third = gate.run(a.signal, async () => events.push(3))
  b.abort()
  await expect(second).rejects.toThrow()
  expect(events).toEqual([1])
  release()
  await expect(first).rejects.toThrow('stop')
  await third
  expect(events).toEqual([1, 3])
})
test('Cache budget is bounded in IPC and evicts LRU audio immediately', async () => {
  const pool = new BufferPool(128),
    signal = new AbortController().signal
  for (let i = 0; i < 5; i++) await pool.get(String(i), async () => new Float32Array(8), signal)
  expect(pool.bytes).toBe(128)
  pool.resize(32)
  expect(pool.bytes).toBe(32)
  expect(request.safeParse({ op: 'budget', mb: 4096 }).success).toBe(false)
  expect(request.safeParse({ op: 'budget', mb: 16, path: 'file' }).success).toBe(false)
})
