import { test, expect } from 'vitest'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdir, mkdtemp, readFile, writeFile, rename, unlink } from 'node:fs/promises'
import { diff, replay } from '../../src/shared/recovery/delta'
import {
  defaults,
  patch,
  request,
  type Internal,
  type Save,
  type Item
} from '../../src/shared/recovery/model'
import { newProject, type Project } from '../../src/shared/project'
import { scan, location, file, mark, read, pack } from '../../src/main/recovery/disk'
import { restore, save, keepSet } from '../../src/main/recovery/vault'
import { execute, failure } from '../../src/main/recovery/operations'
import { Sessions, active } from '../../src/main/recovery/sessions'
import { atomic, encode, decode, retryFileCommit } from '../../src/main/services/files'
import { History, ProjectFiles } from '../../src/main/services/history'
import { plan, options } from '../../src/renderer/src/recovery/plan'
import { stress, scales } from '../fixture53'

export async function fixture() {
  const home = await mkdtemp(join(tmpdir(), 'bara54-'))
  const { root } = await location(home)
  const ctx: Internal = {
    q: { op: 'list' },
    instance: randomUUID(),
    time: Date.now(),
    jobs: [],
    original: '',
    live: [],
    unclean: []
  }
  const session = randomUUID()
  const make = (revision: number, p: Project, base?: string, prior?: Project): Save => ({
    session,
    kind: 'auto',
    settings: defaults,
    op: 'store',
    changes: {
      revision,
      state: randomUUID(),
      last: null,
      full: !prior,
      dirtyEntities: [],
      dirtyRanges: [],
      dirtySequences: []
    },
    ...(prior ? { base, delta: diff(prior, p)! } : { project: p })
  })
  const a = newProject('프로젝트'),
    b = { ...a, name: '두 번째' },
    c = { ...a, name: '세 번째' }
  return { home, root, ctx, session, make, a, b, c }
}
test('snapshot, sequential patches, full rotation and checksum rejection', async () => {
  const { root, ctx, make, a, b, c } = await fixture()
  const x = await save(root, make(1, a), ctx),
    y = await save(root, make(2, b, x.id, a), ctx),
    z = await save(root, make(5, c, y.id, b), ctx)
  expect(z.depth).toBe(2)
  expect((await restore(root, z.id)).project).toEqual(c)
  const next = { ...c, name: 'last' }
  const last = await save(root, make(6, next, z.id, c), { ...ctx, time: ctx.time + 900001 })
  expect(last.depth).toBe(0)
  const raw = await readFile(file(root, y.id), 'utf8')
  await writeFile(file(root, y.id), raw.replace('두 번째', '옛 이름'))
  await expect(restore(root, z.id)).rejects.toThrow()
  expect((await restore(root, x.id)).project.name).toBe(a.name)
  await writeFile(file(root, y.id), raw.slice(0, 50))
  expect((await scan(root, [], [])).health.damaged).toBe(1)
  await unlink(file(root, y.id))
  await expect(restore(root, z.id)).rejects.toThrow()
  expect((await restore(root, last.id)).project.name).toBe('last')
})
test('reject forged change order, session substitution and malformed patches', async () => {
  const { root, ctx, make, a, b } = await fixture()
  const x = await save(root, make(2, a), ctx)
  await expect(save(root, make(1, b, x.id, a), ctx)).rejects.toThrow()
  await expect(save(root, { ...make(4, b, x.id, a), session: randomUUID() }, ctx)).rejects.toThrow()
  const y = await save(root, make(4, b, x.id, a), ctx)
  const { meta, body } = await read(root, y.id)
  await writeFile(file(root, y.id), pack({ ...meta, sequence: 55 }, JSON.stringify(body)))
  await expect(restore(root, y.id)).rejects.toThrow()
  for (const key of ['__proto__', 'constructor', 'prototype']) {
    expect(patch.safeParse([{ path: [key], value: 'no' }]).success).toBe(false)
    expect(() => replay({}, [{ path: [key], value: 'no' }])).toThrow()
  }
  expect(request.safeParse({ op: 'remove', id: '../media' }).success).toBe(false)
})
test('arrays, independent changes, deletions, and credential guard', async () => {
  const a = { x: [2, 3], nested: { b: 1 } },
    b = { x: [4], nested: { time: 4 } }
  expect(replay(structuredClone(a), diff(a, b)!)).toEqual(b)
  expect(diff(b, b)).toEqual([])
  const f = await fixture()
  f.a.metadata.description = 'Bearer abcdefghijk123'
  await expect(save(f.root, f.make(1, f.a), f.ctx)).rejects.toThrow()
})
test('active markers, renderer interruption, clean exit and unconfirmed jobs', async () => {
  const { home } = await fixture(),
    first = new Sessions(home),
    second = new Sessions(home)
  await first.start()
  expect(active(first.state)).toBe(true)
  expect((await second.inspect()).live).toContain(first.id)
  await first.update({
    fault: true,
    pending: true,
    activeJobs: [
      { id: 'pending-1', kind: 'ai', status: 'running' },
      { id: 'output-1', kind: 'render', status: 'running' }
    ]
  })
  const state = await second.inspect()
  expect(state.unclean).toContain(first.id)
  expect(state.jobs.map((j) => j.status)).toEqual(['unknown', 'unknown'])
  await first.update({ cleanShutdown: true })
  expect((await second.inspect()).unclean).toEqual([])
})
test('pin and interruption protect parent chains, no dependent file removal', async () => {
  const { home, root, ctx, make, a, b } = await fixture()
  const x = await save(root, make(0, a), ctx),
    y = await save(root, make(1, b, x.id, a), ctx)
  await mark(root, y.id, { pinned: true, label: '테스트' })
  const { items } = await scan(root, [], [ctx.instance])
  expect(items.every((i) => i.interrupted)).toBe(true)
  const recent = {
    ...items[0],
    base: null,
    id: randomUUID(),
    pinned: false,
    interrupted: false,
    created: ctx.time + 90 * 86400000
  }
  const expired: Item = { ...recent, id: randomUUID(), created: ctx.time }
  const keep = keepSet([recent, ...items, expired], defaults, recent.created)
  expect(keep.has(expired.id)).toBe(false)
  expect(keep.has(x.id) && keep.has(y.id)).toBe(true)
  await expect(execute(home, { ...ctx, q: { op: 'remove', id: x.id } })).rejects.toThrow('dependency')
  await expect(execute(home, { ...ctx, q: { op: 'remove', id: y.id } })).rejects.toThrow('dependency')
})
test('verified location copy, storage disconnect and changed drive identity', async () => {
  const { home, root, ctx, make, a } = await fixture()
  const x = await save(root, make(1, a), ctx)
  const dest = join(home, 'external')
  await mkdir(dest)
  await execute(home, { ...ctx, q: { op: 'location' }, destination: dest })
  const custom = await location(home)
  expect(custom.root).not.toBe(root)
  expect((await restore(custom.root, x.id)).project).toEqual(a)
  const emergency = await execute(home, { ...ctx, q: { ...make(2, a), kind: 'emergency' } })
  expect((await restore(root, emergency.entry!.id)).project).toEqual(a)
  await rename(custom.root, custom.root + '-offline')
  expect((await location(home)).fallback).toBe(true)
  const y = await execute(home, { ...ctx, q: make(2, a) })
  expect(y.emergency).toBe(true)
  await mkdir(custom.root)
  await writeFile(join(custom.root, 'identity'), randomUUID())
  expect((await location(home)).fallback).toBe(true)
  expect((await restore(root, y.entry!.id)).project).toEqual(a)
})
test('disk issues, lock retry, atomic interruption and original conflict', async () => {
  const { root, a, b } = await fixture()
  for (const code of ['EACCES', 'ENOSPC', 'EROFS', 'EBUSY', 'EIO'])
    expect(failure({ code }).error).toBe(code === 'ENOSPC' ? 'space' : 'storage')
  let tries = 0
  await retryFileCommit(async () => {
    if (++tries < 3) throw Object.assign(Error(), { code: 'EBUSY' })
  })
  expect(tries).toBe(3)
  const path = join(root, 'test.barastudio'),
    original = encode(a)
  await atomic(path, original, decode, false)
  await expect(
    atomic(path, encode(b), decode, true, async () => {
      throw Error('interrupted')
    })
  ).rejects.toThrow()
  const files = new ProjectFiles(new History(root))
  await expect(files.save(path, b, true, 'not-equal')).rejects.toThrow()
  expect(await readFile(path, 'utf8')).toEqual(original)
})
test('selected item preview protects edits and locks', () => {
  const p = stress(scales[0])
  const q = structuredClone(p)
  q.sequences[0].tracks[0].clips[0].name = 'corrected'
  const item = options(q).find((i) => i.kind === 'clip')!
  expect(plan(p, q, item, 'keep', 1, 2).next).toBeUndefined()
  expect(plan(p, q, item, 'use', 1, 2).next!.sequences[0].tracks[0].clips[0].name).toBe('corrected')
  const keys = options(q).find((i) => i.kind === 'keys')!
  const first = p.sequences[0].tracks[0].clips[0]
  delete first.animation
  const partial = plan(p, q, keys, 'use', 1, 2).next!.sequences[0].tracks[0].clips[0]
  expect(partial.animation).toEqual(q.sequences[0].tracks[0].clips[0].animation)
  expect(partial.name).toBe(first.name)
  p.sequences[0].tracks[0].locked = true
  expect(plan(p, q, item, 'use', 1, 2).next).toBeUndefined()
  expect(plan(p, q, options(q)[0], 'copy', 1, 2).next?.sequences).toHaveLength(2)
})

test('malformed pin is fail closed, acknowledged discard and saved-only sessions stay quiet', async () => {
  const { home, root, ctx, make, a, b } = await fixture()
  const x = await save(root, { ...make(1, a), project: undefined, serialized: JSON.stringify(a) }, ctx)
  const interrupted = { ...ctx, unclean: [ctx.instance] }
  await writeFile(join(root, x.id + '.note'), '{')
  await expect(execute(home, { ...ctx, q: { op: 'remove', id: x.id } })).rejects.toThrow('dependency')
  const m = await save(root, { ...make(2, b), kind: 'manual' }, ctx)
  expect((await execute(home, interrupted)).items?.some((i) => i.interrupted)).toBe(false)
  const next = await save(root, make(3, a, m.id, b), ctx)
  expect((await execute(home, interrupted)).items?.find((i) => i.id === next.id)?.interrupted).toBe(true)
  await execute(home, { ...ctx, q: { op: 'ack', id: next.id } })
  expect((await execute(home, interrupted)).items?.some((i) => i.interrupted)).toBe(false)
  expect((await restore(root, x.id)).project).toEqual(a)
})
test('recovery of 150 queued jobs verifies 117 original receipts, keeps 33 pending and isolates unknown responses', async () => {
  const { home, a } = await fixture()
  const { make } = await import('../../src/shared/imageGen/plan')
  const { defaults, empty } = await import('../../src/shared/imageGen/model')
  const { Journal, parts } = await import('../../src/main/imageGen/storage')
  const { projectCopy } = await import('../../src/main/recovery/copy')
  const { empty: emptyAI } = await import('../../src/shared/ai/project')
  const { createCanvas } = await import('@napi-rs/canvas')
  const { hash } = await import('../../src/main/imageGen/pixels')
  const path = join(home, 'local.barastudio')
  const journal = new Journal(join(home, 'ImageHistory'), path, a.id)
  const lib = empty()
  const grants: string[] = []
  const canvas = createCanvas(80, 80),
    pen = canvas.getContext('2d')
  for (let i = 0; i < 150; i++) {
    const j = make(a, {
      params: { ...defaults(), model: 'test.safetensors', seed: i },
      prompt: 'test scene ' + i,
      negative: '',
      ref: '',
      parent: ''
    })
    lib.jobs.push(j)
    if (i >= 117) {
      await journal.save(j)
      continue
    }
    const dir = join(home, ...parts(j))
    await mkdir(dir, { recursive: true })
    const file = join(dir, 'v0_' + j.id + '.png')
    pen.fillStyle = 'rgb(' + i + ',80,90)'
    pen.fillRect(0, 0, 80, 80)
    const buf = canvas.toBuffer('image/png')
    await writeFile(file, buf)
    grants.push(file)
    await journal.save({ ...j, phase: 'Review' }, file, {
      id: randomUUID(),
      job: j.id,
      media: randomUUID(),
      width: 80,
      height: 80,
      originalWidth: 80,
      originalHeight: 80,
      bytes: buf.length,
      at: Date.now(),
      ms: 0,
      hash: hash(buf),
      visual: hash(buf),
      flags: [],
      serverVersion: '',
      reportedCost: null,
      peak: null,
      status: 'Review',
      locked: false,
      star: false,
      repeat: false,
      rating: 0,
      tags: [],
      notes: '',
      checks: []
    })
  }
  const p = { ...a, ai: { ...emptyAI(), images: lib } }
  const copy = await projectCopy(p, { home, path, grants })
  const saved = copy.ai!.images!
  expect(saved.results).toHaveLength(117)
  expect(saved.jobs.filter((j) => j.phase === 'Queued')).toHaveLength(33)
  expect(saved.jobs.every((j) => j.project === copy.id)).toBe(true)
  expect(p.ai.images.results).toHaveLength(0)
  await journal.save({ ...lib.jobs[117], phase: 'Uploading' })
  const incomplete = await projectCopy(
    {
      ...p,
      ai: {
        ...p.ai,
        images: { ...lib, jobs: [lib.jobs[117], { ...lib.jobs[118], prompt: 'changed' }, lib.jobs[119]] }
      }
    },
    { home, path, grants }
  )
  expect(incomplete.ai!.images!.jobs.map((x) => x.phase)).toEqual(['Unknown', 'Unknown', 'Queued'])
}, 180000)
