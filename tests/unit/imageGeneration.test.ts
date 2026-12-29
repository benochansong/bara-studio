import { traceMedia } from '../../src/shared/imageGen/origin'
import { test, expect } from 'vitest'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtemp, readFile } from 'node:fs/promises'
import { createCanvas } from '@napi-rs/canvas'
import { mock, png, sample, status } from '../fixtures/imageGen'
import {
  imageQuery,
  job,
  server,
  empty,
  library,
  providers,
  defaults,
  quality,
  blank,
  type Job,
  type Output
} from '../../src/shared/imageGen/model'
import {
  cost,
  retryJob,
  targets,
  upsert,
  duplicate,
  approve,
  register,
  recover,
  stale
} from '../../src/shared/imageGen/plan'
import { build, validate, readGraph } from '../../src/shared/imageGen/workflow'
import { Comfy, base } from '../../src/main/imageGen/comfy'
import { amount, endpoint, response, request } from '../../src/main/imageGen/cloud'
import { analyze, decode, finish, header, placement, prepare, raster } from '../../src/main/imageGen/pixels'
import { Journal, inside, space, store, readImage, writeUnique } from '../../src/main/imageGen/storage'
import { settings } from '../../src/shared/ai/config'
import { encode, decode as open } from '../../src/main/services/files'
import { inspectMedia } from '../../src/main/media/analysis'
import { bridge, commit } from '../../src/renderer/src/storyboard/bridge'
import { active } from '../../src/shared/project'
import { current, draft, start } from '../../src/shared/visualPrompt/model'
import { generate } from '../../src/shared/visualPrompt/compiler'
import { create, actor } from '../../src/shared/visualPrompt/profiles'
import { sources } from '../../src/shared/visualPrompt/direction'
const signal = () => AbortSignal.timeout(12000)
const root = () => mkdtemp(join(tmpdir(), 'Bara38-한글-'))
const cases: Record<string, (s: ReturnType<typeof sample>) => unknown> = {
  '01 providers': () => expect(providers).toContain('ComfyUI'),
  '02 loopback': () => expect(base(defaults().server)).toBe('http://127.0.0.1:8188'),
  '03 offline': async () => {
    const m = await mock()
    m.close()
    await expect(new Comfy(m.address).inspect(signal())).rejects.toThrow('offline')
  },
  '04 stats': () => expect(status.available).toBeLessThan(status.total),
  '05 nodes': ({ j }) => expect(build(j, status).graph.out.class_type).toBe('SaveImage'),
  '06 model list': ({ j }) => expect(status.models.CheckpointLoaderSimple).toContain(j.settings.model),
  '07 graph types': () => {
    expect(() => readGraph('{"nodes":[]}')).toThrow('uiWorkflow')
    expect(() => readGraph('{"1":{"class_type":"Network","inputs":{}}}')).toThrow('untrusted')
  },
  '08 missing node': ({ j }) => expect(() => build(j, { ...status, nodes: [] })).toThrow('node'),
  '09 checkpoint': ({ j }) => expect(() => build(j, { ...status, models: {} })).toThrow('model'),
  '10 text workflow': ({ j }) => expect(build(j, status).graph.positive.inputs.text).toBe(j.prompt),
  '11 image input': () =>
    expect(build(sample('Variation').j, status, 'source.png').graph.source.inputs.image).toBe('source.png'),
  '12 denoise': () => expect(build(sample('Variation').j, status).graph.sample.inputs.denoise).toBe(0.62),
  '13 inpaint mask': () => {
    const j = sample('Inpaint').j
    expect(raster(j.mask!, j.settings).getContext('2d').getImageData(40, 40, 1, 1).data[3]).toBe(255)
  },
  '14 expand': ({ params }) =>
    expect(placement({ ...params, tool: 'Outpaint', width: 180 }, 128, 128).left).toBe(26),
  '15 scale model': () =>
    expect(build(sample('Upscale').j, status).graph.decoded.class_type).toBe('ImageUpscaleWithModel'),
  '16 reject unsupported dimensions': ({ j }) => {
    j.settings.width = 131
    expect(() => validate(j)).toThrow('resolution')
  },
  '17 aspect': ({ params }) => expect(placement(params, 640, 320)).toMatchObject({ w: 128, h: 64, top: 32 }),
  '18 invalid steps': ({ j }) => {
    j.settings.steps = 0
    expect(job.safeParse(j).success).toBe(false)
  },
  '19 family': ({ j }) => {
    j.settings.family = 'FLUX'
    expect(() => build(j, status)).toThrow('workflow')
  },
  '20 seed': ({ j }) => expect(job.parse(j).settings.seed).toBe(100),
  '21 parameters': ({ j }) => expect(build(j, status).graph.sample.inputs.steps).toBe(j.settings.steps),
  '22 actor': () => {
    const p = create('Character', ['A', '가'])
    expect(actor(p.id).id).toBe(p.id)
  },
  '23 reference': () => expect(sample('Variation').j.ref).toBe('input'),
  '24 profiles': () => expect(quality('SD', 1).cfg).not.toBe(quality('SDXL', 1).cfg),
  '25 png': async () => expect((await decode(png())).width).toBe(128),
  '26 different candidates': () => expect(sample().j.id).not.toBe(sample().j.id),
  '27 queue': ({ j }) => expect(upsert(empty(), j).jobs[0].phase).toBe('Queued'),
  '28 progress state': ({ j }) =>
    expect(upsert(upsert(empty(), j), { ...j, phase: 'Generating' }).jobs).toHaveLength(1),
  '29/34 websocket loss and recovery': async ({ j }) => {
    const m = await mock()
    try {
      const client = new Comfy(m.address),
        s = await client.inspect(signal())
      expect(s.nodes).toContain('KSampler')
      expect(s.version).toBe('fixture')
      const progress: string[] = []
      const raw = await client.generate(
        j,
        undefined,
        s,
        signal(),
        (v) => progress.push(v.phase),
        async (id) => {
          j.remote = id
        }
      )
      expect(progress).toContain('Downloading')
      const restored = await client.generate(
        j,
        undefined,
        s,
        signal(),
        () => {},
        async () => {
          throw Error('duplicate')
        }
      )
      expect(raw.equals(restored)).toBe(true)
      expect(m.posts).toEqual(['/prompt'])
    } finally {
      m.close()
    }
  },
  '30 cancellation': async ({ j }) => {
    const stop = new AbortController()
    stop.abort()
    await expect(new Comfy(j.settings.server).inspect(stop.signal)).rejects.toThrow('cancelled')
  },
  '31 pause retains waiting': ({ j }) => expect(recover(j).phase).toBe('Queued'),
  '32 failed remains explicit': ({ j }) => expect(recover({ ...j, phase: 'Failed' }).phase).toBe('Failed'),
  '33 crash': ({ j }) => expect(recover({ ...j, phase: 'Generating' }).phase).toBe('Unknown'),
  '35 memory profile': () => expect(quality('SD', 4).width).toBeLessThan(quality('SD', 1).width),
  '36 disk': async () => expect(space(await root(), Number.MAX_SAFE_INTEGER)).rejects.toThrow('disk'),
  '37 corrupt': () => expect(() => header(Buffer.alloc(0))).toThrow(),
  '38 atomic': async () => {
    const file = join(await root(), 'test.png')
    await writeUnique(file, png())
    expect((await readImage(file)).equals(png())).toBe(true)
  },
  '39 Korean': async () => {
    const f = join(await root(), '서재.png')
    await writeUnique(f, png())
    expect((await readFile(f)).length).toBeGreaterThan(32)
  },
  '40 collision': async () => {
    const f = join(await root(), 'x')
    await writeUnique(f, png())
    await expect(writeUnique(f, png(2))).rejects.toThrow()
    expect((await readFile(f)).equals(png())).toBe(true)
  },
  '41 no secret': ({ j }) => expect(job.safeParse({ ...j, key: 'private' }).success).toBe(false),
  '42 thumbnail': async ({ j }) => expect((await finish(png(), j)).thumbnail).toMatch(/^data:image\/png/),
  '44 black': async ({ params }) => {
    const canvas = createCanvas(128, 128)
    canvas.getContext('2d').fillRect(0, 0, 128, 128)
    expect((await analyze(canvas, params)).flags).toContain('black')
  },
  '45 compare hash': async ({ j }) =>
    expect((await finish(png(), j)).hash).not.toBe((await finish(png(99), j)).hash),
  '54 approval': ({ j }) => {
    j.settings.provider = 'OpenAI'
    j.settings.model = 'gpt-image-2.6-flare'
    expect(() => endpoint(j, settings.parse({}))).toThrow('privacy')
  },
  '55 IPC credential': ({ j }) =>
    expect(
      imageQuery.safeParse({ op: 'imageGen', value: { action: 'process', job: j, key: 'test', ticket: '' } })
        .success
    ).toBe(false),
  '56 budget per image': ({ j }) => {
    j.settings.unit = 0.07
    j.settings.budget = 1
    expect(amount([j]).amount).toBe(0.07)
  },
  '57 batch maximum': ({ j }) => {
    j.settings.unit = 0.3
    j.settings.budget = 0.4
    expect(() => amount([j, j])).toThrow('budget')
  },
  '58 local host': () => expect(server.safeParse({ host: 'example.org', port: 8188 }).success).toBe(false),
  '59 text transport': ({ j }) => {
    j.ref = 'sensitive-photo'
    expect(JSON.stringify(request(j))).not.toContain(j.ref)
    expect(() => response({ data: [{ url: 'http://localhost' }] })).toThrow()
  },
  '60 no installation': ({ p }) => expect(open(encode(p)).id).toBe(p.id),
  '63 prompts': ({ b, v }) =>
    expect(current(generate(b, start(b), draft(b, v.s.id, v.h.id), v))?.en.length).toBeGreaterThan(10),
  '64 storyboard': ({ b }) => expect(sources(b)[0].s.id).toBe(b.scenes[0].id),
  '67 failed vs complete': ({ j }) => expect(recover({ ...j, phase: 'Saving' }).phase).not.toBe('Review'),
  '68 conflict': ({ j, p }) => {
    expect(stale(p, j)).toBe(false)
    j.digest = 'old'
    expect(stale(p, j)).toBe(true)
  },
  '69 protect original': async () => {
    const raw = png(),
      j = sample('Inpaint').j,
      input = await prepare(raw, j)
    const output = await decode((await finish(png(12), j, input)).data)
    expect(output.getContext('2d').getImageData(1, 1, 2, 2).data).toEqual(
      input.original.getContext('2d').getImageData(1, 1, 2, 2).data
    )
    expect(raw.equals(png())).toBe(true)
  },
  '70 no global interrupt': async () => {
    const m = await mock()
    try {
      await new Comfy(m.address).cancel('ours')
      expect(m.posts).toHaveLength(0)
    } finally {
      m.close()
    }
  },
  'path escape': async () => expect(inside(await root(), ['..'])).rejects.toThrow('access'),
  'retains remote identity for network loss': ({ j }) => {
    const retry = retryJob({ ...j, phase: 'Unknown', remote: 'remote' })
    expect([retry.id, retry.remote, retry.attempt]).toEqual([j.id, 'remote', 0])
    expect(() => retryJob({ ...j, phase: 'Unknown' })).toThrow('unknown')
  },
  'terminal failures alone receive a new id': ({ j }) => {
    const failed = retryJob({ ...j, remote: 'old', phase: 'Failed', reason: 'oom' })
    expect(failed.id).not.toBe(j.id)
    expect(failed).toMatchObject({ remote: '', attempt: 1, retryOf: j.id, phase: 'Queued' })
    expect(() => retryJob({ ...j, phase: 'Review' })).toThrow('unknown')
  },
  'shot scope survives selector reconstruction': ({ b, v, p }) => {
    const book = start(b)
    const doc = generate(b, book, draft(b, v.s.id, v.h.id), v)
    p.ai!.visualPrompts = { ...book, docs: [doc] }
    expect(targets(p, 'Shot', v, []).map((x) => x.h.id)).toEqual([v.h.id])
    expect(targets(p, 'Selection', v, [])).toHaveLength(0)
  },
  'clip selection bounds': () => expect(() => blank(100, 100)).not.toThrow()
}
for (const [name, fn] of Object.entries(cases))
  test(name, async () => {
    await fn(sample())
  })
test('43,46–53 · media, shot approval, timeline motion and serialization', async () => {
  const { p, b, j } = sample(),
    dir = await root(),
    im = await finish(png(), j)
  const { file, card } = await store(dir, j, im, 30, 'fixture', null)
  const asset = await inspectMedia(file)
  asset.id = card.media
  asset.source.type = 'aiGenerated'
  asset.preview = 'supported'
  const out: Output = { asset, result: card }
  expect(duplicate(card, [card])).toBe('duplicate')
  const a = register(p, j, out)
  expect(register(a, j, out)).toBe(a)
  expect(a.mediaAssets).toHaveLength(1)
  expect(traceMedia(a, card.media).kind).toEqual('AI Generated Image')
  expect(traceMedia(a, card.media, [card.media]).kind).toEqual('Missing Asset')
  const ref = { ...asset, id: 'stock', source: { ...asset.source, type: 'stock' as const, url: 'source' } }
  const scaled = register(
    { ...p, mediaAssets: [ref] },
    { ...j, ref: ref.id, settings: { ...j.settings, provider: 'Resize', tool: 'Resize' } },
    out
  )
  expect(traceMedia(scaled, card.media).kind).toEqual('Stock Image')
  expect(scaled.mediaAssets[1].source.url).toBe('source')
  expect(approve(scaled, card.id, 'Static').ai!.storyboard!.scenes[0].shots[0].visual).toBe('Still Image')
  expect(a.ai!.storyboard!.scenes[0].shots[0].asset).toBe('')
  const linked = approve(a, card.id, 'Slow Zoom In', false, 'fit', [0.4, 0.3])
  expect(linked.ai?.images?.results[0].frame).toEqual('fit')
  expect(linked.ai?.storyboard?.scenes[0].shots[0].focus).toEqual([0.4, 0.3])
  expect(linked.ai?.images?.results[0].status).toBe('Approved')
  expect(linked.ai?.storyboard?.scenes[0].shots[0].asset).toBe(card.media)
  const placed = commit(
    linked,
    bridge(linked, linked.ai!.storyboard!, { mode: 'Add Selection', ids: [b.scenes[0].id] })
  )
  expect(active(placed).tracks.some((t) => t.clips.some((c) => c.type === 'image' && !!c.camera))).toBe(true)
  expect(active(linked).tracks.flatMap((t) => t.clips)).toHaveLength(0)
  expect(open(encode(placed)).ai?.images?.results[0].hash).toBe(card.hash)
  const journal = new Journal(dir, 'project', p.id)
  await journal.save(j, file, card)
  expect((await journal.read(j.id))?.card?.id).toBe(card.id)
  const shot = linked.ai!.storyboard!.scenes[0].shots[0]
  shot.asset = 'prior'
  expect(() => approve(linked, card.id, 'Static')).toThrow()
})
test('61/62 · fixture 150 queue, pause, 3 errors, resume, retry, 300 results', async () => {
  const { j } = sample(),
    raw = png(),
    dir = await root(),
    m = await mock(),
    start = Date.now()
  try {
    const client = new Comfy(m.address),
      s = await client.inspect(signal())
    const jobs: Job[] = Array.from({ length: 150 }, (_, i) => ({
      ...j,
      id: crypto.randomUUID(),
      scene: 'scene' + i,
      shot: 'shot' + i,
      sceneNo: i,
      prompt: j.prompt + i,
      profiles: ['character' + (i % 3), 'place' + (i % 10)],
      settings: { ...j.settings, seed: i }
    }))
    let lib = { ...empty(), jobs }
    const submit = async (job: Job) => {
      const buf = await client.generate(
        job,
        undefined,
        s,
        signal(),
        () => {},
        async (id) => {
          job.remote = id
        }
      )
      const im = await finish(buf, job),
        { card } = await store(dir, job, im, 0, 'fixture', null)
      lib.results.push(card)
      job.phase = 'Review'
    }
    for (const job of lib.jobs.slice(0, 37)) await submit(job)
    lib = library.parse(JSON.parse(JSON.stringify(lib)))
    expect(lib.results).toHaveLength(37)
    for (const job of lib.jobs.filter((x) => x.phase === 'Queued')) {
      if ([41, 99, 143].includes(job.sceneNo)) {
        job.phase = 'Failed'
        continue
      }
      await submit(job)
    }
    expect(lib.results).toHaveLength(147)
    for (const job of lib.jobs.filter((x) => x.phase === 'Failed')) {
      job.attempt++
      await submit(job)
    }
    expect(m.ids.size).toBe(150)
    expect(new Set(lib.results.map((r) => r.hash)).size).toBe(150)
    const copies = lib.jobs.map((x) => ({ ...x, id: crypto.randomUUID() }))
    const records = lib.results.map((x, i) => ({
      ...x,
      id: crypto.randomUUID(),
      job: copies[i].id,
      media: crypto.randomUUID()
    }))
    expect(
      library.parse({ ...lib, jobs: [...lib.jobs, ...copies], results: [...lib.results, ...records] }).results
    ).toHaveLength(300)
    expect(cost(lib.jobs, lib).estimated).toBe(0)
    console.log('150 fixture', Date.now() - start, raw.length)
  } finally {
    m.close()
  }
}, 180000)

test('registered adapters check the actual server, report limits, deliver pixels and stop', async () => {
  const { registry, provider } = await import('../../src/main/imageGen/providers')
  const { j } = sample()
  const m = await mock()
  j.settings.server = m.address
  const adapter = provider(j, {
    settings: () => settings.parse({}),
    api: {} as import('../../src/main/ai/cloud/provider').Cloud,
    ff: () => undefined
  })
  try {
    expect([...registry.keys()]).toEqual([...providers])
    expect(adapter.checkAvailability()).toBe(false)
    await adapter.initialize()
    await adapter.checkHealth()
    expect(adapter.checkAvailability()).toBe(true)
    expect(adapter.getProviderInfo()).toMatchObject({ provider: 'ComfyUI', version: 'fixture' })
    expect(adapter.getModelInfo(j.settings.model)).toContain('CheckpointLoaderSimple')
    expect(adapter.getCapabilities()).toMatchObject({
      seed: true,
      characterReference: false,
      maximumReferenceImages: 1
    })
    const delivery = {
      notify: () => {},
      track: async () => {},
      beforeCharge: async () => {
        throw Error('unexpected')
      }
    }
    expect((await adapter.generate(j, delivery)).length).toBeGreaterThan(50)
    expect(adapter.getProgress()?.phase).toBe('Downloading')
    adapter.cancel()
    await expect(adapter.generate(j, delivery)).rejects.toThrow()
    expect(m.posts).toHaveLength(1)
  } finally {
    adapter.dispose()
    m.close()
  }
})
