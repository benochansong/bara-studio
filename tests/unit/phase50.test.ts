import { it, expect } from 'vitest'
import { readFile, writeFile, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { query } from '../../src/shared/qa/model'
import { buildRequest } from '../../src/shared/oneclick/model'
import { newProject, active, contentLength } from '../../src/shared/project'
import { decode, encode, rebase, retryFileCommit } from '../../src/main/services/files'
import { outputKey } from '../../src/shared/production/pipeline'
import { produce } from '../../src/renderer/src/oneclick/produce'
import { startHistory, redoable, defaults } from '../../src/renderer/src/history/model'
import { navigate, record } from '../../src/renderer/src/history/core'
import { act, src, p, cut, clips } from './historyFixture'

it('accepts only fixed QA operations with no supplied paths, credentials or executables', () => {
  expect(query.safeParse({ op: 'render', ko: false }).success).toBe(true)
  for (const bad of [{ file: 'test' }, { exe: 'x' }, { apiKey: 'x' }, { op: 'execute' }, { ko: 1 }])
    expect(query.safeParse({ op: 'import', ko: true, ...bad }).success).toBe(false)
})
it('undo and redo 100 separate timeline transactions with linked AV, image and split', () => {
  let state = { project: p, history: startHistory(p) }
  for (let i = 0; i < 100; i++) {
    const n = Math.floor(i / 4)
    const operation =
      i % 4 === 1
        ? cut(state.project, n * 180 + 72)
        : {
            type: 'place' as const,
            input: i % 4 === 0 ? src(0, n * 180) : src(1, n * 180 + ((i % 4) - 2) * 30, 'V2')
          }
    state = act(state.project, operation, state.history)
  }
  expect(state.history.entries).toHaveLength(100)
  const last = encode(state.project)
  expect(clips(state.project, 'A1')).toHaveLength(50)
  for (let i = 99; i >= 0; i--) state = navigate(state.history, state.project, i)!
  expect(encode(state.project)).toBe(encode(p))
  for (let i = 1; i <= 100; i++) state = navigate(state.history, state.project, i)!
  expect(encode(decode(encode(state.project)))).toBe(last)
  const back = navigate(state.history, state.project, 99)!
  expect(redoable(back.history)).toBe(true)
  expect(act(back.project, cut(back.project, -1), back.history).history).toBe(back.history)
  expect(() =>
    record(
      back.history,
      back.project,
      { ...back.project, name: '' },
      { type: 'project', label: 'projectSettings' },
      defaults
    )
  ).toThrow()
  expect(redoable(back.history)).toBe(true)
  const branch = act(back.project, { type: 'place', input: src(1, 5000, 'V2') }, back.history)
  expect(redoable(branch.history)).toBe(false)
}, 120000)

async function create(n: number, seconds: number) {
  const project = newProject('통합 검사')
  const m = p.mediaAssets[1]
  project.mediaAssets.push(m)
  const r = buildRequest({
    topic: '가상 시간',
    script: Array.from({ length: n }, (_, i) => '작은 습관을 기록해요 ' + (i + 1)).join('\n'),
    assets: [m.id],
    rights: true,
    approved: true,
    inputType: 'Script',
    targetDuration: seconds,
    sample: true,
    source: '가상 자료',
    data: '이름,분\n읽기,15\n걷기,25',
    overrides: [{ index: 3, image: m.id, locked: true, caption: '잠금' }]
  })
  return produce(project, r, { offline: [] })
}
it('links creator transitions under generated cards without touching titles, charts or locked shots and restores ten times', async () => {
  const q = await create(12, 60),
    s = active(q),
    fx = s.transitions ?? []
  expect(fx.length).toBeGreaterThan(0)
  for (const i of [0, 3, 6]) {
    const c = clips(q)[i]
    expect(fx.some((x) => x.startFrame < c.startFrame + c.durationFrames && x.endFrame > c.startFrame)).toBe(
      false
    )
  }
  const folder = await mkdtemp(join(tmpdir(), 'bara-qa-'))
  const file = join(folder, '복합.barastudio')
  const before = encode(rebase(q, file))
  let data = before
  for (let i = 0; i < 10; i++) {
    await writeFile(file, data)
    const copy = decode(await readFile(file, 'utf8'))
    expect(outputKey(copy)).toBe(outputKey(q))
    data = encode(copy)
    expect(data === before).toBe(true)
  }
}, 120000)
it.each([
  [40, 300],
  [100, 900],
  [150, 1200],
  [210, 1800]
])(
  'plans and saves %i scenes over %i seconds without rendering',
  async (n, duration) => {
    const q = await create(n, duration)
    expect(contentLength(active(q))).toBe(duration * 30)
    expect(active(q).captions?.tracks[0].cues).toHaveLength(n)
    const a = performance.now(),
      data = encode(q),
      b = performance.now(),
      copy = decode(data),
      c = performance.now()
    expect(outputKey(copy)).toBe(outputKey(q))
    expect(clips(copy)).toHaveLength(n)
    console.log(
      'QA-METRIC',
      JSON.stringify({
        n,
        duration,
        clips: active(copy).tracks.reduce((s, t) => s + t.clips.length, 0),
        encode: b - a,
        decode: c - b,
        bytes: Buffer.byteLength(data)
      })
    )
  },
  180000
)

it('retries a transient checkpoint lock, propagates permanent disk faults and never loops on denial', async () => {
  let calls = 0
  const fault = (code: string) => Object.assign(new Error('simulated IO'), { code })
  await retryFileCommit(async () => {
    if (++calls < 3) throw fault('EBUSY')
  })
  expect(calls).toBe(3)
  calls = 0
  await expect(
    retryFileCommit(async () => {
      calls++
      throw fault('ENOSPC')
    })
  ).rejects.toMatchObject({ code: 'ENOSPC' })
  expect(calls).toBe(1)
  calls = 0
  await expect(
    retryFileCommit(async () => {
      calls++
      throw fault('EACCES')
    })
  ).rejects.toMatchObject({ code: 'EACCES' })
  expect(calls).toBe(5)
})
