import { test, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { decode } from '../src/main/services/files'
import { active } from '../src/shared/project'
import { revision } from '../src/shared/duck/model'
import { revision as transcriptRevision } from '../src/shared/speech/transcript'
import { analyze } from '../src/shared/storyboard/source'
import { timingPlan } from '../src/shared/production/timing'
import { assess, outputKey, rebuild } from '../src/shared/production/pipeline'
import { prepare } from '../src/shared/production/prepare'
import { directionBrief } from '../src/shared/production/director'
function demo() {
  return decode(
    readFileSync('test-output/Phase4_Ready/Full_Production_20M/Full_Production_20M.barastudio', 'utf8')
  )
}
test('20 minute edit · model a three-second extension without replacing recorded speech or approved edits', async () => {
  const p = demo(),
    s = active(p),
    b = p.ai!.storyboard!
  const a = analyze(p, b.settings),
    i = 74
  expect(a.lines[i].source).toBe('tts')
  a.lines[i].end += 3
  for (const l of a.lines.slice(i + 1)) {
    l.start += 3
    l.end += 3
  }
  a.end += 3
  const retimed = timingPlan(p, b, a)
  expect(retimed.board.total).toBe(36090)
  expect(retimed.changes.slice(i + 1).every((x) => x.delta === 90 && x.samples === 144000)).toBe(true)
  expect(retimed.conflicts).toEqual([])
  const video = s.tracks.find((x) => x.id === 'V1')!
  video.locked = true
  expect(timingPlan(p, b, a).conflicts).toContain('V1')
  video.locked = false
  const line = p
    .ai!.writer!.draft.chapters.flatMap((c) => c.paragraphs.flatMap((x) => x.sentences))
    .find((x) => x.id === a.lines[i].id)!
  line.text = '자주 쓰는 값을 가까이 두고, 필요한 순간에 다시 읽습니다.'
  line.revision++
  const selection = rebuild(p, 'changed')
  expect(selection.scenes).toContain(b.scenes[i].id)
  expect(assess(p).q.findings.some((x) => x.code === 'voice')).toBe(true)
  const next = await prepare(p, [11, 13], [], selection.scenes, undefined, true)
  expect(next.ai.storyboard!.lines[i].text).toBe(line.text)
  expect(next.ai.storyboard!.scenes.at(-1)).toEqual(b.scenes.at(-1))
  expect(next.ai.stock?.plan?.rows.at(-1)).toEqual(p.ai!.stock?.plan?.rows.at(-1))
  expect(active(next).narration).toEqual(s.narration)
  expect(next.ai.images).toEqual(p.ai!.images)
  expect(b.total).toBe(36000)
}, 30000)
test('20 minute edit · changing music invalidates the mix and render, leaving the script intact', () => {
  const p = demo(),
    s = active(p),
    key = outputKey(p),
    before = revision(s),
    d = p.ai!.writer!.draft
  const t = s.transcript!
  console.log(
    'Revision before edit',
    t.sourceRevision === transcriptRevision(p, t.source),
    s.autoMix?.sourceRevision === before
  )
  const music = s.tracks.find((x) => x.id === 'A2')!.clips[0]
  if (music.type !== 'audio') throw Error('missing music')
  music.audio.gainDb -= 3
  expect(outputKey(p)).not.toBe(key)
  expect(revision(s)).not.toBe(before)
  expect(assess(p).q.findings.some((f) => f.code === 'mix')).toBe(true)
  expect(assess(p).done).not.toContain(20)
  const brief = directionBrief(p)
  expect(brief.scenes).toHaveLength(150)
  expect(p.ai!.writer!.draft).toBe(d)
}, 30000)
