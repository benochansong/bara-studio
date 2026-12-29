import { test, expect } from 'vitest'
import { active, newProject, type Project } from '../../src/shared/project'
import { defaults, names, production, dimensions, parents } from '../../src/shared/production/model'
import { configure, prepare, distribution } from '../../src/shared/production/prepare'
import { snapshot, assess, approve, rebuild, outputKey } from '../../src/shared/production/pipeline'
import { timingPlan } from '../../src/shared/production/timing'
import { inspect } from '../../src/shared/production/quality'
import { reports, budget } from '../../src/shared/production/reports'
import { groups, packageQuery } from '../../src/shared/production/ipc'
import { chapter, paragraph } from '../../src/shared/script/chapters'
import { encode, decode } from '../../src/main/services/files'
import { analyze } from '../../src/shared/storyboard/source'
import { type Charge } from '../../src/shared/ai/cloud'
import { p as fixture } from './historyFixture'
import { base } from '../../src/shared/sync/draft'
import { record, navigate } from '../../src/renderer/src/history/core'
import { startHistory, defaults as hist } from '../../src/renderer/src/history/model'
function draft() {
  const p = configure(newProject('Integration'), {
    ...defaults(4, '걷는 시간'),
    research: 'None',
    target: 60,
    ratio: [0, 100, 0, 0, 0, 0]
  })
  const d = p.ai.writer!.draft,
    c = chapter('아침')
  for (const text of [
    '찬 바람이 들어옵니다.',
    '길가에 낙엽이 쌓입니다.',
    '천천히 길을 따라 걸어 봅니다.',
    '다시 집으로 돌아갑니다.'
  ])
    c.paragraphs.push(paragraph(text, d.settings))
  d.chapters.push(c)
  return p
}
const run = async () => snapshot(await prepare(draft(), [9, 10, 11, 13], []), [])
test.each(names)('Preset %s configures a real writer and project', (name) => {
  const i = names.indexOf(name),
    k = defaults(i, 'BARA'),
    p = configure(newProject(), k)
  expect(p.settings).toMatchObject(dimensions(k))
  expect(p.ai.writer!.draft.settings.target).toBe(k.target)
  expect(p.ai.production!.config.mode).toBe('Semi Automatic')
  expect(decode(encode(p)).ai?.research?.studies[0].queries).toContain('BARA')
})
test.each([1, 2, 7, 12, 13, 120, 150, 1000, 3000])('Largest remainders sum to %d', (n) => {
  const a = distribution(n, defaults().ratio)
  expect(a.reduce((s, v) => s + v, 0)).toBe(n)
  if (n === 12) expect(a[1]).toBe(4)
  if (n === 150) expect(a).toEqual([60, 45, 15, 15, 9, 6])
})
test('No automatic authorizations, simulated assets or fictitious exports', async () => {
  const p = await run(),
    a = assess(p)
  expect(a.stages).toHaveLength(20)
  expect(a.done).toContain(9)
  expect(a.done).not.toContain(6)
  expect(a.q.approved).toBe(0)
  expect(a.q.blocked).toBe(true)
  expect(a.done).not.toContain(20)
  expect(a.stages[9].status).toBe('Waiting for Approval')
  expect(approve(p, 10, []).ai.production.stages[9].approved).toBe(true)
  expect(() => approve(p, 19, [])).toThrow('review')
  for (const [i, deps] of parents.entries()) expect(deps.every((x) => x < i + 1)).toBe(true)
  expect(p.mediaAssets).toHaveLength(0)
})
test('Prompt reuse on resume, locked items, checkpoint dedup and undo', async () => {
  const p = await run()
  const a = snapshot(await prepare(p, [11, 13], []), [])
  expect(a.ai.visualPrompts?.docs.length).toBeGreaterThan(0)
  expect(a.ai.visualPrompts).toEqual(p.ai.visualPrompts)
  expect(a.ai.production.checkpoints.length).toBe(p.ai.production.checkpoints.length)
  const s = a.ai.storyboard!.scenes[0]
  s.locked = true
  const r = rebuild(a, 'scene', s.id)
  expect(r.locks).toContain(s.id)
  const next = await prepare(a, [11], [], [s.id])
  expect(next.ai.visualPrompts).toEqual(a.ai.visualPrompts)
  const before = newProject(),
    after = configure(before, defaults(0, 'Topic'))
  const h = record(startHistory(before), before, after, { type: 'ai', label: 'aiScript' }, hist)
  expect(navigate(h, after, 0)!.project).toEqual(before)
})
test('Content changes invalidate the affected scene and approvals, preserving the old artifact', async () => {
  const p = approve(await run(), 10, []),
    s = p.ai.storyboard!.scenes[0]
  p.ai.writer!.draft.chapters[0].paragraphs[0].sentences[0].text = '색이 바뀝니다.'
  expect(assess(p).done).not.toContain(10)
  expect(rebuild(p, 'changed').scenes).toContain(s.id)
  expect(s.shots.length).toBeGreaterThan(0)
})
test.each([0, 1, 2])('Plan integer +3s ripple with lock conflicts %d', async (i) => {
  const p = await run(),
    b = p.ai.storyboard!,
    a = analyze(p, b.settings)
  b.scenes = b.scenes.slice(0, a.lines.length)
  b.scenes.forEach((s, k) => {
    s.parts = [[a.lines[k].id, 0, 1]]
    a.lines[k].start = s.start / 30
  })
  const j = b.scenes.findIndex((_, x) => x > 0 && x < a.lines.length)
  expect(j).toBeGreaterThan(0)
  a.lines.slice(j).forEach((x) => {
    x.start += 3
    x.end += 3
  })
  a.end += 3
  if (i === 1) b.scenes[j].locked = true
  if (i === 2) b.scenes[j].manual = true
  const out = timingPlan(p, b, a)
  expect(out.changes[j]).toMatchObject({ delta: 90, samples: 144000 })
  expect(out.conflicts.length > 0).toBe(i !== 0)
  expect(out.board.total - b.total).toBe(90)
  expect(out.board.scenes.map((s) => s.id)).toEqual(b.scenes.map((s) => s.id))
})
test('Audio transition from sample 1400 to 1400 is not a frame collision', () => {
  const p = configure(structuredClone(fixture), defaults(0, 'Review')),
    s = active(p)
  const track = s.tracks.find((t) => t.id === 'A1')!
  track.clips = [0, 1].map((i) => ({
    ...base('A1', crypto.randomUUID(), 'Audio', 0, i + 1),
    assetId: p.mediaAssets[2].id,
    type: 'audio',
    audio: {
      gainDb: 0,
      muted: false,
      pan: 0,
      fadeIn: 0,
      fadeOut: 0,
      edit: { version: 1, hz: 48000, head: i ? 1400 : 0, tail: i ? 0 : 200 }
    }
  }))
  const overlap = (p: Project) => inspect(p).findings.some((x) => x.code === 'overlap')
  expect(overlap(p)).toBe(false)
  const c = track.clips[1]
  if (c.type === 'audio') c.audio.edit!.head = 1399
  expect(overlap(p)).toBe(true)
})
test('Mixed data reports contain only requested artifacts and no raw credentials', async () => {
  const p = await run()
  const found = reports(p, [...groups])
  expect(found.has('Storyboard/Storyboard.json')).toBe(true)
  expect(found.has('Subtitles/Track_1.srt')).toBe(false)
  expect(reports(p, ['Project']).size).toBe(0)
  expect(
    packageQuery.safeParse({ op: 'production', project: p, action: 'package', ko: true, include: ['../bad'] })
      .success
  ).toBe(false)
  expect(production.safeParse({ ...p.ai.production, apiKey: 'not permitted' }).success).toBe(false)
  expect(() => configure(newProject(), { ...defaults(0, 'a'), ratio: [1] })).toThrow()
})
test('Plan changes alone do not change output fingerprint. Music edits do', async () => {
  const p = await run(),
    key = outputKey(p)
  expect(outputKey(snapshot(p, []))).toBe(key)
  active(p).tracks.find((t) => t.id === 'A2')!.volume = -6
  expect(outputKey(p)).not.toBe(key)
})
test('Account estimates and pending reservations remain distinct', () => {
  const rows = ['estimated', 'reserved', 'uncertain'].map((state, i) => ({
    project: 'p',
    at: Date.now(),
    state,
    reserved: i + 1,
    tokens: 2
  })) as Charge[]
  expect(budget(rows, 'p', 10)).toMatchObject({ held: 2, estimate: 1, unknown: 1, available: 4, tokens: 6 })
  expect(budget(rows, 'q', null).available).toBeNull()
})

test('Updating an untouched wizard topic preserves authored text and flags stale projects', async () => {
  const p = configure(newProject('topic'), defaults(0, 'A'))
  const q = configure(p, defaults(1, 'B'))
  expect(q.ai.writer!.draft.settings.topic).toBe('B')
  const authored = await run()
  const changed = configure(authored, defaults(1, 'Different'))
  expect(changed.ai.writer).toEqual(authored.ai.writer)
  expect(assess(changed).done).not.toContain(5)
  expect(inspect(changed).findings.some((x) => x.code === 'topic')).toBe(true)
})
test('Rebuilding changed lines preserves all other stock suggestions and locked scenes', async () => {
  const p = await run(),
    b = p.ai.storyboard!
  const line = p.ai.writer!.draft.chapters[0].paragraphs[0].sentences[0]
  line.text = '하늘이 밝아집니다.'
  const r = rebuild(p, 'changed')
  const q = await prepare(p, [11, 13], [], r.scenes, undefined, true)
  expect(q.ai.storyboard!.lines[0].text).toBe(line.text)
  expect(q.ai.stock!.plan!.rows.at(-1)).toEqual(p.ai.stock!.plan!.rows.at(-1))
  b.scenes[0].locked = true
  await expect(prepare(p, [11, 13], [], r.scenes, undefined, true)).rejects.toThrow('locked')
  expect(p.ai.storyboard!.lines[0].text).not.toBe(line.text)
})
