import { expect, test } from 'vitest'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { decode } from '../src/main/services/files'
import { defaults, type Save, type Internal } from '../src/shared/recovery/model'
import { diff } from '../src/shared/recovery/delta'
import { save, restore } from '../src/main/recovery/vault'
import { read } from '../src/main/recovery/disk'
import { active, contentLength } from '../src/shared/project'
import { batch } from '../src/renderer/src/large/catalog'
import { makeTrack } from '../src/renderer/src/timeline/factory'
test('3h 10000 clips, 100000 keys, full, patch, validated replay and equality', async () => {
  const root = await mkdtemp(join(tmpdir(), 'bench54-'))
  let p = decode(await readFile('test-output/Phase53/BARA_TIMELINE_STRESS_TEST.barastudio', 'utf8'))
  const s = active(p)
  s.tracks.push(makeTrack('audio', 1))
  s.instances![0].compound = true
  expect(contentLength(s)).toBe(324000)
  const session = randomUUID(),
    rows: Record<string, number>[] = []
  const ctx: Internal = {
    q: { op: 'list' },
    instance: randomUUID(),
    time: Date.now(),
    live: [],
    unclean: [],
    jobs: [],
    original: ''
  }
  const initial = performance.now()
  const q: Save = {
    kind: 'auto',
    settings: defaults,
    changes: {
      state: randomUUID(),
      last: null,
      revision: 1,
      full: false,
      dirtySequences: [s.id],
      dirtyEntities: [],
      dirtyRanges: []
    },
    op: 'store',
    session,
    project: p
  }
  let base = await save(root, q, ctx)
  const first = performance.now() - initial
  const id = s.tracks.find((t) => !t.locked && t.clips.length)!.clips[0].id
  for (let n = 0; n < 5; n++) {
    const next = batch(p, [id], { labelColor: n % 2 ? '#0000ff' : '#ff8800' })
    const changes = { ...q.changes, revision: n + 2, state: randomUUID(), dirtyEntities: [id] }
    const started = performance.now()
    const delta = diff(p, next)!
    const deltaMs = performance.now() - started
    const small = await save(root, { ...q, project: undefined, base: base.id, changes, delta }, ctx)
    const incremental = performance.now() - started
    expect(small.depth).toBe(n + 1)
    const a = performance.now()
    const full = await save(root, { ...q, project: next, changes }, ctx)
    const snapshot = performance.now() - a
    const b = performance.now()
    const restored = await restore(root, small.id)
    const replay = performance.now() - b
    const c = performance.now()
    await read(root, full.id)
    const integrity = performance.now() - c
    expect(JSON.stringify(restored.project)).toEqual(JSON.stringify((await restore(root, full.id)).project))
    rows.push({
      n,
      deltaMs,
      incremental,
      snapshot,
      replay,
      integrity,
      bytes: small.bytes,
      fullBytes: full.bytes,
      rss: process.memoryUsage().rss
    })
    p = next
    base = small
  }
  const statistics = (key: keyof (typeof rows)[number]) => {
    const a = rows.map((r) => r[key]).sort((a, b) => a - b)
    return { mean: a.reduce((a, b) => a + b) / a.length, median: a[2], p95: a[4] }
  }
  await mkdir('reports', { recursive: true })
  await writeFile(
    'reports/recovery-benchmark.json',
    JSON.stringify(
      {
        first,
        rows,
        incremental: statistics('incremental'),
        snapshot: statistics('snapshot'),
        replay: statistics('replay'),
        integrity: statistics('integrity'),
        peak: process.resourceUsage().maxRSS * 1024
      },
      null,
      2
    )
  )
}, 600000)
