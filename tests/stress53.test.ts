import { test, expect } from 'vitest'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdir, writeFile, readFile, mkdtemp } from 'node:fs/promises'
import { active, contentLength } from '../src/shared/project'
import { frameToSample, sampleToFrame } from '../src/shared/audio/clock'
import { indexOfCues } from '../src/shared/subtitles/model'
import { serialize } from '../src/shared/subtitles/formats'
import { evaluateChannel } from '../src/shared/animation/evaluate'
import { decode, encode } from '../src/main/services/files'
import { checkpoint } from '../src/main/large/journal'
import { changes } from '../src/shared/large/recovery'
import { changesSinceSave } from '../src/renderer/src/large/changes'
import { record, navigate } from '../src/renderer/src/history/core'
import { defaults, startHistory, dirty } from '../src/renderer/src/history/model'
import { directory, laneIndex, expandSelection } from '../src/renderer/src/timeline/viewport'
import { catalog, batch } from '../src/renderer/src/large/catalog'
import { sliceTimeline } from '../src/renderer/src/timeline/ripple'
import { stress, scales } from './fixture53'
const report = async (name: string, x: unknown) =>
  writeFile('reports/' + name + '.json', JSON.stringify(x, null, 2))
test('10000 clips and subtitles, 100000 transform keys, history, ripple, 3h clock and export', async () => {
  const p = stress(scales[4]),
    s = active(p),
    rate = p.settings.frameRate
  await mkdir('reports', { recursive: true })
  const cc = s.captions!.tracks[0],
    sub = indexOfCues(cc.cues)
  const index = catalog(p)
  expect(index.search('자막 10000', 'subtitle').length).toBe(1)
  const events = [0, 1800, 3600, 5400, 7200, 9000, 10799].map((seconds) => {
    const f = seconds * 30,
      n = frameToSample(f, rate, 48000)
    const hits = s.tracks.flatMap((t) => laneIndex(t.clips).between(f, f + 1)).map((c) => c.id)
    expect(hits).toEqual(
      directory(s)
        .items.filter((c) => c.startFrame <= f && c.startFrame + c.durationFrames > f)
        .map((c) => c.id)
    )
    expect(sub.at(f)).toEqual(cc.cues.filter((c) => c.startFrame <= f && c.endFrame > f))
    expect(sampleToFrame(n, rate, 48000)).toBe(f)
    return { seconds, frame: f, sample: n, clips: hits.length, captions: sub.at(f).map((c) => c.id) }
  })
  let keys = 0,
    maxError = 0
  for (const c of directory(s).items) {
    const ch = c.animation!.channels[0]
    keys += ch.keys.length
    for (let i = 1; i < ch.keys.length; i++) {
      const a = ch.keys[i - 1],
        b = ch.keys[i]
      maxError = Math.max(
        maxError,
        Math.abs(evaluateChannel(ch, (a.frame + b.frame) / 2, 0) - (a.value + b.value) / 2)
      )
    }
  }
  expect(maxError).toBeLessThan(1e-7)
  expect(keys).toBe(100000)
  const dir = 'test-output/Phase53'
  for (const fmt of ['srt', 'vtt'] as const) {
    const data = serialize(cc, fmt, rate)
    expect(data.match(/-->/g)?.length).toBe(10000)
    await writeFile(join(dir, 'Stress.' + fmt), data)
  }
  const time = performance.now()
  const chosen = expandSelection(
    s,
    directory(s)
      .items.slice(0, 1000)
      .map((c) => c.id),
    true
  )
  const selectionMs = performance.now() - time
  const q = batch(p, chosen, { labelColor: '#266aba' }),
    move = performance.now()
  const diff = new Map()
  sliceTimeline(p, diff, new Set(s.tracks.map((t) => t.id)), [[0, 10]], false, 10)
  const rippleMs = performance.now() - move
  expect(diff.size).toBe(10000)
  const begin = performance.now()
  const history = record(startHistory(p), p, q, { type: 'batch', label: 'projectPerformance' }, defaults)
  const batchHistoryMs = performance.now() - begin
  const u = navigate(history, q, 0)!
  expect(dirty(u.history)).toBe(false)
  expect(navigate(u.history, u.project, 1)!.project).toBe(q)
  const delta = changes.parse(changesSinceSave(q, history, 1))
  expect(delta.dirtyRanges.length).toBe(1)
  const root = await mkdtemp(join(tmpdir(), 'BARA-Large53-'))
  const path = join(root, 'state.barastudio')
  await writeFile(path, encode(q))
  const meta = await checkpoint(root, path, p.id, q.updatedAt, delta)
  expect(JSON.parse(await readFile(meta, 'utf8')).delta).toEqual(delta)
  await report('timeline-index-validation', {
    events,
    keys,
    maxError,
    selectionMs,
    rippleMs,
    rippleClips: diff.size,
    batchHistoryMs,
    dirtyRanges: delta.dirtyRanges,
    captions: cc.cues.length
  })
  const steps = []
  let current = stress(scales[0]),
    h = startHistory(current)
  const first = current
  const start = performance.now()
  for (let i = 0; i < 1000; i++) {
    const next = batch(current, ['c0'], { enabled: i % 2 !== 0 })
    h = record(h, current, next, { type: 'batch', label: 'projectPerformance' }, { ...defaults, steps: 1000 })
    current = next
    if ([99, 499, 999].includes(i)) steps.push({ n: i + 1, bytes: h.bytes, ms: performance.now() - start })
  }
  expect(h.cursor).toBe(1000)
  const initial = navigate(h, current, 0)!
  expect(initial.project).toBe(first)
  expect(navigate(initial.history, first, 1000)!.project).toBe(current)
  await report('history-performance', { steps, batchItems: chosen.length, batchHistoryMs, restored: true })
  const cases = []
  for (const file of [
    'Nested_Sequence_Test',
    'Compound_Clip_Test',
    'Balanced_Growth_LongForm_Test',
    'KidoSong_Multi_Sequence_Test',
    'Newssue_Economic_Test'
  ]) {
    const doc = decode(await readFile(join(dir, file, file + '.barastudio'), 'utf8'))
    const seq = active(doc)
    cases.push({
      file,
      sequences: doc.sequences.length,
      frames: contentLength(seq),
      clips: directory(seq).items.length,
      instances: seq.instances?.length ?? 0,
      chapters: seq.chapters?.length ?? 0,
      cues: seq.captions?.tracks.reduce((n, t) => n + t.cues.length, 0)
    })
  }
  await report('sequence-integration', cases)
}, 600000)
test('100 tracks including automation, navigation chapters and a live referenced sub-sequence', async () => {
  const p = stress([10000, 99, 10000, 100000]),
    main = active(p)
  const { makeSequence } = await import('../src/renderer/src/timeline/commands')
  const { nest } = await import('../src/renderer/src/large/sequences')
  const sub = makeSequence('Chapter group', p.settings, 1, 1)
  sub.tracks = [main.tracks.pop()!]
  main.tracks.push({
    ...makeSequence('Audio', p.settings, 0, 1).tracks[0],
    automationHz: 48000,
    automation: [
      { id: 's', sample: 0, valueDb: -12, mode: 'linear' },
      { id: 'e', sample: 518400000, valueDb: 0, mode: 'linear' }
    ]
  })
  main.chapters = main.markers.map((m) => ({ ...m, id: 'chapter-' + m.id }))
  main.markers = main.markers.map((m) => ({ ...m, durationFrames: undefined }))
  p.sequences.push(sub)
  const project = nest({ ...p, name: 'BARA_TIMELINE_STRESS_TEST' }, sub.id, 0)
  const data = encode(project),
    s = active(decode(data))
  expect(s.tracks.length).toBe(100)
  expect(directory(s).items.length).toBe(10000)
  expect(contentLength(s)).toBe(324000)
  await writeFile('test-output/Phase53/BARA_TIMELINE_STRESS_TEST.barastudio', data)
}, 120000)
test('two actual camera sources, cut leaves master audio unchanged', async () => {
  const { cameras, switchAngle } = await import('../src/renderer/src/large/angles')
  const p = decode(
    await readFile(
      'test-output/Phase53/Timeline_Virtualization_Test/Timeline_Virtualization_Test.barastudio',
      'utf8'
    )
  )
  const q = cameras(
    p,
    p.mediaAssets.map((a) => a.id),
    p.mediaAssets[0].id,
    'Angles'
  )
  const v = { ...q, activeSequenceId: q.sequences.at(-1)!.id }
  const s = active(v),
    cut = switchAngle(v, s.angles!.sources[1], 30)
  const restored = active(decode(encode(cut)))
  expect(restored.tracks[0].clips.map((c) => c.assetId)).toEqual(p.mediaAssets.map((a) => a.id))
  expect(restored.tracks.at(-1)!.clips).toEqual(s.tracks.at(-1)!.clips)
  expect(restored.tracks.at(-1)!.clips.length).toBe(1)
  await writeFile('test-output/Phase53/Camera_Angles.barastudio', encode(cut))
})
