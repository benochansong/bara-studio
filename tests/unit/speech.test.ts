import { test, expect } from 'vitest'
import { active, newProject } from '../../src/shared/project'
import { decode, encode } from '../../src/main/services/files'
import { normalize, classify, candidate, compare } from '../../src/shared/speech/compare'
import { recognize, change, splice, gaps, revision } from '../../src/shared/speech/transcript'
import { accept, planCaptions, exportText } from '../../src/shared/speech/captions'
import { balanced, options, type Result } from '../../src/shared/speech/model'
import { FasterWhisperProvider } from '../../src/shared/speech/provider'
import { query } from '../../src/shared/speech/ipc'
import { parseFile } from '../../src/shared/subtitles/formats'
import { emptyBook, makeCue, freshTrack } from '../../src/shared/subtitles/model'
import { frame, seconds } from '../../src/shared/subtitles/timing'
import { validWords } from '../../src/shared/subtitles/timing'
const fixture = (text = '사업비는 3,500만 원입니다.', offset = 0) => {
  const p = newProject(),
    r: Result = {
      parts: [
        {
          start: 0,
          end: 2,
          log: null,
          silence: null,
          text,
          words: text
            .split(' ')
            .map((word, i) => ({ text: ' ' + word, start: i * 0.4, end: i * 0.4 + 0.35, confidence: 0.9 }))
        }
      ],
      language: 'ko',
      probability: 0.95,
      version: 'fixture',
      identity: 'fixture',
      duration: 8,
      spans: [[0, 2]],
      metrics: { hits: 0, total: 1, precision: 'int8', device: 'cpu', seconds: 1, load: 0, cpu: 1, peak: 1 }
    }
  const t = recognize(p, { id: 'A1', kind: 'narration', from: offset, to: offset + 8, offset }, balanced, r)
  return { p, t, s: active(p) }
}
test('Provider handles missing runtime and never offers diarization', async () => {
  const provider = new FasterWhisperProvider(
    async () => ({ error: 'python' }),
    'test',
    {},
    () => {
      throw Error()
    }
  )
  expect(await provider.checkAvailability()).toEqual({ available: false, reason: 'python' })
  expect(provider.getCapabilities().speakerLabels).toBe(false)
  expect(provider.getAvailableModels()).toEqual([])
})
test('Invalid paths, options and unsupported devices', () => {
  expect(query.safeParse({ op: 'run', token: 'x', data: { path: 'a' } }).success).toBe(false)
  for (const value of [{ device: 'amd' }, { beam: -1 }, { overlap: 10, chunk: 15 }, { model: '../x' }])
    expect(options.safeParse({ ...balanced, ...value }).success).toBe(false)
})
test.each([
  [24000, 1001],
  [24, 1],
  [25, 1],
  [30000, 1001],
  [30, 1],
  [50, 1],
  [60000, 1001],
  [60, 1]
])('one hour absolute rational timing %i/%i', (num, den) => {
  const rate = { num, den }
  let max = 0
  for (let i = 0; i < 3600000; i += 37)
    max = Math.max(max, (Math.abs(seconds(frame(i / 1000, rate), rate) - i / 1000) * num) / den)
  expect(max).toBeLessThanOrEqual(0.500001)
})
test('Korean date, money and English compounds', () => {
  const { p, t } = fixture('2027년 12월 BARA STUDIO 3,500만 원')
  t.caption.mode = 'word'
  const list = planCaptions(p, t, 1).plan.generatedCues
  expect(list.map((c) => c.text)).toEqual(['2027년 12월', 'BARA STUDIO', '3,500만 원'])
  expect(list.every((c) => validWords(c, p.settings.frameRate))).toBe(true)
})
test('Split, silence, lock, speaker and merge', () => {
  const { t } = fixture('Hello world. Welcome back.', 30)
  expect(t.segments).toHaveLength(2)
  expect(gaps(t)).toEqual([[32, 38]])
  const joined = splice(t, t.segments[0].id, true)
  expect(joined.segments).toHaveLength(1)
  const a = change(t, [t.segments[0].id], (x) => ({ ...x, speaker: '01', locked: true }))
  expect(change(a, [a.segments[0].id], () => null).segments[0].speaker).toBe('01')
  expect(splice(t, t.segments[0].id, false).segments).toHaveLength(3)
})
test('Generated caption application, conflict, file restore and source change', () => {
  const { p, t, s } = fixture()
  const draft = planCaptions(p, t, 5)
  expect(() => accept(p, t, draft, 6)).toThrow('stale')
  const next = accept(p, t, draft, 5),
    restored = decode(encode(next))
  expect(active(restored).transcript).toEqual(active(next).transcript)
  expect(active(restored).captions!.tracks[0].cues[0].wordTimings).toHaveLength(3)
  s.tracks.at(-1)!.muted = true
  expect(revision(p, t.source)).not.toBe(t.sourceRevision)
  expect(() => accept(p, t, draft, 5)).toThrow('stale')
})
test('Manual and locked captions survive generated replacement', () => {
  const { p, t, s } = fixture()
  s.captions = emptyBook(s)
  const track = s.captions.tracks[0]
  track.cues = [
    makeCue(track.id, 'Manual', 90, 100),
    { ...makeCue(track.id, 'Locked', 110, 130), locked: true, generated: true }
  ]
  t.caption.config.policy = 'generated'
  expect(planCaptions(p, t, 1).plan.removedIds).toEqual([])
  track.locked = true
  expect(() => planCaptions(p, t, 1)).toThrow('locked')
})
test.each(['srt', 'vtt'] as const)('UTF-8 time and text roundtrip %s', (format) => {
  const { p, t, s } = fixture('안녕하세요. Hello there!', 12.345)
  const text = exportText(p, t, format, [], {
    times: true,
    speaker: false,
    status: false,
    words: false,
    original: false
  })
  const x = parseFile(text, format, freshTrack(s.id), p.settings.frameRate)
  expect(x.errors).toEqual([])
  expect(x.track.cues.map((c) => c.text)).toEqual(t.segments.map((x) => x.text))
  expect(x.track.cues[0].original?.startMs).toBe(12345)
})
test('Korean equivalence and review candidates', () => {
  const amounts = ['5,000만 원', '5천만 원', '오천만 원'].map((x) => normalize(x))
  expect(new Set(amounts).size).toBe(1)
  expect(classify(amounts[0], normalize('3,000만 원'))).toBe('number')
  expect(candidate('지피유   씨피유')).toBe('GPU CPU')
  const { t, p } = fixture('안녕하세요 바라 스튜디오입니다.')
  t.script = '안녕하세요. 바라 스튜디오입니다.'
  expect(compare(p, t).missing).toEqual([])
  expect(compare(p, t).rows[0].linked).toHaveLength(2)
})
