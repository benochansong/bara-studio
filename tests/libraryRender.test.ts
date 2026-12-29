import { test, expect } from 'vitest'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, join, parse } from 'node:path'
import { example, type Spec } from './examplePipeline'
import { active, projectSchema, type Project } from '../src/shared/project'
import { decode } from '../src/main/services/files'
import { makeCue, emptyBook } from '../src/shared/subtitles/model'
import { template } from '../src/shared/titles/templates'
import { action } from '../src/shared/titles/motion'
import { titleClip } from '../src/shared/titles/plan'
import { cuts, place } from '../src/shared/transitions/timing'
import { standard } from '../src/shared/transitions/registry'
import { generatedNames } from '../src/shared/library/labels'
import { projectItem, summary, type Item } from '../src/shared/library/model'
import { generatedNote, settings } from '../src/shared/library/generator'
import { analyzeMusic } from '../src/shared/library/analysis'
import {
  createAudioPlacementPlan,
  applyAudioPlacementPlan,
  initialPlan,
  projectLinks,
  serializeAudioPlacementPlan
} from '../src/shared/library/plan'
import { used, credits } from '../src/shared/library/credits'
const demo = 'BARA_AUDIO_LIBRARY_DEMO',
  large = 'BARA_AUTO_SOUND_DESIGN_TEST'
const chapters = [
  '미래 산업 기술과 직업의 변화',
  '인공지능 연구실',
  '산업용 로봇 공장',
  '건설 현장',
  '미래 모빌리티',
  '미래 직업 소개',
  '다음 질문을 향해'
]
const music = [
  'Calm Documentary',
  'Technology Pulse',
  'Industrial Rhythm',
  'Calm Documentary',
  'Technology Pulse',
  'Corporate Light',
  'Minimal Piano'
]
const beds = [
  'Space Ambient',
  'Technical Laboratory',
  'Industrial Hum',
  'Machine Drone',
  'Engine Hum',
  'Office Hum',
  'Soft Wind'
]
const starts = [0, 15, 45, 75, 105, 135, 165]
const lines = readFileSync('tests/fixtures/library.ko.txt', 'utf8').trim().split(/\r?\n/)
function add(p: Project, at: number, value: string) {
  const f = template(1, value)
  if (value === 'BARA STUDIO') {
    f.design.entrance = action(21, 30)
    f.design.exit = action(2, 30)
  }
  if (value.includes('CAREER')) f.design.entrance = action(9, 30)
  f.size = 38
  f.color = '#ffffff'
  f.design.align = 'left'
  Object.assign(f.design.box, { x: 0.36, y: 0.245, w: 0.6 })
  active(p)
    .tracks.find((t) => t.id === 'V4')!
    .clips.push(titleClip(f, 'V4', at * 30, 105))
}
function save(file: string, data: string) {
  if (!existsSync(file)) writeFileSync(file, data, { flag: 'wx' })
}
function score(p: Project, long: boolean) {
  const id = long ? large : demo,
    dir = resolve('test-output', id)
  p.name = id
  const seq = active(p),
    book = emptyBook(seq)
  seq.captions = book
  for (let i = 0; i < (long ? 225 : 24); i++) {
    const t = long ? 120 * i : 225 * i + 45,
      c = makeCue('S1', lines[(long ? Math.floor((i * 4) / 7.5) : i) % 24], t, t + (long ? 109 : 176))
    c.styleId = 6
    book.tracks[0].cues.push(c)
  }
  for (let i = 0; i < (long ? 35 : 7); i++) {
    const j = i % 7,
      at = starts[j] + Math.floor(i / 7) * 180
    seq.markers.push({
      id: crypto.randomUUID(),
      frame: at * 30,
      name: chapters[j],
      comment: music[j] + ' · ' + beds[j]
    })
    if (!long && i === 0) add(p, 0, 'BARA STUDIO')
    else if (!long && i === 5) add(p, at, '05    /    CAREER PATHS')
    else add(p, at + 1, 'FIELD NOTES    /    ' + String(i + 1).padStart(2, '0'))
  }
  seq.transitions = cuts(seq)
    .filter((v) => v.track.id === 'V1' && v.out?.type === 'image' && v.into?.type === 'image')
    .map((c) => place(p, c, !long && c.frame === 105 * 30 ? standard(31, 30) : standard(1, 15)))
  const voice = seq.tracks.find((t) => t.id === 'A1')!
  voice.volume = -6
  const items: Item[] = []
  for (const a of p.mediaAssets.filter((x) => x.type === 'audio')) {
    const index = generatedNames.indexOf(parse(a.name).name),
      item = projectItem(a),
      bytes = readFileSync(a.absolutePath)
    item.id = 'bank-' + index
    item.hash = createHash('sha256').update(bytes).digest('hex')
    if (index < 0) {
      item.note.kind = 'Voice'
      item.note.rights.status = 'Needs Review'
      item.note.rights.source = 'Microsoft Heami Desktop · Local TTS · BARA test script'
      a.audioLibrary = projectLinks([item])[0].asset.audioLibrary
      continue
    }
    item.provider = 'Generated'
    item.recipe = settings(index)
    item.note = generatedNote(item.recipe)
    if (index < 60)
      item.summary = summary(
        analyzeMusic(
          Float32Array.from(
            new Int16Array(bytes.buffer, bytes.byteOffset + 44, (bytes.length - 44) / 2),
            (v) => v / 32768
          ),
          48000
        )
      )
    items.push(item)
  }
  const cfg = {
    ...initialPlan,
    bus: true,
    gain: -13,
    minimumGap: 2,
    perMinute: 18,
    density: 1,
    maxChanges: 40,
    style: 'Custom',
    cross: 0.35
  }
  const plan = createAudioPlacementPlan(p, 0, items, { ...cfg, operation: long ? 'All' : 'Music' })
  let next = applyAudioPlacementPlan(plan, p, 0, projectLinks(items))
  save(join(dir, 'Reports', 'MusicPlan.json'), serializeAudioPlacementPlan(plan))
  if (!long) {
    const ambient = createAudioPlacementPlan(next, 1, items, { ...cfg, operation: 'Ambient' })
    next = applyAudioPlacementPlan(ambient, next, 1, projectLinks(items))
    const target = active(next)
    for (const [i, at] of [
      0.6, 4, 9, 15, 24, 34, 45, 55, 64, 75, 86, 97, 105, 116, 126, 135, 144, 154, 165, 176
    ].entries()) {
      const name = [
        'Cinematic Hit',
        'Short Whoosh',
        'Soft Impact',
        'Digital Transition',
        'Electronic Pulse',
        'Digital Pop',
        'Machine Start',
        'Robot Movement',
        'Mechanical Impact',
        'Long Whoosh',
        'Metallic Hit',
        'Fast Sweep',
        'Zoom In',
        'Air Movement',
        'Zoom Out',
        'Rank Reveal',
        'Countdown Tick',
        'Notification',
        'Soft Reveal',
        'Ending Chime'
      ][i]
      target.markers.push({ id: crypto.randomUUID(), frame: Math.round(at * 30), name })
    }
    target.markers.sort((a, b) => a.frame - b.frame)
    const markers = target.markers
    target.markers = markers.filter((m) => !m.comment)
    const effect = createAudioPlacementPlan(next, 2, items, {
      ...cfg,
      operation: 'Effects',
      minimumGap: 1.5,
      exclude: ['Cut', 'Title', 'Counter', 'End', 'Exit', 'Transition', 'Zoom']
    })
    next = applyAudioPlacementPlan(effect, next, 2, projectLinks(items))
    active(next).markers = markers
    save(join(dir, 'Reports', 'FXPlan.json'), serializeAudioPlacementPlan(effect))
  }
  expect(active(next).tracks.find((t) => t.id === 'A1')!.clips).toEqual(voice.clips)
  expect(active(next).captions).toEqual(book)
  expect(active(next).tracks.find((t) => t.id === 'A3')!.clips.length).toBeGreaterThanOrEqual(long ? 50 : 19)
  expect(active(next).mixer?.buses.length).toBe(3)
  projectSchema.parse(next)
  console.log(
    id,
    active(next).tracks.map((t) => [t.id, t.clips.length, t.strip?.output]),
    active(next).transitions?.length,
    plan.licenseWarnings
  )
  return next
}
for (const long of [true, false])
  test(
    long ? 'library feature' : 'library short',
    async () => {
      const id = long ? large : demo,
        n = long ? 27000 : 5400,
        output: Spec = [[id, { width: 1920, height: 1080, fps: '30', crf: 20 }, n]]
      if (!long)
        for (const [i, name] of [
          'Narration',
          'Background_Music',
          'Sound_Effects',
          'Ambient_Sound',
          'Master_Mix'
        ].entries())
          output.push([
            name,
            { format: 'wav', audio: 'pcm_s24le', sample: 48000, channels: 2 },
            n,
            [],
            0,
            undefined,
            i === 4 ? {} : { mixerTap: { ids: ['A' + (i + 1)], stage: 'postPan' } }
          ])
      await example(
        id,
        (put) => {
          for (let j = 0; j < (long ? 5 : 1); j++) put('Narrator', 'A1', 180 * j, 180)
          if (long) {
            for (let i = 0; i < 100; i++)
              put(
                i % 20 === 6
                  ? 'Scene2'
                  : 'Panel' + (starts.findLastIndex((x) => x <= 9 * (i % 20)) + (i % 2) * 7),
                'V1',
                9 * i,
                9
              )
          } else
            for (const [i, at] of starts.entries()) {
              const d = (starts[i + 1] ?? 180) - at
              for (let x = 0; x < d; x += 7.5)
                put(i === 2 && x === 7.5 ? 'Scene2' : 'Panel' + (i + ((x / 7.5) % 2) * 7), 'V1', at + x, 7.5)
            }
        },
        output,
        false,
        (p) => score(p, long)
      )
      const folder = resolve('test-output', id),
        p = decode(readFileSync(join(folder, id + '.barastudio'), 'utf8'))
      const list = used(p)
      save(join(folder, 'Exports/Audio_Credits.txt'), credits(list))
      save(join(folder, 'Exports/Audio_License_Report.csv'), credits(list, true))
    },
    10800000
  )
