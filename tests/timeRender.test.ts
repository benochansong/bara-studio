import { test } from 'vitest'
import { example } from './examplePipeline'
import { active, type TimelineClip as Clip, type Project } from '../src/shared/project'
import { defaults, type Mapping } from '../src/shared/time/model'
import { key } from '../src/shared/time/curves'
import { emptyBook, makeCue } from '../src/shared/subtitles/model'
const demo = 'BARA_TIME_REMAP_DEMO',
  audio = 'BARA_SPEED_AUDIO_TEST',
  long = 'BARA_TIME_LONGFORM'
function mapped(
  c: Clip,
  length: number,
  o: Partial<Mapping>,
  method: Mapping['interpolation']['method'] = 'sample',
  from = 0
) {
  c.sourceSeconds = { start: from, end: from + length }
  c.sourceInFrame = Math.floor(from * 30)
  c.sourceOutFrame = Math.ceil((from + length) * 30)
  const m = defaults(c.durationFrames)
  m.interpolation.method = method
  c.remap = { ...m, ...o }
  return c
}
function captions(p: Project, labels: string[], length: number) {
  const s = active(p)
  const b = emptyBook(s)
  s.captions = b
  labels.forEach((l, i) => {
    const cue = makeCue('S1', l, i * length, (i + 1) * length)
    cue.styleId = 6
    b.tracks[0].cues.push(cue)
  })
  return p
}
const labels = [
  'Normal  ·  1×',
  'Slow  ·  0.5×',
  'Slow  ·  0.25×',
  'Fast  ·  2×',
  'Fast  ·  5×',
  'Reverse',
  'Freeze  ·  F 90',
  'Speed ramp',
  'Boomerang',
  'Frame blending',
  'Optical flow',
  'Freeze & resume'
]
const ramp = () => [key(0, 0.5, 'ease-in-out'), key(75, 2, 'ease-in-out'), key(150, 0.5)]
test('Time demo', async () => {
  await example(
    demo,
    (put) => {
      put('Reference', 'A1', 0, 60)
      labels.forEach((_, i) => {
        const c = put('Motion', 'V1', 5 * i, 5)
        if (i <= 4) {
          const rate = [1, 0.5, 0.25, 2, 5][i]
          mapped(c, 5 * rate, { rate })
        }
        if (i === 5) mapped(c, 5, { reverse: true })
        if (i === 6) mapped(c, 5, { mode: 'freeze', anchor: 3 })
        if (i === 7) mapped(c, 6.25, { mode: 'speed', keys: ramp() })
        if (i === 8) mapped(c, 76 / 30, { mode: 'ping' })
        if (i === 9 || i === 10) mapped(c, 2.5, { rate: 0.5 }, i === 9 ? 'blend' : 'flow')
        if (i === 11)
          mapped(c, 3, { mode: 'time', keys: [key(0, 0), key(45, 1.5), key(105, 1.5), key(150, 3)] })
      })
    },
    [
      [demo, { width: 1920, height: 1080, fps: '30', crf: 16 }, 1800],
      [demo + '_4K', { width: 3840, height: 2160, fps: '24' }, 1110, [], 1050],
      [demo + '_QHD', { width: 2560, height: 1440, fps: '25' }, 810, [], 750],
      [demo + '_square', { width: 1080, height: 1080, fps: '60' }, 1360, [], 1350],
      [demo + '_vertical', { width: 1080, height: 1920, fps: '50' }, 1260, [], 1200],
      [demo + '_fraction', { width: 1280, height: 720, fps: '30000/1001' }, 1650, [], 1500]
    ],
    false,
    (p) => {
      p.name = demo
      return captions(p, labels, 150)
    }
  )
}, 1200000)
test('Time audio', async () => {
  const names = [
    '0.5× pitch',
    '2× pitch',
    '4× pitch',
    '0.5× varispeed',
    '2× varispeed',
    'Reverse',
    'Freeze',
    'Variable tempo'
  ]
  await example(
    audio,
    (put) => {
      names.forEach((_, i) => {
        for (const c of [put('Motion', 'V1', i * 5, 5), put('Pilot', 'A1', i * 5, 5)]) {
          const rate = [0.5, 2, 4, 0.5, 2, 1, 1, 1][i]
          mapped(c, i === 7 ? 6.25 : 5 * rate, {
            rate,
            audio: i === 3 || i === 4 ? 'varispeed' : 'pitch',
            reverse: i === 5,
            mode: i === 6 ? 'freeze' : i === 7 ? 'speed' : 'constant',
            keys: i === 7 ? ramp() : [],
            anchor: i === 6 ? 2 : 0
          })
          c.linkedGroupId = 'pair' + i
        }
      })
    },
    [[audio, { width: 1280, height: 720, fps: '30' }, 1200]],
    false,
    (p) => {
      p.name = audio
      return captions(p, names, 150)
    }
  )
}, 1200000)
test('Time longform', async () => {
  await example(
    long,
    (put) => {
      put('Long', 'A1', 0, 1200)
      for (let i = 0; i < 120; i++) {
        if (i % 5 === 0 || i === 119) {
          const c = put('Motion', 'V1', i * 10, 10)
          const rate = [0.5, 1, 2, 0.8][Math.floor(i / 5) % 4]
          mapped(c, rate * 10, { rate, reverse: i % 15 === 0 })
        } else put('Still' + (i % 5), 'V1', i * 10, 10)
      }
    },
    [[long, { width: 1280, height: 720, fps: '30', crf: 20 }, 36000]],
    false,
    (p) => {
      p.name = long
      return captions(
        p,
        Array.from({ length: 120 }, (_, i) => 'SYNC   /   ' + (i + 1) + '    ·    ' + i * 10 + ' s'),
        300
      )
    }
  )
}, 3600000)

import { createTimeRemapPlan, applyTimeRemapPlan } from '../src/shared/time/plan'
import { style } from '../src/shared/time/presets'
import { standard } from '../src/shared/transitions/registry'
import { cuts, place } from '../src/shared/transitions/timing'
import { encode } from '../src/main/services/files'
import { writeFileSync } from 'node:fs'
test('Narration match', async () => {
  const name = 'BARA_DURATION_MATCH_TEST'
  await example(
    name,
    (put) => {
      put('Reference', 'A1', 0, 60)
      let n = 0
      for (let i = 0; i < 10; i++) {
        const d = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10][i]
        put('Motion', 'V1', n, d, 1)
        n += d
        if (i % 2) {
          put('Still' + Math.floor(i / 2), 'V1', n, 2)
          n += 2
        }
      }
    },
    [[name, { width: 1920, height: 1080, fps: '30' }, 1800]],
    false,
    (p) => {
      p.name = name
      captions(
        p,
        Array.from({ length: 12 }, (_, i) => 'Narration   ·   ' + (i + 1) + ' / 12'),
        150
      )
      const s = active(p)
      s.transitions = cuts(s)
        .slice(0, 4)
        .map((x) => place(p, x, { ...standard(1, 14), hold: true }))
      writeFileSync('verification/time/before.barastudio', encode(p))
      const targets = s.tracks.find((t) => t.id === 'V1')!.clips
      const plan = createTimeRemapPlan(p, 0, {
        ids: targets.map((c) => c.id),
        action: 'match',
        frames: 1800,
        match: style(),
        settings: defaults(150),
        referenceAudioId: s.tracks.find((t) => t.id === 'A1')!.clips[0].id
      })
      if (plan.conflicts.length) throw Error(plan.conflicts.join('/'))
      return applyTimeRemapPlan(plan, p, 0)
    }
  )
}, 1200000)

import { freshGrade } from '../src/shared/color/model'
test('PTS diagnostics', async () => {
  const name = 'BARA_TIME_DIAGNOSTICS'
  await example(
    name,
    (put) => {
      const x = mapped(put('Motion', 'V1', 0, 3), 3, { reverse: true })
      const g = freshGrade(x.id)
      g.basic.exposure = -5
      const point = (i: number) => ({ time: i / 30, x: (64 + i * 4) / 640, y: 208 / 360, w: 0.14, h: 0.42 })
      g.mask = {
        kind: 'tracking',
        x: 0.5,
        y: 0.5,
        w: 0.1,
        h: 0.4,
        positions: [point(0), point(89)],
        reviewed: true,
        invert: false,
        feather: 0,
        opacity: 1
      }
      x.grades = [g]
      mapped(put('Motion', 'V1', 3, 3), 1, { mode: 'loop' })
      mapped(put('Motion', 'V1', 6, 3), 1.5, { rate: 0.5 }, 'motion')
      mapped(put('Variable', 'V1', 9, 4), 4, {})
      for (const [j, rate] of [120, 240].entries()) {
        const c = mapped(put('Rate' + rate, 'V1', 13 + j * 2, 2), 2, {})
        c.sourceRate = { num: rate, den: 1 }
        c.sourceOutFrame = rate * 2
      }
      mapped(put('Motion', 'V1', 17, 1), 30, { rate: 100 }).durationFrames = 9
      mapped(put('Motion', 'V1', 18, 2), 0.02, { rate: 0.01 })
    },
    [
      [name, { width: 1280, height: 720, fps: '30' }, 519],
      [name + '_extreme', { width: 1280, height: 720, fps: '30' }, 600, [], 540]
    ],
    false,
    (p) => {
      p.name = name
      return p
    }
  )
}, 600000)
