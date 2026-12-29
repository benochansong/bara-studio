import { test, expect, vi } from 'vitest'
import { resolve, join } from 'node:path'
import { existsSync } from 'node:fs'
import { mkdtemp, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { z } from 'zod'
import { createCanvas } from '@napi-rs/canvas'
import { Vector3 } from 'three'
import { manifest, edit, ref, mapFrame, sceneLink } from '../../src/shared/scene3d/model'
import {
  presets,
  pathCamera,
  switchAt,
  simulated,
  stateTime,
  pose,
  basis
} from '../../src/shared/scene3d/motion'
import { mergeRevision, compatible } from '../../src/shared/scene3d/revision'
import { place } from '../../src/shared/scene3d/timeline'
import { active, newProject, mediaSchema } from '../../src/shared/project'
import { job, request } from '../../src/shared/scene3d/ipc'
import { Renders } from '../../src/main/scene3d/renders'
import { ingest, validate } from '../../src/main/scene3d/read'
import { world, dispose } from '../../src/renderer/src/scene3d/world'
import { lens, move } from '../../src/renderer/src/scene3d/state'
import { passes } from '../../src/renderer/src/scene3d/graphics'
import { encode, decode } from '../../src/main/services/files'
import { diff, replay } from '../../src/shared/recovery/delta'
import { example57 } from '../fixture57'
import { samples57 } from '../samples57'
const scene = example57()
const settings = edit.parse({
  cameras: scene.cameras,
  shots: scene.shots,
  overrides: {},
  explode: 0,
  background: '#022333',
  transparent: false,
  speed: 1,
  animation: -1,
  loop: true,
  brightness: 1
})
const temp = () => mkdtemp(join(tmpdir(), 'Studio57-'))
test('v1 canonical kinetic example and schema', async () => {
  expect(validate(scene)).toBe(scene)
  const schema = z.toJSONSchema(manifest, { io: 'input' })
  const root = resolve('docs/examples/BaraScene')
  if (process.env.BARA57_SCHEMA) {
    await writeFile(join(root, 'manifest.json'), JSON.stringify(scene))
    await writeFile(join(root, 'schema.json'), JSON.stringify(schema, null, 2))
  }
  expect(JSON.parse(await readFile(join(root, 'schema.json'), 'utf8'))).toEqual(schema)
  expect((await ingest(join(root, 'manifest.json'))).bundle.scene).toEqual(scene)
})
test.each([
  '..',
  'C:/file',
  'https://x',
  '../assets/a.glb',
  'CON:.',
  'a/../../',
  '//host',
  'a\\b',
  '%2e%2e',
  'a./x.png'
])('adapter rejects untrusted path %s', (p) => expect(ref.safeParse(p).success).toBe(false))
test('adapter IPC rejects commands, unsupported passes and out-of-range values', () => {
  expect(request.safeParse({ op: 'app', action: 'launch', args: ['x'] }).success).toBe(false)
  expect(manifest.safeParse({ ...scene, renderPasses: [{ kind: 'depth', file: 'depth.png' }] }).success).toBe(
    false
  )
  expect(manifest.safeParse({ ...scene, unitScale: 0 }).success).toBe(false)
  expect(manifest.safeParse({ ...scene, schemaVersion: 2 }).success).toBe(false)
})
test('invalid tree, camera, simulation ownership and corrupt samples', () => {
  expect(() => validate({ ...scene, cameras: [] })).toThrow()
  expect(() => validate({ ...scene, entities: scene.entities.filter((o) => o.id !== 'Ball') })).toThrow()
  const o = structuredClone(scene)
  o.entities[0].parentId = o.entities[0].id
  expect(() => validate(o)).toThrow()
  expect(() => validate({ ...scene, sourceRevision: '3' })).toThrow('integrity')
  const x = structuredClone(scene)
  x.simulationCaches[0].samples[1].position[0]++
  expect(() => validate(x)).toThrow('integrity')
})
test('missing texture, malformed binary, unsafe shaders and truncated file fail closed', async () => {
  const dir = await temp(),
    path = join(dir, 'bad.glb')
  for (const raw of ['glTF', JSON.stringify({ asset: { version: '2.0' }, shaders: [{}] }), ' ']) {
    await writeFile(path, raw)
    await expect(ingest(path)).rejects.toThrow()
  }
  const file = join(dir, 'scene.json')
  await writeFile(file, JSON.stringify({ ...scene, textures: { x: 'missing.png' } }))
  await expect(ingest(file)).rejects.toThrow()
  await expect(ingest(join(dir, 'unmounted.json'))).rejects.toThrow()
})
test.each(presets.map((_, i) => i))('camera path %s is seekable', (i) => {
  const c = pathCamera(i, [1, 2, 3], 3, 0, 300, 'camera')
  expect(pose(c, 0).position.toArray()).toEqual(c.keys[0].position)
  expect(pose(c, 148).position.toArray().every(Number.isFinite)).toBe(true)
  expect(pose(c, 299).position.distanceTo(new Vector3(...c.keys.at(-1)!.position))).toBeLessThan(1e-6)
})
test('cut, dissolve, rational rates, freeze, slow and reverse', () => {
  expect(switchAt(settings.shots, 149).current.id).toBe('s0')
  expect(switchAt(settings.shots, 156).mix).toBe(0.5)
  expect(mapFrame(30000, { num: 30000, den: 1001 }, { num: 30, den: 1 })).toBe(30030)
  expect(stateTime(scene, { ...settings, frozen: 62 }, 655)).toBe(62)
  expect(stateTime(scene, { ...settings, speed: 0.25 }, 120)).toBe(30)
  expect(stateTime(scene, { ...settings, speed: -1 }, 0)).toBe(1799)
  const c = scene.simulationCaches[0]
  expect(simulated(scene, c, 15).position.toArray()).toEqual(c.samples[30].position)
})
test('ENGINE installation sample project and GLB when present', async ({ skip }) => {
  const root = resolve('../Bara Engine'),
    p = join(root, 'docs/movie-source.bara-project.json')
  if (!existsSync(p)) return skip()
  const r = await ingest(p)
  expect(r.bundle.scene.cameras.length).toBeGreaterThan(0)
  expect((await ingest(join(root, 'examples/Rock.glb'))).bundle.models.model.length).toBeGreaterThan(100)
})

test('Z-up centimeters and camera projection share a basis', async () => {
  const s = (await samples57(await temp()))[0]
  s.upAxis = 'Z'
  s.unitScale = 0.01
  const origin = new Vector3(0, 0, 100).applyMatrix4(basis(s))
  expect(origin.y).toBeCloseTo(1)
  const w = await world({ scene: s, models: {}, textures: {}, warnings: [], bytes: 1 })
  const cam = lens(w, s.cameras[0], 0, 16 / 9)
  const p = new Vector3(...s.cameras[0].keys[0].target!).applyMatrix4(basis(s)).project(cam)
  expect(p.x).toBeCloseTo(0)
  expect(p.y).toBeCloseTo(0)
  const geom = vi.fn()
  w.root.traverse((o) => {
    if ('geometry' in o)
      (o.geometry as { addEventListener: (name: string, f: () => void) => void }).addEventListener(
        'dispose',
        geom
      )
  })
  dispose(w.root)
  expect(geom).toHaveBeenCalled()
})
test('animation replay and overlay alpha multiply real pixels', async () => {
  const s = (await samples57(await temp()))[1]
  const w = await world({ scene: s, models: {}, textures: {}, warnings: [], bytes: 1 })
  const read = () => w.map.get('Ball')!.matrixWorld.toArray()
  move(w, s, settings, 16)
  const start = read()
  move(w, s, settings, 65)
  expect(read()).not.toEqual(start)
  move(w, s, settings, 16)
  expect(read()).toEqual(start)
  const surface = createCanvas(32, 32),
    ctx = surface.getContext('2d')
  ctx.fillStyle = '#eeeeee'
  ctx.fillRect(0, 0, 32, 32)
  const mask = createCanvas(32, 32)
  mask.getContext('2d').fillRect(0, 0, 16, 16)
  w.maps.set('pass:m.png', { image: mask } as never)
  passes(
    ctx as unknown as CanvasRenderingContext2D,
    w,
    { ...s, renderPasses: [{ kind: 'alpha', file: 'm.png' }] },
    { ...settings, passes: [1] }
  )
  expect(ctx.getImageData(20, 20, 1, 1).data[3]).toBe(0)
  expect(ctx.getImageData(5, 5, 1, 1).data[3]).toBe(255)
  dispose(w.root)
})
test('user shots, removed annotations and overrides survive revision conflicts', () => {
  const a = structuredClone(scene),
    b = structuredClone(scene)
  b.cameras[0].name = 'updated'
  expect(compatible(a, b)).toBe(true)
  b.entities.splice(0, 1)
  expect(compatible(a, b)).toBe(false)
  const mine = structuredClone(settings)
  mine.overrides.Foundation = { label: 'Keep' }
  mine.shots[0].subtitle = 'edited'
  const merged = mergeRevision(a, b, mine, { ...settings, cameras: b.cameras })
  expect(merged.overrides.Foundation.label).toBe('Keep')
  expect(merged.cameras[0].name).toBe('updated')
  expect(merged.shots[0].subtitle).toBe('edited')
})
test('scene clip placement, serialized project and recovery delta', () => {
  const p = newProject('Kinetic'),
    id = crypto.randomUUID(),
    asset = mediaSchema.parse({
      id,
      type: 'image',
      name: 'Still',
      bytes: 40,
      folderId: null,
      originalName: 'Still.png',
      absolutePath: join(tmpdir(), 'Still.png'),
      relativePath: '',
      modifiedAt: scene.modifiedAt,
      metadata: { width: 1920, height: 1080 }
    })
  const current = {
    name: 'Scene',
    sceneId: 'A',
    digest: '2'.repeat(64),
    handle: null,
    stamp: scene.modifiedAt,
    revision: '1',
    edit: settings
  }
  const l = sceneLink.parse({ id: crypto.randomUUID(), mode: 'ask', current, versions: [], takes: [] })
  const updated = place({ ...p, sceneLibrary: [l] }, [asset], 40, 30, { num: 30, den: 1 }, l)
  expect(active(updated).tracks[0].clips[0].startFrame).toBe(40)
  expect(decode(encode(updated)).sceneLibrary).toEqual([l])
  expect(replay(structuredClone(p), diff(p, updated)!)).toEqual(updated)
})
test('render recovery validates exact job, generation and frame marker', async () => {
  const media = { generation: 1 },
    dir = await temp()
  const r = new Renders(
    media as never,
    async () => ({}),
    () => join(dir, 'frame.barastudio')
  )
  const j = job.parse({
    digest: '1'.repeat(64),
    edit: settings,
    from: 0,
    to: 4,
    width: 32,
    height: 32,
    rate: { num: 30, den: 1 },
    backend: 'test',
    version: 1,
    mode: 'movie'
  })
  const { handle, signature } = await r.start(j)
  const canvas = createCanvas(32, 32)
  await r.frame(handle, 0, canvas.toBuffer('image/png'))
  await expect(r.finish(handle)).rejects.toThrow('integrity')
  r.cancel()
  expect((await r.start({ ...j, backend: 'different' })).done).toEqual([])
  const resumed = await r.start(j)
  expect(resumed.done).toEqual([0])
  media.generation++
  await expect(r.finish(resumed.handle)).rejects.toThrow('stale')
  canvas.getContext('2d').fillRect(0, 0, 2, 2)
  await writeFile(join(dir, 'Media', 'SceneFrames', signature, '000000.png'), canvas.toBuffer('image/png'))
  await expect(r.start(j)).rejects.toThrow('corrupt')
})
