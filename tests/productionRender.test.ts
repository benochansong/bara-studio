import { test } from 'vitest'
import { example } from './examplePipeline'
import { active, type Project, type TimelineClip } from '../src/shared/project'
import { defaults, type Mapping } from '../src/shared/time/model'
import { emptyBook, makeCue } from '../src/shared/subtitles/model'
import { freshGrade } from '../src/shared/color/model'
import { preset as camera } from '../src/shared/camera/presets'
import { standard } from '../src/shared/transitions/registry'
import { cuts, place } from '../src/shared/transitions/timing'
import { template } from '../src/shared/titles/templates'
import { titleClip } from '../src/shared/titles/plan'
export function mapTime(c: TimelineClip, source: number, settings: Partial<Mapping>) {
  c.sourceSeconds = { start: 0, end: source }
  c.sourceInFrame = 0
  c.sourceOutFrame = Math.round(source * 30)
  c.remap = { ...defaults(c.durationFrames), ...settings }
}
export function addTitle(
  p: Project,
  value: string,
  seconds: number,
  length: number,
  x = 0.38,
  y = 0.12,
  size = 42,
  w = 0.64,
  track = 'V4'
) {
  const f = template(1, value)
  f.size = size
  f.color = '#ffffff'
  f.design.align = 'left'
  Object.assign(f.design.box, { x, y, w })
  const c = titleClip(f, track, seconds * 30, length * 30)
  active(p)
    .tracks.find((t) => t.id === track)!
    .clips.push(c)
  return c
}
const long = 'BARA_STUDIO_LONGFORM_20MIN'
test('Production longform', async () => {
  await example(
    long,
    (put) => {
      for (const [i, name] of ['Test pulse', 'Bed', 'Cue', 'Air'].entries()) put(name, 'A' + (i + 1), 0, 1200)
      put('Second', 'V5', 0, 1200, 0, 1, false, { scaleX: 5, scaleY: 5, x: 888, y: -488 })
      for (let i = 0; i < 50; i++) {
        const at = i * 24
        put('Signal' + 2 * i, 'V1', at, 8)
        put('Signal' + (2 * i + 1), 'V1', at + 8, 8)
        const c = put('Orbit', 'V1', at + 16, 8)
        if (i % 3 === 0) mapTime(c, 4, { rate: 0.5, reverse: i % 2 === 0 })
      }
    },
    [[long, { width: 1920, height: 1080, fps: '30', crf: 20 }, 36000]],
    false,
    (p) => {
      p.name = long
      const s = active(p),
        book = emptyBook(s)
      s.captions = book
      for (const [i, track] of s.tracks.filter((t) => t.kind === 'audio').entries())
        track.name = ['Narration · test pulse', 'Background Music', 'Sound Effects', 'Ambient'][i]
      for (let i = 0; i < 20; i++)
        addTitle(p, 'CHAPTER    ' + String(i + 1).padStart(2, '0') + '      /      신호와 움직임', i * 60, 6)
      for (let i = 0; i < 300; i++) {
        const cue = makeCue(
          'S1',
          '신호 ' +
            String(i + 1).padStart(3, '0') +
            '    ·    ' +
            [
              '파형의 윤곽을 따라갑니다.',
              '작은 변화를 한 장면에 담았습니다.',
              '색과 곡선으로 패턴을 표시합니다.',
              '모양이 조금씩 달라집니다.',
              '움직임의 속도를 비교합니다.',
              '위치는 프레임에 따라 달라집니다.'
            ][i % 6],
          120 * i,
          120 * i + 114
        )
        cue.styleId = 6
        book.tracks[0].cues.push(cue)
      }
      const visual = s.tracks.find((t) => t.id === 'V1')!
      for (const [i, c] of visual.clips.filter((c) => c.type === 'image').entries()) {
        if (i % 5 === 0) c.camera = camera(1, c.durationFrames, p.settings, 30, 'sample')
        const g = freshGrade(c.id)
        g.basic.saturation = 105 + (i % 5)
        if (i % 3 === 0)
          g.mask = {
            kind: 'ellipse',
            x: 0.68,
            y: 0.5,
            w: 0.52,
            h: 0.86,
            feather: 0.15,
            opacity: 1,
            invert: false
          }
        c.grades = [g]
      }
      s.transitions = cuts(s)
        .filter((v) => v.track.id === 'V1' && v.out?.type === 'image' && v.into?.type === 'image')
        .map((c) => place(p, c, standard(1, 15)))
      return p
    }
  )
}, 5400000)

import { key } from '../src/shared/time/curves'
import { highlightDefaults, animate } from '../src/shared/subtitles/styles'
import { estimateWords } from '../src/shared/subtitles/timing'
import { makePlane } from '../src/shared/camera/model'
import { baseCounter } from '../src/shared/titles/model'
import { withKey } from '../src/shared/color/curves'
import { readFileSync } from 'node:fs'
const demo = 'BARA_STUDIO_PRODUCTION_DEMO'
function ramp(c: TimelineClip) {
  mapTime(c, 12.5, {
    mode: 'speed',
    keys: [key(0, 0.5, 'ease-in-out'), key(150, 2, 'ease-in-out'), key(300, 0.5)]
  })
}
const chapters = ['인공지능', '로봇 자동화', '미래 모빌리티', '친환경 에너지', '우주 산업']
const topics = ['형태를 읽다', '움직임을 익히다', '경로를 찾다', '전기를 모으다', '지구를 보다']
function score(c: TimelineClip, len = 4) {
  if (c.type === 'audio') Object.assign(c.audio, { fadeIn: 1, fadeOut: len })
}
function decorate(p: Project, lines: string[], short = false) {
  const s = active(p),
    b = emptyBook(s)
  s.captions = b
  for (const [i, text] of lines.entries()) {
    const cue = makeCue('S1', text, i * 150 + 9, i * 150 + 144, 'Estimated')
    cue.styleId = 6
    if ((i >= 2 && i < 8) || short) {
      cue.highlight = { ...highlightDefaults, mode: 'current', effect: 'color', active: '#73ffdf' }
      cue.wordTimings = estimateWords(cue, p.settings.frameRate)
    }
    if (short) cue.position = { x: 0.48, y: 0.815 }
    if (i >= 20 && i < 26) cue.animation = { enter: animate(2, 8), exit: animate(1, 6) }
    b.tracks[0].cues.push(cue)
  }
  return s
}
test('Production feature', async () => {
  await example(
    demo,
    (put) => {
      put('Narration', 'A1', 0, 180)
      for (const [i, k] of ['BackgroundMusic', 'SoundEffects', 'Ambient'].entries())
        score(put(k, 'A' + (i + 2), 0, 180))
      put('Card0', 'V1', 0, 10)
      put('Scene1', 'V1', 10, 10)
      put('Card1', 'V1', 20, 10)
      put('Scene1', 'V1', 30, 10)
      mapTime(put('Scene2', 'V1', 40, 10), 5, { rate: 0.5 })
      mapTime(put('Scene2', 'V1', 50, 5), 5, { mode: 'freeze', anchor: 2.6 })
      put('Scene2', 'V1', 55, 10)
      put('Card2', 'V1', 65, 5)
      ramp(put('Scene3', 'V1', 70, 10))
      put('Scene3', 'V1', 80, 10, 0, 1, false, { x: -960, right: 0, left: 50 })
      put('Scene3', 'V2', 80, 10, 2, 1, false, { x: 0, left: 50 })
      put('Scene3', 'V1', 90, 10, 2)
      put('Scene4', 'V1', 100, 10)
      put('Card4', 'V1', 110, 10)
      put('Scene4', 'V1', 120, 10)
      put('Card5', 'V1', 130, 15)
      put('Card5', 'V1', 145, 15)
      put('Card6', 'V1', 160, 10)
      put('Card0', 'V1', 170, 10)
    },
    [
      [demo, { width: 1920, height: 1080, fps: '30', crf: 16 }, 5400],
      ...['Narration', 'BackgroundMusic', 'SoundEffects', 'Ambient'].map(
        (name, i) =>
          [
            name,
            { format: 'wav', audio: 'pcm_s16le' },
            5400,
            ['A' + (i + 1)]
          ] as import('./examplePipeline').Spec[number]
      )
    ],
    false,
    (p) => {
      p.name = demo
      const s = decorate(p, readFileSync('tests/fixtures/narration.ko.txt', 'utf8').trim().split(/\r?\n/))
      const v = s.tracks.find((t) => t.id === 'V1')!.clips
      const at = (n: number) => v.find((c) => c.startFrame === n * 30)!
      for (const [n, i] of [
        [0, 10],
        [20, 12],
        [50, 10],
        [90, 18],
        [110, 16],
        [130, 32],
        [145, 30],
        [160, 11],
        [170, 10]
      ]) {
        const c = at(n)
        c.camera = camera(i, c.durationFrames, p.settings, 30, 'camera' + n, 'subtle')
      }
      for (const n of [130, 145]) {
        const c = at(n)
        c.camera!.layers = [
          makePlane(p.mediaAssets.find((a) => a.name === 'Orbiter.png')!.id, 'Satellite', 0.86),
          makePlane(c.assetId!, 'Earth', 1.16)
        ]
      }
      for (const n of [40, 50, 100, 110, 120]) {
        const c = at(n)
        let g = freshGrade(c.id)
        if (n === 40) g = withKey(withKey(g, 'basic.saturation', 0, 75), 'basic.saturation', 299, 115)
        else if (n === 50) {
          g.mask = {
            kind: 'ellipse',
            x: 0.558,
            y: 0.5,
            w: 0.32,
            h: 0.55,
            opacity: 1,
            invert: true,
            feather: 0.4
          }
          g.basic.exposure = -1.05
        } else Object.assign(g.basic, { saturation: 112, contrast: 7 })
        c.grades = [g]
      }
      const h = addTitle(p, '미래를 바꾸는 5가지 산업 기술', 1, 8, 0.5, 0.43, 81, 0.9)
      h.text.design!.align = 'center'
      for (let i = 0; i < 5; i++) {
        const t = 10 + 30 * i
        addTitle(p, chapters[i], t + 1, 9, 0.245, 0.478, 74, 0.355)
        addTitle(p, topics[i], t + 10, 10, 0.245, 0.478, 57, 0.355)
        addTitle(
          p,
          ['학습과 검증', '힘과 위치', '경로 다시 계산', '전력의 변화', '관측과 전송'][i],
          t + 20,
          9,
          0.245,
          0.478,
          60,
          0.355
        )
      }
      const split = s.tracks.find((t) => t.id === 'V4')!.clips.find((c) => c.startFrame === 2400)!
      if (split.type === 'text') Object.assign(split.text.design!.box, { x: 0.5, y: 0.23 })
      const counter = addTitle(p, '발전량 예시', 120, 8, 0.24, 0.586, 38, 0.35, 'V3')
      counter.text.design!.counter = {
        ...baseCounter,
        to: '86',
        prefix: '가상 데이터  ',
        suffix: ' kW',
        duration: 180
      }
      for (const [at, label] of [
        [160, '인식   ·   제어   ·   이동   ·   전력   ·   관측'],
        [170, 'B A R A     S T U D I O']
      ] as const) {
        const t = addTitle(p, label, at, 9, 0.5, 0.43, at === 160 ? 56 : 85, 0.9)
        t.text.design!.align = 'center'
      }
      const boundaries = cuts(s, true).filter((c) => c.track.id === 'V1')
      s.transitions = boundaries
        .filter(
          (c) => c.frame === 0 || c.frame === 5400 || (c.out && c.into && ![2400, 2700].includes(c.frame))
        )
        .map((c) => {
          const id =
            c.frame === 0 ? 9 : c.frame === 5400 ? 10 : c.frame === 3900 ? 44 : c.frame === 2100 ? 15 : 1
          return place(p, c, {
            ...standard(id, 30),
            durationFrames: id === 9 || id === 10 ? 30 : 14,
            hold: true
          })
        })
      return p
    }
  )
}, 3600000)

const uhd = 'BARA_STUDIO_4K_TEST',
  vertical = 'BARA_STUDIO_SHORTS_TEST',
  square = 'BARA_STUDIO_SQUARE_TEST'
const formats: [string, number, number, number][] = [
  [vertical, 1080, 1920, 60],
  [square, 1080, 1080, 30],
  [uhd, 3840, 2160, 30]
]
for (const [id, width, height, len] of formats)
  test(
    'Production aspect ' + id,
    async () => {
      await example(
        id,
        (put) => {
          score(put('BackgroundMusic', 'A2', 0, len))
          if (id === uhd) {
            put('Card5', 'V1', 0, 30)
            put('Orbiter', 'V2', 0, 30)
          } else if (id === vertical) {
            for (let i = 0; i < 6; i++) {
              const q = put(
                i === 2 ? 'Scene3' : 'Card' + [1, 2, 3, 4, 5, 1][i],
                'V1',
                i * 10,
                10,
                0,
                1,
                false,
                { scaleX: 174, scaleY: 174, x: -365, y: 0 }
              )
              if (i === 2) ramp(q)
            }
            put('Scene3', 'V2', 30, 10, 0, 1, false, { scaleX: 38, scaleY: 38, x: -298, y: 160 })
          } else {
            put('Card0', 'V1', 0, 10)
            put('Card6', 'V1', 10, 10)
            put('Card3', 'V1', 20, 10)
            put('Card3', 'V2', 0, 10)
            put('Matte', 'V3', 0, 10, 0, 1, false, { blend: 'matteAlpha' })
            put('Card6', 'V2', 20, 10, 0, 1, false, { opacity: 33, blend: 'screen' })
          }
        },
        [[id, { width, height, fps: '30', crf: 17 }, len * 30]],
        false,
        (p) => {
          p.settings = { ...p.settings, width, height }
          p.name = id
          const lines =
            id === vertical
              ? [
                  '인공지능의 눈',
                  '사진 속 패턴을 찾아요',
                  '로봇의 손',
                  '센서로 힘을 조절해요',
                  '지도 위의 갈림길',
                  '상황에 따라 경로를 바꿔요',
                  '태양과 바람',
                  '에너지를 전기로 바꿔요',
                  '하늘 위의 관측소',
                  '위성은 지구를 살펴요',
                  '다섯 가지 기술',
                  '일상이 달라집니다'
                ]
              : id === square
                ? [
                    '두 화면을 하나로',
                    '위성에서 본 이동 경로',
                    '다섯 가지 기술',
                    '움직임과 데이터를 잇습니다',
                    '흐름을 한눈에',
                    '경로를 비교해 보세요'
                  ]
                : [
                    '지구 상공을 도는 위성',
                    '대기와 해양을 관측합니다.',
                    '구름의 움직임을 기록하고',
                    '지상의 수신소로 전송합니다.',
                    '위성 관측 자료는',
                    '날씨를 예측하는 데 쓰입니다.'
                  ]
          const s = decorate(p, lines, id === vertical)
          const main = s.tracks.find((t) => t.id === 'V1')!
          if (id === uhd) {
            const c = main.clips[0]
            c.camera = camera(10, 900, p.settings, 30, 'drift', 'subtle')
            const g = freshGrade(c.id)
            g.basic.saturation = 119
            c.grades = [g]
            const sat = s.tracks.find((t) => t.id === 'V2')!.clips[0]
            sat.camera = camera(12, 900, p.settings, 30, 'float')
            addTitle(p, '우주에서 본 지구', 0, 30, 0.25, 0.48, 61, 0.36)
          } else {
            for (const [i, c] of main.clips.entries()) {
              const t = addTitle(
                p,
                id === vertical
                  ? [...chapters, '기술의 연결'][i]
                  : ['관측과 이동', '기술의 연결', '경로의 변화'][i],
                i * 10,
                10,
                0.5,
                id === vertical ? 0.17 : 0.13,
                id === vertical ? 89 : 64,
                0.84
              )
              t.text.design!.align = 'center'
              if (i === 0) {
                const g = freshGrade(c.id)
                g.basic.contrast = 6
                c.grades = [g]
              }
            }
            if (id === vertical)
              s.transitions = cuts(s)
                .filter((v) => v.track.id === 'V1')
                .map((v, i) =>
                  place(p, v, { ...standard(i % 2 ? 1 : 13, 30), durationFrames: 8, hold: true })
                )
          }
          return p
        }
      )
    },
    2400000
  )
