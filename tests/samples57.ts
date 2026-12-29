import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import { example57 } from './fixture57'
import { manifest, type V, node, camera, shot } from '../src/shared/scene3d/model'
import { digest } from '../src/main/exchange/safe'
export async function samples57(dir: string) {
  const base = example57()
  const basic = (sceneId: string, sceneName: string) =>
    manifest.parse({
      ...base,
      sceneId,
      sceneName,
      entities: [base.entities[0]],
      cameras: [],
      shots: [],
      animations: [],
      simulationCaches: [],
      annotations: [],
      endFrame: 240
    })
  const a = basic('A', 'Atrium')
  function add(
    s: typeof a,
    id: string,
    type: string,
    position: V,
    scale: V,
    color: string,
    extra: object = {}
  ) {
    s.entities.push(node.parse({ id, type, name: id, position, scale, color, ...extra }))
  }
  function view(s: typeof a, name: string, start: number, position: V, end: V, target: V) {
    s.cameras.push(
      camera.parse({
        id: name,
        name,
        keys: [
          { frame: start, position, target, fov: 52 },
          { frame: start + 119, position: end, target, fov: 48 }
        ]
      })
    )
    s.shots.push(
      shot.parse({ id: name, name, cameraId: name, start, subtitle: name, transition: start ? 8 : 0 })
    )
  }
  for (let i = -3; i <= 3; i += 2)
    for (const z of [-2, 2]) add(a, 'Column' + i + ' ' + z, 'box', [i, 1.5, z], [0.23, 3, 0.23], '#52aea1')
  add(a, 'Roof', 'box', [0, 3, 0], [7, 0.2, 5], '#f2d7b6')
  add(a, 'Rear', 'box', [0, 1.5, -2], [6, 3, 0.1], '#a58f73')
  a.annotations.push({ target: 'Roof', label: 'Roof / 지붕', from: 0, to: 120 })
  view(a, 'Exterior', 0, [8, 5, 6], [-6, 3, 7], [0, 1.5, 0])
  view(a, 'Interior', 120, [0, 1.5, 1.7], [-1, 1.7, 0], [2, 1.5, -2])
  const b = basic('B', 'Bounce')
  b.simulationCaches = base.simulationCaches
  b.entities.push(base.entities.find((e) => e.id === 'Ball')!)
  for (let i = 0; i < 4; i++) add(b, 'Pad' + i, 'box', [-3.77 + 1.1 * i, 0.3, 0.4], [1, 0.61, 1], '#357596')
  b.animations.push({ target: 'Ball', spin: [10, 40, 15], start: 0, loop: true })
  view(b, 'Gravity', 0, [-6, 2, 5], [-4, 3, 6], [-2.6, 1.5, 0.4])
  view(b, 'Impact', 120, [-2, 1, 4], [-4, 1, 5], [-3.77, 1, 0.4])
  const c = { ...base, sceneId: 'C', sceneName: 'Transmission' }
  const d = basic('D', 'Orbit')
  d.entities = []
  add(d, 'Sun', 'sphere', [10000, 0, 0], [2, 2, 2], '#ff9944', { emission: '#ff9944' })
  add(d, 'Orbit', 'group', [10000, 0, 0], [1, 1, 1], '#ffffff')
  add(d, 'Planet', 'sphere', [3, 0, 0], [1, 1, 1], '#0088cc', { parentId: 'Orbit' })
  add(d, 'Moon', 'sphere', [0.86, 0, 0], [0.35, 0.35, 0.35], '#bbbbbb', { parentId: 'Planet' })
  d.animations.push(
    { target: 'Orbit', spin: [0, 35, 0], loop: true, start: 0 },
    { target: 'Planet', spin: [0, 80, 0], loop: true, start: 0 }
  )
  d.annotations.push({ target: 'Planet', from: 0, to: 240, label: 'Planet / 행성' })
  d.lights.push({ position: [10000, 0, 0], type: 'point', intensity: 12, color: '#ffddaa' })
  view(d, 'Orbit illustration', 0, [10000, 5, 9], [9996, 3, 6], [10000, 0, 0])
  view(d, 'Approach', 120, [10006, 4, 6], [10002, 2, 4], [10000, 0, 0])
  const e = basic('E', '교육')
  e.entities = base.entities.filter((o) => o.type !== 'text' && !o.id.startsWith('Rule'))
  e.animations = base.animations
  add(e, 'Guard', 'box', [0, 2, 1.4], [8, 3.2, 0.1], '#3de8fa', { opacity: 0.26 })
  e.annotations.push({ target: 'Guard', label: '보호 덮개', from: 0, to: 120 })
  view(e, '1단계 · 보호 덮개 확인', 0, [6, 4, 8], [0, 2.5, 8], [0, 2, 0])
  view(e, '2단계 · 회전 방향 확인', 120, [-4, 4, 7], [2, 3, 6], [0, 2, 0.3])
  const f = basic('F', '10,000 instances')
  f.entities = []
  for (let i = 0; i < 2; i++) {
    const id = 'Tile' + i,
      path = id + '.png',
      cv = createCanvas(128, 128),
      ctx = cv.getContext('2d')
    ctx.fillStyle = i ? '#157c9d' : '#fab734'
    ctx.fillRect(0, 0, 128, 128)
    ctx.fillStyle = '#eeeeee'
    ctx.fillRect(0, 0, 10, 128)
    const png = cv.toBuffer('image/png')
    await writeFile(join(dir, path), png)
    f.textures[id] = path
    f.checksums[path] = digest(png)
    add(f, id, 'box', [0, 0, 0], [1, 1, 1], '#ffffff', {
      texture: id,
      instances: Array.from({ length: 5000 }, (_, j) => [
        1.3 * ((j % 100) - 50),
        Math.sin(j * 0.1),
        1.3 * (Math.floor(j / 100) * 2 + i - 50)
      ])
    })
    f.animations.push({ target: id, spin: [0, 6, 0], loop: true, start: 0 })
  }
  view(f, 'Grid', 0, [65, 48, 76], [0, 25, 50], [0, 0, 0])
  view(f, 'Detail', 120, [-4, 4, 6], [5, 3, 6], [0, 0, 0])
  return [a, b, c, d, e, f]
}
