import { test, expect } from 'vitest'
import { writeFile, mkdir, readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { analyzeMusic, grid, tapTempo } from '../src/shared/library/analysis'
import { random, waveFile } from '../src/shared/library/generator'
import { inspect, analyze } from '../src/main/library/assets'
import { initial } from '../src/shared/library/model'
import { readWave } from '../src/main/audio/wav'
const hz = 48000
test('reference tempos, offsets, changing pulse, irregular and silent files', async () => {
  const dir = resolve('test-output/BARA_BEAT_REFERENCES'),
    report = []
  await mkdir(dir, { recursive: true })
  await mkdir('verification/library', { recursive: true })
  for (const key of [
    60,
    80,
    90,
    100,
    120,
    128,
    140,
    160,
    'start',
    'change',
    'weak',
    'strong',
    'irregular',
    'bed',
    'silence'
  ]) {
    const bpm = typeof key === 'number' ? key : 120
    const rand = random(55),
      x = new Float32Array(20 * hz * 2)
    const refs: number[] = []
    if (!['silence', 'bed'].includes(String(key)))
      for (
        let t = key === 'start' ? 1.373 : 0.185;
        t < 19.95;
        t += key === 'irregular' ? 0.2 + rand() * 0.85 : key === 'change' && t >= 10 ? 0.375 : 60 / bpm
      ) {
        refs.push(t)
        const at = Math.round(t * hz)
        for (let j = 0; j < hz * 0.045; j++) {
          const s =
            Math.sin((2 * Math.PI * 860 * j) / hz) *
            Math.exp(-j / 420) *
            (key === 'weak' ? 0.009 : key === 'strong' ? 0.9 : refs.length % 4 === 1 ? 0.66 : 0.45)
          x[2 * (at + j)] = x[2 * (at + j) + 1] = s
        }
      }
    if (key === 'bed' || key === 'weak')
      for (let j = 0; j < x.length; j++) x[j] += (rand() - 0.5) * (key === 'weak' ? 0.0004 : 0.19)
    const path = join(dir, key + '.wav')
    if (!existsSync(path)) await writeFile(path, waveFile(x), { flag: 'wx' })
    const bytes = await readFile(path)
    expect(bytes.length).toBe(44 + x.length * 2)
    const y = new Float32Array(x.length)
    for (let t = 0; t < 20; t += 10)
      y.set((await readWave(path, t * hz, 10 * hz, hz, new AbortController().signal))!, t * hz * 2)
    const a = analyzeMusic(y, hz),
      errs = refs.map((t, i) => 1000 * Math.abs((a.beats[i]?.at ?? -1) - t))
    const signal = new AbortController().signal,
      tools = {
        ff: resolve('resources/ffmpeg/win32-x64/ffmpeg.exe'),
        fp: resolve('resources/ffmpeg/win32-x64/ffprobe.exe')
      }
    const actual = await analyze(await inspect(path, initial, signal, tools.fp), tools, signal)
    const error = refs.map((t, i) => Math.abs((actual.beats[i]?.at ?? -1) - t) * 1000)
    const row = {
      engine: {
        bpm: actual.bpm ?? null,
        confidence: actual.confidence,
        first: actual.beats[0]?.at,
        beats: actual.beats.length,
        maxMs: error.length && actual.beats.length === refs.length ? Math.max(...error) : undefined
      },
      key,
      bpm: a.bpm ?? null,
      confidence: a.confidence,
      alternatives: a.alternatives,
      beats: a.beats.length,
      first: a.beats[0]?.at,
      maxMs: errs.length && a.beats.length === refs.length ? Math.max(...errs) : undefined,
      onsets: a.onsets.length
    }
    report.push(row)
    console.log(row)
    if (key === 'change') {
      expect(a.onsets.length).toBe(refs.length)
      expect(a.beats.length).toBe(refs.length)
      expect(actual.beats.length).toBe(refs.length)
    } else if (['irregular', 'bed', 'silence'].includes(String(key)))
      expect([a.bpm, actual.bpm]).toEqual([undefined, undefined])
    else {
      expect(Math.abs((a.bpm ?? 0) - bpm)).toBeLessThan(0.2)
      expect(a.beats).toHaveLength(refs.length)
      expect(Math.max(...errs)).toBeLessThan(7)
      expect(Math.max(...error)).toBeLessThan(7)
      expect(Math.abs((actual.bpm ?? 0) - bpm)).toBeLessThan(0.2)
      expect(actual.beats.length).toBe(refs.length)
    }
  }
  expect(tapTempo([0, 0.5, 1])).toBe(120)
  expect(grid(120, 10, 0.1)).toHaveLength(20)
  await writeFile('verification/library/tempo.json', JSON.stringify(report, null, 2))
}, 480000)
