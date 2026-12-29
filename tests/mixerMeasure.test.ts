import { expect, test } from 'vitest'
import { resolve, join } from 'node:path'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { active } from '../src/shared/project'
import { boardFor, createBus } from '../src/shared/mixer/board'
import { makeChannel, makeEffect, type Board } from '../src/shared/mixer/schema'
import { MixerEngine, type Signals } from '../src/shared/mixer/engine'
import { dot } from '../src/shared/mixer/automation'
import { restore, saveSnapshot } from '../src/shared/mixer/plan'
import { BufferPool, mixBlock, type Channel } from '../src/main/audio/mix'
import { analyzeMix } from '../src/main/mixer/loudness'
import { decode } from '../src/main/time/audio'
import { decode as parse } from '../src/main/services/files'
const hz = 48000
const out = resolve('verification/mixer')
const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const signal = new AbortController().signal
const folder = resolve('test-output/BARA_AUDIO_ROUTING_TEST')
const data = (id: string) =>
  decode({ ff, signal, path: join(folder, 'Exports', id + '.wav'), stream: 0, hz }, 0, hz * 4)
function amplitude(x: Float32Array, h: number, ch = 0) {
  let r = 0
  for (let i = hz; i < 2 * hz; i++) r += x[i * 2 + ch] * Math.sin((2 * Math.PI * h * i) / hz)
  return (r * 2) / hz
}
test('Measure rendered frequency response and playback equivalence', async () => {
  const matrix: Record<string, number[]> = {}
  const keys = [220, 440, 880, 1000, 160, 320, 640, 1280]
  const pcm = await data('Master_Mix')
  for (const id of ['Master_Mix', 'B1', 'B2', 'R1', 'R2', 'A5', 'A6', 'A7', 'A8']) {
    const x = await data(id)
    matrix[id] = keys.flatMap((h) => [amplitude(x, h), amplitude(x, h, 1)])
  }
  const v = 0.1 * Math.SQRT1_2
  expect(matrix.B1[2]).toBeCloseTo(v * 0.5, 6)
  expect(matrix.B1[4]).toBeCloseTo(v * 0.5, 6)
  expect(matrix.B2[6]).toBeCloseTo(-v, 6)
  expect(matrix.R1[2]).toBeCloseTo(v * 0.5, 6)
  expect(matrix.R2[4]).toBeCloseTo(v * 0.25, 6)
  expect(matrix.Master_Mix[0]).toBeCloseTo(v, 6)
  expect(matrix.Master_Mix[2]).toBeCloseTo(v, 6)
  expect(matrix.Master_Mix[4]).toBeCloseTo(v * 0.75, 6)
  expect(matrix.Master_Mix[6]).toBeCloseTo(-v, 6)
  expect(matrix.A7[13]).toBeCloseTo(0, 6)
  expect(matrix.A8[14]).toBeCloseTo(0, 6)
  expect((await data('A5'))[12345 * 2]).toBeCloseTo(0.5 * Math.SQRT1_2, 6)
  const p = parse(await readFile(join(folder, 'BARA_AUDIO_ROUTING_TEST.barastudio'), 'utf8')),
    s = active(p)
  const b = boardFor(s)
  const channels: Channel[] = []
  for (const track of s.tracks)
    for (const clip of track.clips)
      if (clip.type === 'audio')
        channels.push({
          track,
          clip,
          source: { stream: 0, mono: Number(track.id.slice(1)) <= 5, path: join(folder, 'Media', clip.name) }
        })
  const req = { ff, signal, pool: new BufferPool(), clock: p.settings, hz, mixer: new MixerEngine(b, hz) }
  let max = 0
  for (let n = 0; n < 4 * hz; n += 9600) {
    const buf = await mixBlock(req, channels, n, 9600)
    for (let i = 0; i < buf.length; i++) max = Math.max(max, Math.abs(buf[i] - pcm[2 * n + i]))
  }
  expect(max).toBeLessThan(2e-7)
  const loud = await analyzeMix({ ...req, mixer: new MixerEngine(b, hz) }, channels, 0, 4 * hz)
  expect(loud.integrated).not.toBeNull()
  const policy:Record<string,number[]>={}
  for(const variant of ['mute','solo','ignoreSolo','masterMute','busSolo','returnSolo']){
    const adjusted=structuredClone(b)
    const get=(id:string)=>adjusted.channels.find(c=>c.id===id)!
    if(variant==='mute')get('A2').muted=true
    else if(variant==='masterMute')get('MASTER').muted=true
    else get(variant==='busSolo'?'B1':variant==='returnSolo'?'R1':'A2').solo=true
    const mixer=new MixerEngine(adjusted,hz,{ignoreSolo:variant==='ignoreSolo'})
    const y=await mixBlock({...req,mixer},channels,0,hz*2)
    const m=policy[variant]=keys.flatMap(h=>[amplitude(y,h),amplitude(y,h,1)])
    if(variant==='masterMute'){
      expect(y.every(v=>v===0)).toBe(true);continue
    }
    expect(m[0]).toBeCloseTo(['mute','ignoreSolo'].includes(variant)?v:0,6)
    expect(m[2]).toBeCloseTo(variant==='mute'?0:['busSolo','returnSolo'].includes(variant)?v*.5:v,6)
    expect(m[8]).toBeCloseTo(.1,6)
    expect(m[4]).toBeCloseTo(['mute','ignoreSolo'].includes(variant)?v*.75:variant==='busSolo'?v*.5:0,6)
  }
  await mkdir(out, { recursive: true })
  await writeFile(join(out, 'tones.json'), JSON.stringify({ matrix, max, loud,policy }, null, 2))
  console.log('MAX', max, loud)
}, 60000)
test('Sustained stereo summation', async () => {
  const rows = []
  for (const count of [4, 8, 16, 32, 64]) {
    let b: Board = {
      schemaVersion: 1,
      target: -16,
      bypass: false,
      sidechains: [],
      groups: [],
      channels: [
        ...Array.from({ length: count }, (_, i) => makeChannel('T' + i, 'Tone', 'track')),
        makeChannel('MASTER', 'Master', 'master')
      ]
    }
    for (let i = 0; i < 4; i++)
      b = createBus(
        b,
        'Bus',
        'bus',
        b.channels.filter((x, j) => x.type === 'track' && j % 4 === i).map((x) => x.id),
        'B' + i
      )
    b = createBus(b, 'Echo', 'return', [], 'R')
    b.channels.at(-2)!.inserts = [makeEffect('delay')]
    for (const c of b.channels.slice(0, count)) {
      c.lanes = [{ hz, path: 'fader', points: [dot(0, -9), dot(hz * 10, -2)] }]
      c.sends = [
        { id: 's', target: 'R', gainDb: -12, mode: 'post', pan: 0, enabled: true, muted: false, slot: 0 }
      ]
    }
    const e = new MixerEngine(b, hz)
    const n = 9600,
      x = Float32Array.from({ length: 2 * n }, (_, i) => 0.001 * Math.sin(i / 5))
    const a = saveSnapshot(b, 'A', true)
    const start = performance.now(),
      cpu = process.cpuUsage()
    let missed = 0,
      rss = 0,
      max = 0
    for (let j = 0; j < 50; j++) {
      const t = performance.now()
      if (j % 5 === 0) {
        const next = restore(b, a)
        next.channels[0].output = 'B' + (j % 4)
        e.update(next)
      }
      const input: Signals = new Map(
        b.channels.slice(0, count).map((c) => [c.id, { mono: false, data: x.slice() }])
      )
      const r = e.process(input, j * n, n, [{}, {}])
      expect(r[5]).not.toBe(0)
      const ms = performance.now() - t
      max = Math.max(ms, max)
      if (ms > 200) missed++
      rss = Math.max(process.memoryUsage().rss, rss)
    }
    const wall = performance.now() - start,
      usage = process.cpuUsage(cpu)
    rows.push({
      count,
      wall,
      max,
      missed,
      rssMiB: rss / 2 ** 20,
      oneCorePercent: (usage.user + usage.system) / wall / 10
    })
  }
  await mkdir(out, { recursive: true })
  await writeFile(join(out, 'perf.json'), JSON.stringify(rows, null, 2))
  console.log(rows)
}, 180000)
