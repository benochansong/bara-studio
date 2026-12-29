import { test, expect } from 'vitest'
import { createCanvas } from '@napi-rs/canvas'

import { active, newProject } from '../../src/shared/project'
import { encode, decode } from '../../src/main/services/files'
import { defaults as historySettings, startHistory } from '../../src/renderer/src/history/model'
import { navigate, record } from '../../src/renderer/src/history/core'
import { TitleRenderer } from '../../src/shared/titles/renderer'
import { brands } from '../../src/shared/titles/templates'
import { captionLayer, CaptionIndex } from '../../src/shared/subtitles/renderer'
import { preset, names, motions, animate, kitTrack } from '../../src/shared/subtitles/styles'
import { parseFile, serialize } from '../../src/shared/subtitles/formats'
import {
  emptyBook,
  makeCue,
  indexOfCues,
  highlight,
  book,
  type Cue,
  type Book
} from '../../src/shared/subtitles/model'
import {
  estimateWords,
  splitCue,
  mergeCues,
  retime,
  resetTime,
  validWords,
  reviseCue,
  sync,
  fromMS,
  toMS,
  readTime,
  time,
  amount
} from '../../src/shared/subtitles/timing'
import { profile, segment, wrapped, measure } from '../../src/shared/subtitles/segment'
import { silence } from '../../src/shared/subtitles/wave'
import { search } from '../../src/shared/subtitles/search'
import { duplicateTrack, replaceCues, timingEdit } from '../../src/shared/subtitles/edit'
import { matches } from '../../src/shared/subtitles/keywords'
import { inspect, normal, reading } from '../../src/shared/subtitles/quality'
import {
  context,
  createSubtitlePlan,
  applySubtitlePlan,
  defaults,
  cancelSubtitlePlan,
  previewSubtitlePlan,
  serializeSubtitlePlan,
  regenerateSubtitlePlan
} from '../../src/shared/subtitles/plan'
const p = newProject('Bara'),
  s = active(p),
  b = emptyBook(s),
  t = b.tracks[0],
  r = { num: 30, den: 1 }
const make = (w: number, h: number) => createCanvas(w, h) as unknown as HTMLCanvasElement
const ctx = make(480, 270).getContext('2d')!,
  renderer = new TitleRenderer(make)
const base = makeCue(t.id, '한국 산업 기술 25.5% BARA', 0, 150)
base.wordTimings = estimateWords(base, r)
function bitmap(c: Cue, n: number) {
  ctx.clearRect(0, 0, 480, 270)
  renderer.draw(ctx, captionLayer(b, t, c, r), { width: 480, height: 270 }, n, 30, new Map())
  return Buffer.from(ctx.getImageData(0, 0, 480, 270).data)
}
test.each(names.map((v, i) => [i + 1, v] as const))('caption preset %i %s pixels and seek', (id) => {
  const v = { ...base, styleId: id }
  const pixels = bitmap(v, 45)
  expect(pixels.some((x, i) => i % 4 === 3 && x > 0)).toBeTruthy()
  expect(bitmap(v, 45).equals(pixels)).toBe(true)
  expect(preset(id).aspect).toBe(id > 40 ? '9:16' : '16:9')
})
test.each(motions.map((v, i) => [i + 1, v] as const))('motion %i %s', (id) => {
  const v = { ...base, animation: { enter: animate(id, 32), exit: animate(1) } }
  const a = bitmap(v, 2)
  expect([8, 16, 29, 45].some((n) => !bitmap(v, n).equals(a))).toBe(id !== 1)
  expect(bitmap(v, 2).equals(a)).toBe(true)
})
test.each(highlight.shape.fill.options)('Karaoke %s moves and scrubs deterministically', (fill) => {
  const v = { ...base, styleId: 31, highlight: { ...preset(31).highlight, fill } }
  const a = bitmap(v, 8)
  expect(bitmap(v, 87).equals(a)).toBe(false)
  expect(bitmap(v, 8).equals(a)).toBe(true)
})
test.each([24, 25, 30, 50, 60, 24000, 30000, 60000])(
  'rational %i timestamps round-trip and end exclusive',
  (num) => {
    const r = { num, den: num > 60 ? 1001 : 1 }
    for (let i = 0; i < 2000; i++) {
      const n = i * 643
      expect(fromMS(readTime(time(toMS(n, r))), r)).toBe(n)
    }
    const a = { ...t, cues: [base, { ...makeCue(t.id, '초', 149, 151) }] }
    const track = parseFile(serialize(a, 'srt', r), 'srt', t, r).track
    expect([0, 148, 149, 150, 151].map((n) => indexOfCues(track.cues).at(n).length)).toEqual([1, 1, 2, 1, 0])
    expect(amount('1', r, 's')).toBe(Math.round(num / r.den))
  }
)
test.each(['srt', 'vtt', 'csv', 'json', 'ass', 'ssa'] as const)('roundtrip %s', (fmt) => {
  const raw =
    '1\r\n00:00:00,001 --> 00:00:01,791\r\n<b>미래</b> “산업” 25.5%\r\n한,글 &amp; AI\r\n\r\n2\r\n00:01:00,999 --> 00:00:00,000\r\n실패'
  const a = parseFile('\uFEFF' + raw, 'srt', t, r)
  expect(a.errors).toEqual([2])
  const c = a.track.cues[0]
  expect(c.textRuns?.[0].style.weight).toBe(700)
  const serialized = serialize(a.track, fmt, r, undefined, true, true)
  const v = parseFile(serialized, fmt, t, r).track.cues[0]
  expect(v.text).toBe(c.text)
  expect(v.endFrame).toBe(c.endFrame)
  if (fmt === 'srt' || fmt === 'vtt') expect(v.original).toEqual(c.original)
})
test('VTT settings, speaker, unsupported script, header and blocks', () => {
  const a = parseFile(
    'WEBVTT\n\nNOTE hello\n\nintro\n00:00.020 --> 00:01.203 line:80% position:30% align:start\n<v Kim>안녕</v><script>ignored</script>',
    'vtt',
    t,
    r
  )
  expect(a.track.cues[0]).toMatchObject({
    text: '안녕',
    alignment: 'left',
    position: { x: 0.3, y: 0.8 },
    metadata: { voice: 'Kim', identifier: 'intro' }
  })
  expect(serialize(a.track, 'vtt', r)).toContain('NOTE hello')
})
test('TXT, CSV, word JSON, malformed times, subframe milliseconds', () => {
  expect(parseFile('한글\nhello', 'txt', t, r).track.cues[1].timingSource).toBe('Estimated')
  expect(parseFile('start,end,text\n00:00:01.100,2.8,"가,나"\n,3,missing', 'csv', t, r).errors).toEqual([2])
  const words = [
    { word: '가', start: 0.1, end: 0.2 },
    { word: '나', start: 0.2, end: 0.4 }
  ]
  const a = parseFile(JSON.stringify({ words }), 'json', t, r, 'TTS').track.cues[0]
  expect(a.wordTimings?.[1]).toMatchObject({ characterStart: 2, timingSource: 'TTS' })
  expect(resetTime(retime(a, r, 10, 40), r).wordTimings).toEqual(a.wordTimings)
  const c = parseFile('00:00:00,002 --> 00:00:00,005\n초', 'srt', t, r).track
  expect(serialize(c, 'srt', r)).toContain('00:00:00,005')
  expect(() => parseFile('{', 'json', t, r)).toThrow()
})
test('measured line widths, compositional jamo, amount and brand', () => {
  const script =
    '한글! BARA STUDIO입니다.\n월급 1억 2,500만 원 및 25.5% · TOP 10 산업안전기사 인공지능 산업!'
  const o = profile(),
    parts = segment(script, o, measure(ctx, preset(2).f, p.settings, o))
  expect(parts.map((v) => v.text).join('')).toEqual(script)
  for (const word of [
    '한',
    '1억 2,500만 원',
    'BARA STUDIO',
    '25.5%',
    'TOP 10',
    '산업안전기사',
    '인공지능 산업'
  ])
    expect(parts.some((v) => wrapped(v).includes(word))).toBe(true)
  expect(reading(makeCue('x', '한 👨‍👩‍👧', 0, 30), r, normal).chars).toBe(2)
})
test('original source preserved through split and join, word errors, lock, collision', () => {
  const c = { ...base, textRuns: [{ start: 1, end: 7, style: { color: '#ffeabb' } }], speakerId: 's' }
  const pieces = splitCue(c, r, 50, 5)
  expect(pieces.map((v) => v.text).join('')).toEqual(c.text)
  const merged = mergeCues(pieces, r)
  expect(validWords(merged, r)).toBe(true)
  expect(merged.text).toBe(c.text)
  expect(merged.textRuns).toHaveLength(2)
  expect(reviseCue(c, '수정').reviewWords).toBe(true)
  expect(() => mergeCues([pieces[0], { ...pieces[1], speakerId: 'other' }], r)).toThrow()
  expect(() => retime({ ...c, locked: true }, r, 0, 10)).toThrow()
  const v = replaceCues(b, pieces)
  expect(() => timingEdit(v, r, [retime(pieces[0], r, 0, 51)])).toThrow('overlap')
  expect(sync(pieces, r, 5, 305).map((c) => c.startFrame)).toEqual([5, 105])
})
test('bidirectional link timing, visibility and independent exports', () => {
  const tr = duplicateTrack({ ...t, cues: [base] }, 2),
    a = { ...base, linkedCueIds: [tr.cues[0].id] }
  const v = {
    ...b,
    tracks: [
      { ...t, cues: [a] },
      { ...tr, export: true }
    ]
  }
  const out = timingEdit(v, r, [retime(a, r, 10, 160)])
  expect(out.tracks[1].cues[0].startFrame).toBe(10)
  expect(new CaptionIndex(out, p.settings).at(32)).toHaveLength(1)
  expect(new CaptionIndex(out, p.settings, true).at(32)).toHaveLength(2)
  expect(kitTrack(t, brands[0]).custom?.font).toBe(brands[0].secondaryFont)
})
test('silence threshold and last block', () => {
  const wave = { peaks: new Float32Array([0.4, 0, 0, 0.02, 0, 0.4, 0.0001, 0.001]), step: 0.1 }
  expect(silence(wave, -40, 0.2).map((v) => Math.round(v.start * 10))).toEqual([1, 6])
})
test('quality diagnostics, keyword precedence and cleanup', () => {
  const c = {
    ...base,
    text: '산업 자동화 TOP 10 GDP ETF 1억 2,500만 원',
    reviewWords: true,
    linkedCueIds: ['missing']
  }
  const keys = matches(c.text, { ...b.dictionary, terms: ['산업', '산업 자동화'], exclude: ['ETF'] })
  expect(keys.map((x) => c.text.slice(x.start, x.end))).toEqual([
    '산업 자동화',
    'TOP 10',
    'GDP',
    '1억 2,500만 원'
  ])
  const issues = inspect(replaceCues(b, [c]), p.settings, 100, profile(), normal, [], ctx)
  expect(issues.map((v) => v.code)).toEqual(expect.arrayContaining([15, 16, 17, 19]))
  const q = { find: '(산업)', replace: '[$1]', whole: true, regex: true, sensitive: false }
  expect(search([c], q)[0].after.startsWith('[산업]')).toBeTruthy()
  expect(() => search([c], { ...q, find: '[' })).toThrow()
  expect(search([{ ...c, text: '  가  나' }], { ...q, clean: 'spaces' })[0].after).toBe(' 가 나')
})
test('plan review transaction has stable content, rejects stale data and overlap', () => {
  const ctx = context(p, 11),
    text = '테스트입니다. 두 번째 문장입니다.'
  const plan = createSubtitlePlan(ctx, t, text, { ...defaults(), end: 180, estimate: true })
  expect(plan.warnings).toContain('estimated')
  expect(plan.generatedCues.at(-1)?.endFrame).toBe(180)
  expect(
    regenerateSubtitlePlan(ctx, plan)
      .generatedCues.map((v) => v.text)
      .join('')
  ).toBe(text)
  expect(() => applySubtitlePlan({ ...ctx, revision: 12 }, plan)).toThrow()
  expect(() => applySubtitlePlan(ctx, cancelSubtitlePlan(plan))).toThrow()
  const b = previewSubtitlePlan(ctx, JSON.parse(serializeSubtitlePlan(plan)))
  expect(applySubtitlePlan(ctx, plan)).toEqual(b)
  expect(createSubtitlePlan({ ...ctx, b }, t, text, defaults()).conflicts.length).toBeGreaterThan(0)
  expect(() => createSubtitlePlan(ctx, t, text, { ...defaults(), end: 10 })).toThrow()
})
test('20 minute sequence style, highlight, replace, shift, dual, history, files', () => {
  const src = newProject('BARA_SUBTITLE_LONGFORM'),
    ctx = context(src, 0)
  const script = Array.from({ length: 300 }, (_, i) => i + 1 + '장 산업 기술을 소개합니다.').join('\n')
  active(src).captions = applySubtitlePlan(
    ctx,
    createSubtitlePlan(ctx, ctx.b.tracks[0], script, {
      ...defaults(),
      mode: 'fixed',
      fixed: 4,
      end: 36000,
      keywords: true,
      options: { ...profile(), pause: 0 }
    })
  )
  let h = startHistory(src),
    q = src
  const step = (b: Book) => {
    const next = {
      ...q,
      sequences: q.sequences.map((v) => (v.id === q.activeSequenceId ? { ...v, captions: b } : v))
    }
    h = record(h, q, next, { type: 'project', label: 'captionEdit' }, historySettings)
    q = next
  }
  const data = () => active(q).captions!,
    lane = () => data().tracks[0]
  expect(lane().cues).toHaveLength(300)
  step({ ...data(), tracks: [{ ...lane(), defaultStyleId: 16 }] })
  step({ ...data(), dictionary: { ...data().dictionary, terms: ['산업'] } })
  const rows = search(lane().cues, {
    find: '산업',
    replace: '산업 현장',
    regex: false,
    sensitive: false,
    whole: false
  })
  expect(rows).toHaveLength(300)
  step(
    replaceCues(
      data(),
      rows.map((v, i) => reviseCue(lane().cues[i], v.after))
    )
  )
  step(
    timingEdit(
      data(),
      r,
      lane().cues.map((v) => retime(v, r, v.startFrame + 5, v.endFrame + 5))
    )
  )
  step({ ...data(), tracks: [lane(), { ...duplicateTrack(lane(), 2), visible: true, role: 'secondary' }] })
  expect(active(decode(encode(q))).captions).toEqual(data())
  for (const fmt of ['srt', 'vtt'] as const)
    expect(parseFile(serialize(lane(), fmt, r), fmt, t, r).track.cues).toHaveLength(300)
  const back = navigate(h, q, 0)!
  expect(back.project).toEqual(src)
  expect(navigate(back.history, back.project, 5)?.project).toEqual(q)
}, 20000)
test.each([500, 1000, 5000])(
  'script size %i performance',
  (n) => {
    const a = performance.now(),
      ctx = context(p, 1)
    const plan = createSubtitlePlan(ctx, t, '한국 ABC 25.5%\n'.repeat(n), { ...defaults(), estimate: true })
    expect(plan.generatedCues.length).toBe(n)
    const data = applySubtitlePlan(ctx, plan)
    expect(book.safeParse(data).success).toBe(true)
    const start = performance.now(),
      idx = indexOfCues(data.tracks[0].cues)
    for (let j = 0; j < 10000; j++) idx.at((j * 3541) % plan.generatedCues.at(-1)!.endFrame)
    console.log('CAPTION_PERF', n, Math.round(start - a), Math.round(performance.now() - start))
  },
  30000
)

test('older projects and damaged captions survive a save cycle', () => {
  const before = encode(p),
    bad = JSON.parse(before)
  expect(active(decode(before)).captions).toBeUndefined()
  const rejected = { version: 1, tracks: [{ cues: [{ startFrame: -4 }] }] }
  bad.project.sequences[0].captions = rejected
  const recovered = decode(JSON.stringify(bad))
  expect(active(recovered).captions).toBeUndefined()
  expect(active(decode(encode(recovered))).rejectedCaptions).toEqual(rejected)
  expect(active(recovered).tracks).toEqual(s.tracks)
})
test('multi-hour overlap index stays correct during reverse seek', () => {
  const long = makeCue(t.id, 'long', 1, 108000)
  const cues = Array.from({ length: 1800 }, (_, i) => makeCue(t.id, String(i), i * 60, (i + 1) * 60))
  const index = indexOfCues([long, ...cues])
  for (let n = 108000; n >= 0; n -= 37) {
    const a = index.at(n)
    expect(a.length).toBe(n === 108000 ? 0 : n === 0 ? 1 : 2)
    if (n < 108000) expect(a).toContain(cues[Math.floor(n / 60)])
  }
})
test('subtitle plan never overwrites a locked cue in range', () => {
  const ctx = context(p, 2),
    t = { ...ctx.b.tracks[0], cues: [{ ...base, locked: true }] }
  const input = { ...ctx, b: { ...ctx.b, tracks: [t] } }
  const plan = createSubtitlePlan(input, t, '잠금', { ...defaults(), policy: 'range', end: 150 })
  expect(plan.conflicts.length).toBe(1)
  expect(plan.removedIds).toEqual([])
  expect(() => applySubtitlePlan(input, plan)).toThrow()
  expect(input.b.tracks[0].cues[0].text).toBe(base.text)
})
test('independent track designs, brand captions and extra language separation', () => {
  const tr = duplicateTrack({ ...t, cues: [base] }, 3)
  tr.visible = true
  tr.role = 'additional'
  const data = { ...b, tracks: [{ ...t, cues: [base] }, tr] }
  const layers = new CaptionIndex(data, p.settings).at(0)
  expect(layers[0].text.design!.box.y).not.toEqual(layers[1].text.design!.box.y)
  const font = { ...preset(5).f, size: 105 }
  expect(kitTrack(t, { ...brands[0], caption: font }).custom?.size).toBe(105)
})
