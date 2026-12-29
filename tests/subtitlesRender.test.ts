import { test, expect } from 'vitest'
import { example } from './examplePipeline'
import { active, contentLength, type Project } from '../src/shared/project'
import { emptyBook, makeCue, freshTrack, type Book } from '../src/shared/subtitles/model'
import { context, defaults, createSubtitlePlan, applySubtitlePlan } from '../src/shared/subtitles/plan'
import { animate, preset } from '../src/shared/subtitles/styles'
import { estimateWords } from '../src/shared/subtitles/timing'
import { serialize, parseFile } from '../src/shared/subtitles/formats'
import { measure, profile } from '../src/shared/subtitles/segment'
import { createCanvas } from '@napi-rs/canvas'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { template } from '../src/shared/titles/templates'
import { titleClip } from '../src/shared/titles/plan'
import { preset as camera } from '../src/shared/camera/presets'
import { cuts, place } from '../src/shared/transitions/timing'
import { standard } from '../src/shared/transitions/registry'
const lines = [
  '안녕하세요. BARA STUDIO입니다.',
  '오늘은 미래의 산업 기술을 소개합니다.',
  '대한민국의 다양한 기술직을 살펴보겠습니다.',
  '첫 번째로 소개할 분야는 산업 자동화입니다.',
  '산업 현장에서는 다양한 기술이 활용됩니다.',
  '이제 핵심 정보를 확인해 보겠습니다.',
  '테스트 금액은 1억 2,500만 원입니다.',
  '테스트 비율은 25.5%입니다.',
  '강조된 단어의 색상을 확인해 보세요.',
  '한국어와 영어 자막을 함께 표시합니다.',
  '여러 가지 자막 디자인을 활용할 수 있습니다.',
  '시청해 주셔서 감사합니다.'
]
const demo = 'BARA_SUBTITLE_DEMO',
  short = 'BARA_SUBTITLE_SHORTS',
  long = 'BARA_SUBTITLE_LONGFORM',
  stress = 'BARA_SUBTITLE_STRESS_TEST'
function init(p: Project, name: string) {
  p.name = name
  const s = active(p),
    b = emptyBook(s)
  s.captions = b
  b.dictionary.terms = ['산업', '핵심 정보', '강조된 단어', 'BARA STUDIO', '기술직']
  return b
}
function save(p: Project, b: Book) {
  for (const t of b.tracks)
    for (const kind of ['srt', 'vtt'] as const) {
      const path = join('test-output', p.name, p.name + '_' + t.languageCode + '.' + kind),
        r = p.settings.frameRate
      const text = serialize(t, kind, r)
      const check = parseFile(text, kind, t, r)
      expect(check.errors).toEqual([])
      expect(check.track.cues).toHaveLength(t.cues.length)
      expect(
        check.track.cues.every(
          (c, i) =>
            c.text.trim() === t.cues[i].text.trim() &&
            c.startFrame === t.cues[i].startFrame &&
            c.endFrame === t.cues[i].endFrame
        )
      ).toBe(true)
      if (!existsSync(path)) writeFileSync(path, text, { flag: 'wx' })
    }
  return p
}
function prepare(p: Project, portrait = false) {
  const b = init(p, portrait ? short : demo),
    s = active(p),
    t = b.tracks[0]
  if (portrait) {
    p.settings.width = 1080
    p.settings.height = 1920
    t.safe = { top: 0.11, bottom: 0.2, left: 0.075, right: 0.14 }
  } else {
    const a = template(1, '자막 시연   /   추정 시간     ·     TIMING TEST')
    a.size = 28
    Object.assign(a.design.box, { x: 0.69, y: 0.14, w: 0.43 })
    a.design.align = 'right'
    delete a.design.entrance
    delete a.design.exit
    delete a.design.emphasis
    s.tracks.find((t) => t.id === 'V4')!.clips.push(titleClip(a, 'V4', 0, 1800))
    s.tracks
      .find((t) => t.id === 'V1')!
      .clips.forEach((c, i) => {
        c.camera = camera(i % 3, 150, p.settings, 30, 'cap' + i)
      })
    s.transitions = cuts(s)
      .filter((v) => v.track.id === 'V1')
      .map((v, i) => place(p, v, standard([1, 20, 8][i % 3], 30)))
    b.speakers = [
      { id: 'demo', name: '내레이터', label: '내레이터', color: '#d8f4ff', description: '시연용' }
    ]
  }
  for (const [i, text] of lines.entries()) {
    const c = makeCue(
      t.id,
      i === 1 && !portrait ? text.replace('미래의 ', '미래의\n') : text,
      i * 150,
      (i + 1) * 150,
      'Estimated'
    )
    c.styleId = portrait ? 41 + (i % 10) : [2, 4, 13, 35, 31, 27, 23, 14, 38, 11, 26, 21][i]
    c.wordTimings = estimateWords(c, p.settings.frameRate)
    c.keywords = !portrait && [2, 5, 6, 7].includes(i)
    if (i === 10 && !portrait) c.speakerId = 'demo'
    if (i === 5 && !portrait)
      c.textRuns = [{ start: 3, end: 8, style: { underline: true, color: '#bb3916' } }]
    if (i === 8 && !portrait) c.highlight = { ...preset(38).highlight, fill: 'character' }
    t.cues.push(c)
  }
  if (!portrait) {
    const second = freshTrack(s.id, 2)
    const c = makeCue(second.id, 'Korean and English captions appear together.', 1350, 1500, 'Estimated')
    second.defaultStyleId = 6
    c.linkedCueIds = [t.cues[9].id]
    t.cues[9].linkedCueIds = [c.id]
    second.cues.push(c)
    b.tracks.push(second)
  }
  return save(p, b)
}
test(
  '60s subtitles and selectable tracks',
  () =>
    example(
      demo,
      (put) => {
        for (let i = 0; i < 12; i++) put('Study' + (i % 4), 'V1', i * 5, 5)
        put('Music', 'A2', 0, 60)
        for (let i = 0; i < 7; i++) put('Narration Test', 'A1', i * 9, Math.min(9, 60 - i * 9))
      },
      [
        [demo, { crf: 18 }, 1800],
        [demo + '_embedded', {}, 1500, [], 1320, 'embed'],
        [demo + '_srt', {}, 1500, [], 1320, 'srt'],
        [demo + '_vtt', { fps: '30000/1001' }, 1500, [], 1320, 'vtt'],
        [demo + '_clean', {}, 240, [], 120, 'off']
      ],
      false,
      (p) => prepare(p)
    ),
  1800000
)
test(
  'shorts',
  () =>
    example(
      short,
      (put) => {
        for (let i = 0; i < 3; i++) put('Plate' + i, 'V1', i * 20, 20)
      },
      [[short, { width: 1080, height: 1920 }, 1800]],
      false,
      (p) => prepare(p, true)
    ),
  1800000
)
test(
  'longform',
  () =>
    example(
      long,
      () => {},
      [[long, { crf: 20 }, 36000]],
      false,
      (p) => {
        const b = init(p, long),
          t = b.tracks[0]
        t.defaultStyleId = 11
        t.animation = { enter: animate(1), exit: animate(1) }
        const text = Array.from(
          { length: 300 },
          (_, i) => String(i + 1).padStart(3, '0') + '장 산업 기술을 소개합니다.'
        ).join('\n')
        const opts = {
          ...defaults(),
          mode: 'fixed' as const,
          fixed: 4,
          end: 36000,
          keywords: true,
          options: { ...profile(), pause: 0 }
        }
        const context2d = createCanvas(2, 2).getContext('2d') as unknown as CanvasRenderingContext2D
        const ctx = context(p, 0)
        const plan = createSubtitlePlan(
          ctx,
          t,
          text,
          opts,
          measure(context2d, preset(11).f, p.settings, opts.options)
        )
        expect(plan.generatedCues).toHaveLength(300)
        active(p).captions = applySubtitlePlan(ctx, plan)
        expect(contentLength(active(p))).toBe(36000)
        return save(p, active(p).captions!)
      }
    ),
  3600000
)
test(
  '5000 captions',
  () =>
    example(
      stress,
      () => {},
      [[stress, { width: 1280, height: 720 }, 60000]],
      false,
      (p) => {
        p.settings.width = 1280
        p.settings.height = 720
        const b = init(p, stress),
          s = active(p)
        b.tracks.push(freshTrack(s.id, 2))
        for (const [i, t] of b.tracks.entries()) {
          t.defaultStyleId = i ? 6 : 2
          for (let j = 0; j < 2500; j++) {
            const text = i ? 'Test ' + (j + 1) + ' · BARA Studio' : '산업 기술 ' + (j + 1) + ' · BARA'
            const c = makeCue(t.id, text, j * 24, (j + 1) * 24, 'Estimated')
            c.wordTimings = estimateWords(c, p.settings.frameRate)
            t.cues.push(c)
          }
        }
        return save(p, b)
      }
    ),
  3600000
)
