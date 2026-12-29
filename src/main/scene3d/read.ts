import { join, dirname, basename, extname } from 'node:path'
import { z } from 'zod'
import {
  rate,
  ref,
  id,
  manifest,
  camera,
  shot,
  xyz,
  node,
  fps,
  type Scene,
  type Bundle
} from '../../shared/scene3d/model'
import { stable, digest, invalid, picture } from '../exchange/safe'
import { gltf } from './gltf'
const obj = z.object({
  id,
  name: id,
  type: z.enum(['empty', 'box', 'model']),
  parentId: id.nullable().optional(),
  position: xyz,
  rotationDeg: xyz,
  scale: xyz,
  visible: z.boolean().optional(),
  locked: z.boolean().optional(),
  assetId: id.optional(),
  placement: node.shape.placement,
  materialOverrides: z
    .object({ box: z.object({ color: z.string().optional(), emissive: z.string().optional() }).optional() })
    .optional()
})
const file = z.object({
  assetId: id,
  rootPath: ref,
  files: z.array(z.object({ path: ref, data: z.string(), encoding: z.literal('base64') }))
})
export function validate(s: Scene) {
  rate.parse(fps(s))
  const tree = new Map(s.entities.map((o) => [o.id, o]))
  const unique = (rows: { id: string }[]) => new Set(rows.map((v) => v.id)).size === rows.length
  if (!unique(s.entities) || !unique(s.cameras) || !unique(s.shots) || !unique(s.simulationCaches)) invalid()
  let instances = 0
  for (const o of s.entities) {
    if ((o.type === 'model' && (!o.model || !s.models[o.model])) || (o.texture && !s.textures[o.texture]))
      invalid()
    if ((instances += o.instances?.length ?? 1) > 50000) invalid('budget')
    let p = o.parentId
    for (let i = 0; p; i++) {
      if (i > 64 || !tree.has(p)) invalid()
      p = tree.get(p)!.parentId
    }
  }
  const ordered = (a: { frame: number }[]) => a.every((v, i) => !i || v.frame > a[i - 1].frame)
  for (const o of s.annotations) if (!tree.has(o.target) || o.from >= o.to) invalid()
  for (const c of s.cameras)
    if ((c.near && c.far && c.near >= c.far) || !ordered(c.keys) || (c.target && !tree.has(c.target)))
      invalid()
  for (const cut of s.shots)
    if (cut.start >= s.endFrame || !s.cameras.some((c) => c.id === cut.cameraId)) invalid()
  for (const a of s.animations) if (!tree.has(a.target) || (a.samples && !ordered(a.samples))) invalid()
  for (const a of s.simulationCaches)
    if (
      !tree.has(a.target) ||
      a.sourceRevision !== s.sourceRevision ||
      !ordered(a.samples) ||
      a.samples[0].frame !== 0 ||
      digest(JSON.stringify(a.samples)) !== a.checksum
    )
      invalid('integrity')
  return s
}
export function pngURI(b: Buffer) {
  const p = picture(b)
  if (p.type !== 'png') invalid('unsupported')
  return 'data:image/png;base64,' + b.toString('base64')
}
export async function ingest(path: string) {
  const { data, modified } = await stable(path)
  const ext = extname(path).toLowerCase(),
    name = basename(path)
  const hash = digest(data)
  let bytes = data.length
  const read = async (p: string) => {
    const b = (await stable(join(dirname(path), ref.parse(p)))).data
    if ((bytes += b.length) > 128 * 1024 * 1024) invalid('budget')
    return b
  }
  const models: Bundle['models'] = Object.create(null),
    textures: Bundle['textures'] = Object.create(null),
    warnings: string[] = []
  const raw = ext === '.json' ? JSON.parse(data.toString()) : null
  let scene: Scene
  if (raw?.schemaVersion === 1) {
    scene = validate(manifest.parse(raw))
    const checked = new Map<string, Buffer>()
    const load = async (p: string) => {
      if (checked.has(p)) return checked.get(p)!
      const b = await read(p)
      if (digest(b) !== scene.checksums[p]) invalid('integrity')
      checked.set(p, b)
      return b
    }
    for (const p of scene.dependencies) await load(p)
    for (const [id, path] of Object.entries(scene.models))
      models[id] = await gltf(await load(path), (p) => load(join(dirname(path), p).replaceAll('\\', '/')))
    for (const [id, path] of Object.entries(scene.textures)) textures[id] = pngURI(await load(path))
    for (const pass of scene.renderPasses) textures['pass:' + pass.file] = pngURI(await load(pass.file))
  } else {
    const base = {
      schemaVersion: 1,
      sceneId: name,
      sceneName: name,
      sourceApplication: 'glTF',
      sourceApplicationVersion: '2.0',
      sourceProjectId: name,
      sourceRevision: hash.slice(0, 12),
      createdAt: modified,
      modifiedAt: modified,
      coordinateSystem: 'local',
      handedness: 'right',
      upAxis: 'Y',
      unitScale: 1,
      frameRateNumerator: 30,
      frameRateDenominator: 1,
      startFrame: 0,
      endFrame: 150,
      resolution: { width: 1920, height: 1080 },
      colorSpace: 'sRGB',
      cameras: [],
      lights: [],
      materials: [],
      textures: {},
      models: {},
      animations: [],
      simulationCaches: [],
      renderPasses: [],
      environment: { background: '#192433' },
      dependencies: [],
      checksums: {}
    }
    if (!raw) {
      models.model = await gltf(data, read)
      scene = manifest.parse({
        ...base,
        entities: [{ id: 'model', type: 'model', name, model: 'model', position: [0, 0, 0] }],
        models: { model: 'asset.glb' }
      })
    } else {
      const project = raw.format === 'bara-project'
      if (project && raw.version !== 2) invalid('version')
      const active = project ? raw.scenes.find((s: { id: string }) => s.id === raw.activeSceneId) : null
      const src = project ? active.scene : raw
      if (src.format !== 'bara-scene' || ![1, 2, 3].includes(src.version)) invalid('version')
      const entities = z
        .array(obj)
        .max(12000)
        .parse(src.objects)
        .map((o) =>
          node.parse({
            id: o.id,
            name: o.name,
            parentId: o.parentId,
            type: o.type === 'empty' ? 'group' : o.type,
            position: o.position,
            rotationDeg: o.rotationDeg,
            scale: o.scale,
            visible: o.visible,
            locked: o.locked,
            model: o.assetId,
            placement: o.placement,
            color: o.materialOverrides?.box?.color,
            emission: o.materialOverrides?.box?.emissive
          })
        )
      for (const o of entities)
        if (o.model && !models[o.model]) {
          const a = file.parse((raw.assets ?? []).find((v: { assetId: string }) => v.assetId === o.model))
          const get = async (p: string) =>
            Buffer.from(a.files.find((v) => v.path === p)?.data ?? invalid(), 'base64')
          models[o.model] = await gltf(await get(a.rootPath), (p) =>
            get(join(dirname(a.rootPath), p).replaceAll('\\', '/'))
          )
        }
      scene = fromEngine(base, src, entities, active?.name ?? name, active?.id ?? name, Object.keys(models))
      warnings.push('native')
      if (src.objects.some((o: Record<string, unknown>) => o.rigidBody)) warnings.push('initial')
    }
  }
  const bundle: Bundle = { scene: validate(scene), models, textures, warnings, bytes }
  return { bundle, stamp: modified, digest: digest(JSON.stringify(bundle)) }
}

function fromEngine(
  base: object,
  src: unknown,
  entities: Scene['entities'],
  sceneName: string,
  sceneId: string,
  assets: string[]
) {
  const seq = z
    .object({
      cinematicSequences: z
        .object({
          sequences: z.array(
            z.object({
              fps: z.int(),
              length: z.int(),
              cameras: z
                .array(
                  z.object({
                    name: id,
                    id,
                    keys: z.array(
                      z.object({
                        frame: z.int(),
                        position: xyz,
                        rotation: z.array(z.number()),
                        fov: z.number(),
                        interpolation: z.string()
                      })
                    )
                  })
                )
                .default([]),
              cuts: z
                .array(
                  z.object({
                    id,
                    start: z.int(),
                    cameraId: id,
                    transition: z.object({ length: z.int().optional() })
                  })
                )
                .default([]),
              tracks: z
                .array(
                  z.object({
                    targetId: id,
                    enabled: z.boolean(),
                    kind: z.string(),
                    clips: z.array(z.object({ start: z.int(), length: z.int(), source: z.unknown() }))
                  })
                )
                .default([])
            })
          )
        })
        .optional()
    })
    .parse(src).cinematicSequences?.sequences[0]
  const cameras = seq?.cameras.filter((c) => c.keys.length).map((c) => camera.parse(c)) ?? []
  const shots =
    seq?.cuts.map((c) =>
      shot.parse({
        id: c.id,
        name: cameras.find((v) => v.id === c.cameraId)?.name,
        start: c.start,
        cameraId: c.cameraId,
        transition: c.transition.length
      })
    ) ?? []
  const animations =
    seq?.tracks
      .filter((t) => t.enabled && t.kind === 'motion')
      .flatMap((t) =>
        t.clips.map((c) => {
          const motion = z.object({ action: z.object({ index: z.int() }), loop: z.boolean() }).parse(c.source)
          return {
            target: t.targetId,
            index: motion.action.index,
            loop: motion.loop,
            start: c.start,
            end: c.start + c.length
          }
        })
      ) ?? []
  return manifest.parse({
    ...base,
    sceneName,
    sceneId,
    sourceApplication: 'BARA ENGINE',
    sourceApplicationVersion: 'scene ' + (src as { version: number }).version,
    entities,
    cameras,
    shots,
    animations,
    frameRateNumerator: seq?.fps ?? 30,
    endFrame: seq?.length ?? 150,
    models: Object.fromEntries(assets.map((id, i) => [id, 'embedded-' + i + '.glb']))
  })
}
