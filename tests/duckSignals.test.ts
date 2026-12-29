import { test, expect } from 'vitest'
import { join, resolve } from 'node:path'
import { writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { wavHeader } from '../src/main/time/audio'
import { boardFor } from '../src/shared/mixer/board'
import { active, newProject } from '../src/shared/project'
import { initialRoles, preset } from '../src/shared/duck/presets'
import { createAudioAutomationPlan, regenerateAudioAutomationPlan } from '../src/shared/duck/plan'
import { isSpeech, PCMDetector } from '../src/shared/duck/detect'
import { gainReduction, value } from '../src/shared/duck/envelope'
import { runtime } from '../src/shared/duck/model'
import { MixerEngine } from '../src/shared/mixer/engine'
const h = 48000,
  length = h * 60,
  root = resolve('test-output', 'BARA_AUTO_MIX_REFERENCE')
function save(name: string, x: Float32Array) {
  const path = join(root, name + '.wav')
  if (!existsSync(path))
    writeFileSync(path, Buffer.concat([wavHeader(length, h), Buffer.from(x.buffer)]), { flag: 'wx' })
}
test('60 seconds, sidechain and fixed gain, stereo reference', () => {
  mkdirSync(root, { recursive: true })
  const seq = active(newProject()),
    board = boardFor(seq),
    c = preset(initialRoles(board))
  const a = new Float32Array(length * 2),
    b = a.slice(),
    f = b.slice(),
    room = a.slice(),
    noise = a.slice(),
    sync = a.slice()
  const windows = [
    [5, 15],
    [20, 35],
    [40, 50]
  ]
  save('Silence', a)
  let seed = 27
  for (let i = 0; i < length; i++) {
    const t = i / h,
      v = windows.some(([s, e]) => t >= s && t < e)
    a[2 * i] = a[2 * i + 1] = v ? 0.16 * Math.sin(2 * Math.PI * 317 * t) : 0
    b[2 * i] = gainReduction(12) * Math.sin(2 * Math.PI * 500 * t)
    b[2 * i + 1] = gainReduction(12) * Math.sin(2 * Math.PI * 700 * t)
    f[2 * i] = f[2 * i + 1] = t % 6 < 0.1 ? 0.28 * Math.sin(t * Math.PI * 1800) * (1 - (t % 6) * 10) : 0
    seed = (Math.imul(1664525, seed) + 1013904223) | 0
    noise[2 * i] = noise[2 * i + 1] = (seed / 2 ** 31) * 0.001
    room[2 * i] = room[2 * i + 1] = noise[i * 2] * 18 + 0.007 * Math.sin(t * Math.PI * 100)
    if (i % h === 0) sync[2 * i + ((i / h) % 2)] = 0.5
  }
  save('Dialogue_signal', a)
  save('Constant_bed', b)
  save('Effects', f)
  save('Ambient', room)
  save('Noise', noise)
  save('Sync_LR', sync)
  const d = new PCMDetector(h, c)
  for (let i = 0; i < 60; i++) d.push(a.subarray(i * h * 2, (i + 1) * h * 2))
  const regions = d.finish('A1').regions.filter(isSpeech)
  expect(regions).toHaveLength(3)
  const stats = regions.map((r, i) => ({
    start: r.startSample / h,
    end: r.endSample / h,
    startErrorMs: 1000 * (r.startSample / h - windows[i][0]),
    endErrorMs: 1000 * (r.endSample / h - windows[i][1])
  }))
  expect(stats.every((r) => Math.abs(r.startErrorMs) < 30 && Math.abs(r.endErrorMs) < 100)).toBeTruthy()
  const depths = []
  for (const db of [0, 3, 6, 9, 12, 18, 24]) {
    const seed = createAudioAutomationPlan(seq, { ...c, maximumReductionDb: 40, music: db }, h, length)
    seed.voiceRegions = regions
    const p = regenerateAudioAutomationPlan(seed),
      m = new MixerEngine({ ...board, autoMix: runtime(p) }, h, {
        mixerTap: { ids: ['A2'], stage: 'postPan' }
      })
    const out = new Float32Array(b.length)
    let err = 0,
      voiceError = 0,
      first = -1,
      recovery = -1
    for (let i = 0; i < 60; i++) {
      const x = i * 2 * h,
        y = x + 2 * h,
        src = a.slice(x, y)
      out.set(
        m.process(
          new Map([
            ['A1', { data: src, mono: false }],
            ['A2', { data: b.slice(x, y), mono: false }]
          ]),
          i * h,
          h
        ),
        x
      )
      for (let k = x; k < y; k += 2) {
        voiceError = Math.max(voiceError, Math.abs(a[k] - src[k - x]))
        const at = k / 2 / h,
          target = windows.some(([s, e]) => at > s + 0.35 && at < e - 0.1)
        if (target || !windows.some(([s, e]) => at > s - 0.2 && at < e + 1.5))
          err = Math.max(err, Math.abs(b[k] * (target ? gainReduction(db) : 1) - out[k]))
        if (out[k] !== b[k]) {
          if (first < 0) first = k / 2 / h
          if (at < 19) recovery = k / 2 / h
        }
      }
    }
    const ratio = out[12 * h + 48] / b[12 * h + 48]
    expect(err).toBeLessThan(1e-6)
    expect(voiceError).toBe(0)
    expect(ratio).toBeCloseTo(gainReduction(db), 6)
    if (db === 12) {
      save('Ducked_12dB', out)
      expect(first).toBeCloseTo(4.85, 2)
      expect(recovery).toBeCloseTo(stats[0].end + 1.25, 2)
    }
    depths.push({
      db,
      ratio,
      measured: -20 * Math.log10(ratio),
      err,
      voiceError,
      first,
      recovery,
      attackMid: value(p.generatedEnvelopes[0].points, h * 4.95)
    })
  }
  console.log(stats, depths)
  writeFileSync(join(root, 'measurements.json'), JSON.stringify({ stats, depths }, null, 2))
}, 180000)
