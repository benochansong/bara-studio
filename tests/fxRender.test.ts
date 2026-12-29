import { test } from 'vitest'
import { mkdir, copyFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { example, type Spec } from './examplePipeline'
import { makeFX as fx, effectPath, bell } from '../src/shared/fx/model'
import { active, type Project } from '../src/shared/project'
import { boardFor, createBus, writeBoard } from '../src/shared/mixer/board'
import type { Board, Effect, Channel } from '../src/shared/mixer/schema'
import { roles, palette } from '../src/shared/audio/model'
import { validate } from '../src/renderer/src/history/content'
import { dot } from '../src/shared/mixer/automation'
const sample = 48000
const wav = { format: 'wav', audio: 'pcm_s24le', sample, channels: 2 } as const
const names = [
  'Narration',
  'Background Music',
  'Sound Effects',
  'Ambient Sound',
  'Additional Dialogue',
  'Additional Effects'
]
function send(c: Channel, target: string, gainDb: number) {
  c.sends.push({
    id: crypto.randomUUID(),
    target,
    gainDb,
    mode: 'post',
    slot: c.sends.length,
    muted: false,
    enabled: true,
    pan: 0
  })
}
function finish(p: Project, b: Board) {
  Object.assign(active(p), writeBoard(active(p), b))
  validate(p)
  return p
}
function eq(...g: number[]): Effect {
  return {
    ...fx('parametric'),
    bands: g.map((v, i) => bell([250, 3200, 10000][i], v, [1.2, 1, 0.707][i], i === 2 ? 'highShelf' : 'bell'))
  }
}
function list(id: string, d: number): Spec {
  return [
    [id, wav, d * 30],
    [id, { ab: 256, crf: 19 }, d * 30]
  ]
}
test('FX longform', async () => {
  const id = 'BARA_AUDIO_EFFECTS_LONGFORM',
    d = 1200
  const dest = resolve('test-output', id, 'Media')
  await mkdir(dest, { recursive: true })
  for (const name of ['Reference.mp4', 'Pulse.wav', 'Music.wav', 'Air.wav', 'Chime.wav'])
    await copyFile(
      resolve('test-output/BARA_AUDIO_MIXER_LONGFORM/Media', name),
      resolve(dest, name),
      1
    ).catch((e: NodeJS.ErrnoException) => {
      if (e.code !== 'EEXIST') throw e
    })
  await example(
    id,
    (put) => {
      put('Reference', 'V1', 0, d)
      put('Pulse', 'A1', 0, d)
      put('Music', 'A2', 0, d)
      put('Chime', 'A3', 0, 1)
      put('Air', 'A4', 0, d)
    },
    list(id, d),
    false,
    (p) => {
      p.name = id
      const seq = active(p),
        all = seq.tracks.filter((t) => t.kind === 'audio'),
        ref = all[2].clips[0]
      for (const i of [5, 6]) {
        const t = { ...all[2], id: 'A' + i, clips: [] }
        all.push(t)
        seq.tracks.push(t)
      }
      all.forEach((t, i) => {
        t.name = names[i]
        t.role = roles[i]
        t.color = palette[i]
        if ([2, 4, 5].includes(i))
          t.clips = Array.from({ length: 120 }, (_, j) => ({
            ...ref,
            trackId: t.id,
            id: crypto.randomUUID(),
            startFrame: j * 300 + i * 30 + 9,
            linkedGroupId: undefined
          }))
      })
      let b = createBus(boardFor(seq), 'Space', 'return', [], 'R1')
      b = createBus(b, 'Repeat', 'return', [], 'R2')
      const c = (id: string) => b.channels.find((q) => q.id === id)!
      const music = c('A2'),
        filter = eq(-2, 1, 2)
      music.inserts = [filter, fx('compressor', { threshold: -28, ratio: 2 })]
      music.lanes = ['fader', effectPath(filter.id, '1.gain')].map((path, i) => ({
        path,
        hz: sample,
        points: Array.from({ length: 1201 }, (_, j) =>
          dot(j * sample, (i ? 0 : -13) + 3 * Math.sin(j * 0.12))
        )
      }))
      c('A3').inserts = [fx('gate'), eq(1, -2)]
      c('A4').inserts = [fx('reduce', { reduction: 7, noise: -40 })]
      c('A5').inserts = [fx('compressor'), fx('highPass')]
      c('A6').inserts = [fx('graphic10', { g3: 3, g6: -3 })]
      for (const x of ['A3', 'A4', 'A5', 'A6']) c(x).faderDb = -16
      send(music, 'R1', -18)
      send(c('A3'), 'R2', -15)
      send(c('A5'), 'R1', -14)
      c('R1').inserts = [fx('room', { decay: 1.2 }, 100)]
      c('R2').inserts = [fx('pingPong', { time: 310, right: 225 }, 100)]
      c('MASTER').inserts = [fx('limiter')]
      return finish(p, b)
    }
  )
}, 7200000)

import { preset, voice } from '../src/shared/fx/presets'
import { capture } from '../src/shared/fx/fft'
import { engineRoot } from '../src/main/engine/binary'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
function stem(name: string, id: string, d: number): Spec[number] {
  return [name, wav, d * 30, [], 0, undefined, { mixerTap: { ids: [id], stage: 'postPan' } }]
}
for (const demo of [true, false])
  test(
    demo ? 'FX demo' : 'FX voices',
    async () => {
      const id = demo ? 'BARA_AUDIO_EFFECTS_DEMO' : 'BARA_VOICE_ENHANCEMENT_TEST'
      const raw = execFileSync(
        join(engineRoot(process.cwd(), false), 'ffmpeg.exe'),
        [
          '-v',
          'error',
          '-i',
          resolve('test-output', id, 'Media/Speech.wav'),
          '-t',
          '1',
          '-ac',
          '2',
          '-f',
          'f32le',
          'pipe:1'
        ],
        { windowsHide: true }
      )
      const reduce = {
        ...fx('reduce', { reduction: 12, adaptive: 0 }),
        profile: capture(new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4), sample, 1024)
      }
      const chains: Effect[][] = demo
        ? [
            [],
            [eq(-6, 4, 1)],
            [fx('graphic10', { g2: 4, g7: -5 })],
            [fx('compressor', { threshold: -23, ratio: 4 })],
            [fx('limiter', { threshold: -10, ceiling: -10 })],
            [fx('gate', { threshold: -29, range: 24 })],
            [reduce],
            [fx('deEsser', { range: 10 })],
            [fx('room', { decay: 2.1 }, 36)],
            [fx('stereoDelay', { time: 240, right: 365, feedback: 36 }, 34)],
            preset(4, 0),
            voice(2)
          ]
        : [
            [],
            [eq(-2, 2, 1)],
            [fx('compressor')],
            [reduce],
            [fx('deEsser', { range: 10 })],
            voice(2),
            [fx('deHum'), reduce, ...voice(2)]
          ]
      const labels = demo
        ? ['Voice_Effects', 'Music_Effects', 'Sound_Effects', 'Ambient_Effects']
        : ['Original', 'EQ', 'Compressed', 'Noise_Reduced', 'DeEssed', 'Enhanced', 'Final_Mix'].map(
            (v) => 'Voice_' + v
          )
      const outputs = labels.map((v, i) => stem(v, 'A' + (i + 1), demo ? 120 : 10))
      if (demo) outputs.unshift(...list(id, 120), ['Master_Effects_Mix', wav, 3600])
      await example(
        id,
        (put) => {
          if (demo) {
            put('Reference', 'V1', 0, 120)
            put('Music', 'A2', 0, 120)
            put('Sync', 'A3', 0, 120)
            put('Air', 'A4', 0, 120)
            for (let i = 0; i < 12; i++) {
              const c = put('Speech', 'A1', i * 10, 10)
              if (c.type === 'audio') c.audio.rack = chains[i]
            }
          } else put('Speech', 'A1', 0, 10)
        },
        outputs,
        false,
        (p) => {
          p.name = id
          const seq = active(p),
            orig = seq.tracks.find((t) => t.id === 'A1')!
          if (!demo) {
            seq.tracks = seq.tracks.filter((t) => t.kind !== 'audio')
            labels.forEach((name, i) => {
              const trackId = 'A' + (i + 1)
              seq.tracks.push({
                ...orig,
                id: trackId,
                name,
                clips: [{ ...orig.clips[0], id: crypto.randomUUID(), trackId }]
              })
            })
          }
          const b = boardFor(seq)
          const c = (id: string) => b.channels.find((q) => q.id === id)!
          labels.forEach((name, i) => {
            const t = c('A' + (i + 1))
            t.name = name
            if (!demo) t.inserts = chains[i]
          })
          if (demo) {
            c('A1').faderDb = -4
            c('A2').inserts = [fx('bass', { boost: 2 })]
            c('A4').inserts = [fx('autoPan')]
            c('MASTER').inserts = [fx('limiter')]
          } else c('MASTER').faderDb = -18
          return finish(p, b)
        }
      )
    },
    1800000
  )
