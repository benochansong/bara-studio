import { test } from 'vitest'
import { example, type Spec } from './examplePipeline'
import { active, type Project } from '../src/shared/project'
import { makeCue, emptyBook } from '../src/shared/subtitles/model'
import { palette, roles } from '../src/shared/audio/model'
import { validate } from '../src/renderer/src/history/content'
import { boardFor, createBus, writeBoard } from '../src/shared/mixer/board'
import { makeEffect, type Channel, type Board, type Snapshot } from '../src/shared/mixer/schema'
const names = [
  'Narration',
  'Background Music',
  'Sound Effects',
  'Ambient Sound',
  'Additional Dialogue',
  'Additional Effects'
]
const buses = ['Voice Bus', 'Music Bus', 'FX Bus', 'Ambient Bus', 'Dialogue Bus', 'Effects Bus']
const hz = 48000
function lane(c: Channel, path: string, values: number[][], hold = false) {
  c.lanes.push({
    path,
    hz,
    points: values.map(([t, valueDb]) => ({
      id: crypto.randomUUID(),
      sample: Math.round(t * hz),
      valueDb,
      mode: hold ? 'hold' : 'linear'
    }))
  })
}
function send(c: Channel, target: string, gainDb: number, pre = false) {
  const s = {
    id: crypto.randomUUID(),
    target,
    enabled: true,
    muted: false,
    slot: c.sends.length,
    mode: pre ? ('pre' as const) : ('post' as const),
    gainDb,
    pan: 0
  }
  c.sends.push(s)
  return 'send/' + s.id
}
function shot(data: Board, name: string): Snapshot {
  return {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name,
    includeAutomation: true,
    createdAt: new Date().toISOString(),
    description: 'Mixer reference',
    data: structuredClone(data)
  }
}
const wav = { format: 'wav', audio: 'pcm_s24le', sample: hz, channels: 2 } as const
function stem(name: string, id: string, seconds = 60): Spec[number] {
  return [
    name.replaceAll(' ', '_'),
    wav,
    seconds * 30,
    [],
    0,
    undefined,
    { mixerTap: { ids: [id], stage: 'postPan' } }
  ]
}
function finish(p: Project, b: Board, snapshots: Snapshot[] = []) {
  Object.assign(active(p), writeBoard(active(p), b, snapshots))
  validate(p)
  return p
}
for (const long of [true, false])
  test(
    long ? 'Mixer longform' : 'Mixer stems',
    async () => {
      const id = long ? 'BARA_AUDIO_MIXER_LONGFORM' : 'BARA_AUDIO_MIXER_DEMO',
        d = long ? 1200 : 60
      const list: Spec = [
        ['Master_Mix', wav, d * 30],
        [id, { ab: 256, crf: 19 }, d * 30]
      ]
      if (!long)
        list.push(
          ...names.map((name, i) => stem(name, 'A' + (i + 1))),
          ...buses.slice(0, 4).map((name, i) => stem(name, 'B' + (i + 1))),
          stem('Delay Return', 'R1'),
          stem('Additional Return', 'R2')
        )
      await example(
        id,
        (put) => {
          put('Reference', 'V1', 0, d, 0, 1, false, long ? { opacity: 98, x: 2 } : undefined)
          put('Pulse', 'A1', 0, d)
          put('Music', 'A2', 0, d)
          put('Chime', 'A3', 0, 1)
          put('Air', 'A4', 0, d)
        },
        list,
        false,
        (p) => {
          p.name = id
          const seq = active(p)
          const all = seq.tracks.filter((t) => t.kind === 'audio')
          const ref = all[2].clips[0]
          for (let i = 4; i < (long ? 16 : 6); i++) {
            const t = { ...all[2], id: 'A' + (i + 1), clips: [] }
            all.push(t)
            seq.tracks.push(t)
          }
          const fx = all.filter((_, i) => i === 2 || i > 3)
          all.forEach((t, i) => {
            t.name = names[i] ?? 'Accent ' + (i + 1)
            t.role = i === 5 ? 'effects' : (roles[i] ?? 'foley')
            t.color = palette[i % palette.length]
            if (fx.includes(t)) t.clips = []
          })
          for (let i = 0; i < (long ? 497 : 120); i++) {
            const t = fx[i % fx.length]
            t.clips.push({
              ...ref,
              trackId: t.id,
              id: crypto.randomUUID(),
              startFrame: long ? Math.floor((i * 1198) / 497) * 30 + 9 : i * 14 + 8,
              linkedGroupId: undefined
            })
          }
          seq.captions = emptyBook(seq)
          seq.captions.mode = long ? 'embed' : 'off'
          const t = seq.captions.tracks[0]
          t.cues = Array.from({ length: long ? 20 : 12 }, (_, i) => ({
            ...makeCue(
              t.id,
              'Mix ' + (i + 1),
              i * (long ? 1800 : 150) + 15,
              i * (long ? 1800 : 150) + 90,
              'Estimated'
            ),
            audioId: all[0].clips[0].id
          }))
          let b = boardFor(seq)
          const routes = [1, 2, 3, 4, long ? 5 : 1, long ? 6 : 3]
          buses.slice(0, long ? 6 : 4).forEach((name, i) => {
            b = createBus(
              b,
              name,
              'bus',
              all.filter((_, j) => (routes[j] ?? 3) === i + 1).map((t) => t.id),
              'B' + (i + 1)
            )
          })
          b = createBus(
            createBus(b, 'Delay Return', 'return', [], 'R1'),
            'Additional Return',
            'return',
            [],
            'R2'
          )
          const c = (id: string) => b.channels.find((x) => x.id === id)!
          c('MASTER').name = 'Master Output'
          c('R1').inserts.push({ ...makeEffect('delay'), value: 240 })
          c('R2').inserts.push({ ...makeEffect('width'), value: 175 })
          send(c('A4'), 'R2', -16, true)
          c('A4').faderDb = -12
          c('A5').faderDb = -12
          c('A6').faderDb = -10
          c('B3').faderDb = -5
          if (long) {
            lane(
              c('A2'),
              'fader',
              Array.from({ length: 1201 }, (_, i) => [i, -9 + 3 * Math.sin(i * 0.12)])
            )
            send(c('A2'), 'R1', -15)
            send(c('B3'), 'R1', -18)
            for (const t of fx) c(t.id).faderDb = -14
            return finish(p, b)
          }
          const a = c('A1'),
            m = c('A2')
          lane(a, 'fader', [
            [0, 0],
            [5, 0],
            [7, -12],
            [9.99, 0],
            [25, 0],
            [28, -20],
            [30, 0]
          ])
          lane(a, 'pan', [
            [0, 0],
            [10, -100],
            [12.5, 0],
            [14.99, 100],
            [15, 0]
          ])
          lane(c('B3'), 'width', [
            [0, 100],
            [15, 0],
            [19, 200],
            [20, 100]
          ])
          for (const x of b.channels.filter((x) => x.type === 'track' && x !== a))
            lane(
              x,
              'mute',
              [
                [0, 0],
                [20, 1],
                [25, 0]
              ],
              true
            )
          lane(c('B1'), 'fader', [
            [0, 0],
            [30, 0],
            [32, -9],
            [34.9, 0]
          ])
          lane(c('B2'), 'fader', [
            [0, 0],
            [35, 0],
            [38, -24],
            [40, 0]
          ])
          lane(
            c('A3'),
            send(c('A3'), 'R1', -3),
            [
              [0, -120],
              [40, -3],
              [45, -120]
            ],
            true
          )
          lane(
            m,
            'fader',
            [
              [0, -5],
              [45, -6],
              [47.5, -22],
              [50, -5]
            ],
            true
          )
          lane(c('MASTER'), 'fader', [
            [0, 0],
            [55, 0],
            [59, -40],
            [60, -120]
          ])
          const full = shot(b, 'A · Full'),
            solo = shot(b, 'B · Narration')
          solo.data.channels.find((x) => x.id === 'A1')!.solo = true
          return finish(p, b, [full, solo])
        }
      )
    },
    7200000
  )

test('Routing tones', async () => {
  const id = 'BARA_AUDIO_ROUTING_TEST'
  await example(
    id,
    (put) => {
      for (let i = 1; i <= 4; i++) put('Sig' + i, 'A' + i, 0, 4)
    },
    [
      ['Master_Mix', wav, 120],
      ...['B1', 'B2', 'R1', 'R2', 'A5', 'A6', 'A7', 'A8'].map((id) => stem(id, id, 4))
    ],
    false,
    (p) => {
      p.name = id
      const seq = active(p),
        orig = seq.tracks.find((t) => t.id === 'A1')!
      if (orig.clips[0].type !== 'audio') throw Error('source')
      for (let i = 5; i <= 8; i++) {
        const a = p.mediaAssets.find((a) => a.name === 'Sig' + i + '.wav')!,
          trackId = 'A' + i
        seq.tracks.push({
          ...orig,
          id: trackId,
          name: 'Signal ' + i,
          clips: [{ ...orig.clips[0], id: crypto.randomUUID(), trackId, assetId: a.id, name: a.name }]
        })
      }
      let b = createBus(boardFor(seq), 'Tones', 'bus', ['A2', 'A3'], 'B1')
      b = createBus(b, 'Nested', 'submix', ['B1', 'A4'], 'B2')
      b = createBus(b, 'Pre', 'return', [], 'R1')
      b = createBus(b, 'Post', 'return', [], 'R2')
      const c = (id: string) => b.channels.find((x) => x.id === id)!
      send(c('A2'), 'R1', -6.0206, true)
      send(c('A3'), 'R2', -6.0206)
      c('A2').faderDb = c('A3').faderDb = -6.0206
      c('A4').phaseInvert = true
      c('A6').soloSafe = true
      return finish(p, b)
    }
  )
}, 600000)

test('64 concurrent tracks and aligned stems', async () => {
  const { mkdir, copyFile, stat, readFile } = await import('node:fs/promises')
  const { resolve } = await import('node:path')
  const id = 'BARA_AUDIO_STEM_64',
    dir = resolve('test-output', id, 'Media')
  await mkdir(dir, { recursive: true })
  await copyFile(
    resolve('test-output/BARA_AUDIO_ROUTING_TEST/Media/Sig1.wav'),
    resolve(dir, 'Sig1.wav'),
    1
  ).catch((e: NodeJS.ErrnoException) => {
    if (e.code !== 'EEXIST') throw e
  })
  const ids = Array.from({ length: 64 }, (_, i) => 'A' + (i + 1))
  const list: Spec = ids.map((x) => [
    x,
    wav,
    60,
    [x],
    0,
    undefined,
    { mixerTap: { ids: [x], stage: 'postPan' } }
  ])
  list.unshift(['Master_Mix', wav, 60])
  await example(
    id,
    (put) => put('Sig1', 'A1', 0, 2),
    list,
    false,
    (p) => {
      const s = active(p),
        a = s.tracks.find((t) => t.id === 'A1')!
      s.tracks = s.tracks.filter((t) => t.kind !== 'audio')
      for (const [i, x] of ids.entries())
        s.tracks.push({
          ...a,
          id: x,
          name: x,
          volume: -24 - i * 0.1,
          clips: [{ ...a.clips[0], trackId: x, id: crypto.randomUUID() }]
        })
      let b = boardFor(s)
      for (let i = 0; i < 4; i++)
        b = createBus(b, 'Section ' + (i + 1), 'submix', ids.slice(i * 16, i * 16 + 16))
      p.name = id
      return finish(p, b)
    }
  )
  const dirOut = resolve(dir, '../Exports')
  const summed = new Int32Array(2 * 2 * hz)
  let max = 0
  for (const x of [...ids, 'Master_Mix']) {
    const f = resolve(dirOut, x + '.wav')
    if ((await stat(f)).size < 576044) throw Error('size')
    const data = await readFile(f)
    const first = data.readIntLE(data.indexOf('data') + 8 + 54 * 6, 3)
    if (first <= 0) throw Error('silent')
    const offset = data.indexOf('data') + 8
    for (let i = 0; i < summed.length; i++) {
      const v = data.readIntLE(offset + i * 3, 3)
      if (x === 'Master_Mix') max = Math.max(max, Math.abs(v - summed[i]))
      else summed[i] += v
    }
  }
  console.log('64 STEM MAX ERROR', max)
  if (max > 64) throw Error('alignment')
}, 1200000)
