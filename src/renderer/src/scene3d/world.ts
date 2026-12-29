import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { Bundle, Scene, V } from '../../../shared/scene3d/model'
import { basis } from '../../../shared/scene3d/motion'
export function geometry(kind: string, name: string) {
  switch (kind) {
    case 'text': {
      const c = document.createElement('canvas')
      c.height = 80
      c.width = 2048
      const g = c.getContext('2d')!
      g.font = '900 68px "Segoe UI","Malgun Gothic"'
      g.fillText(name, 0, 63, 2048)
      const w = Math.min(2048, Math.ceil(g.measureText(name).width)),
        a = g.getImageData(0, 0, w, c.height).data
      const shapes: T.Shape[] = []
      for (let y = 0; y < 80; y++)
        for (let x = 0; x < w;) {
          const start = x++
          if (a[4 * (start + y * w) + 3] < 128) continue
          while (x < w && a[4 * (x + y * w) + 3] >= 128) x++
          const sh = new T.Shape()
          sh.moveTo(start, -y)
          sh.lineTo(x, -y)
          sh.lineTo(x, -y - 1.01)
          sh.lineTo(start, -y - 1.01)
          sh.closePath()
          shapes.push(sh)
        }
      return new T.ExtrudeGeometry(shapes, { depth: 8, bevelEnabled: false })
        .scale(0.016, 0.016, 0.016)
        .center()
    }
    case 'sphere':
      return new T.SphereGeometry(0.5, 48, 32)
    case 'torus':
      return new T.TorusGeometry(0.45, 0.05, 14, 64)
    case 'cylinder':
      return new T.CylinderGeometry(0.5, 0.5, 1, 56)
    case 'gear': {
      const shape = new T.Shape()
      for (let i = 0; i < 120; i++) {
        const a = (i * Math.PI) / 60,
          r = i % 5 < 2 ? 0.5 : 0.437
        shape[i ? 'lineTo' : 'moveTo'](r * Math.cos(a), r * Math.sin(a))
      }
      const hole = new T.Path()
      hole.absarc(0, 0, 0.14, 0, Math.PI * 2, true)
      shape.holes.push(hole)
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3,
          h = new T.Path()
        h.absarc(Math.sin(a) * 0.295, Math.cos(a) * 0.295, 0.084, 0, 2 * Math.PI, true)
        shape.holes.push(h)
      }
      return new T.ExtrudeGeometry(shape, {
        depth: 0.96,
        bevelSize: 0.006,
        bevelThickness: 0.02,
        bevelSegments: 2,
        curveSegments: 8
      }).center()
    }
    default:
      return new T.BoxGeometry()
  }
}
export const rad = (v: V) => v.map(T.MathUtils.degToRad) as V
export function dispose(o: T.Object3D) {
  const used = new Set<T.Texture>()
  o.traverse((m) => {
    if (m instanceof T.Mesh || m instanceof T.Line || m instanceof T.Points) {
      m.geometry.dispose()
      if (m instanceof T.InstancedMesh) m.dispose()
      if (m instanceof T.SkinnedMesh) m.skeleton.dispose()
      for (const mat of [m.material].flat()) {
        for (const v of Object.values(mat)) if (v instanceof T.Texture) used.add(v)
        mat.dispose()
      }
    }
  })
  for (const t of used) {
    t.dispose()
    if (t.image instanceof ImageBitmap) t.image.close()
  }
}
export async function world(b: Bundle) {
  const s = b.scene,
    root = new T.Group()
  root.matrixAutoUpdate = false
  root.matrix.copy(basis(s))
  const loader = new GLTFLoader(
    new T.LoadingManager().setURLModifier((u) => {
      if (!u.startsWith('data:')) throw Error('unsafe')
      return u
    })
  )
  const loaded = new Map<string, Awaited<ReturnType<typeof loader.parseAsync>>>()
  const map = new Map<string, T.Object3D>(),
    maps = new Map<string, T.Texture>()
  const motions: { mixer: T.AnimationMixer; actions: T.AnimationAction[]; id: string }[] = []
  const embedded = new Map<string, T.Camera>()
  let meshes = 0,
    polygons = 0
  const materials = new Set<T.Material>(),
    textures = new Set<T.Texture>()
  try {
    for (const [k, v] of Object.entries(b.textures)) {
      const t = await new T.TextureLoader().loadAsync(v)
      t.colorSpace = T.SRGBColorSpace
      maps.set(k, t)
    }
    for (const o of s.entities) {
      const g = new T.Group()
      g.name = o.name
      map.set(o.id, g)
      if (o.model) {
        let data = loaded.get(o.model)
        if (!data) {
          data = await loader.parseAsync(b.models[o.model], '')
          loaded.set(o.model, data)
        }
        const obj = clone(data.scene)
        if (o.placement) {
          obj.scale.setScalar(o.placement.factor)
          obj.position.fromArray(o.placement.offset)
        }
        obj.traverse((m) => {
          if (m instanceof T.Camera) embedded.set(o.id + ' / ' + embedded.size, m)
          if (m instanceof T.Mesh)
            m.material = Array.isArray(m.material) ? m.material.map((v) => v.clone()) : m.material.clone()
        })
        g.add(obj)
        if (data.animations.length) {
          const mixer = new T.AnimationMixer(obj)
          motions.push({ mixer, id: o.id, actions: data.animations.map((c) => mixer.clipAction(c)) })
        }
      } else if (o.type !== 'group') {
        const mat = new T.MeshStandardMaterial({
          color: o.color,
          metalness: o.metal,
          roughness: o.rough,
          emissive: o.emission ?? '#000000',
          map: maps.get(o.texture ?? '') ?? null,
          opacity: o.opacity,
          transparent: o.opacity < 1 || !!o.texture
        })
        const geo = geometry(o.type, o.name)
        if (o.instances) {
          const mesh = new T.InstancedMesh(geo, mat, o.instances.length)
          o.instances.forEach((v, i) => mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(...v)))
          g.add(mesh)
        } else g.add(new T.Mesh(geo, mat))
      }
      g.position.fromArray(o.position)
      g.rotation.set(...rad(o.rotationDeg))
      g.scale.fromArray(o.scale)
      g.visible = o.visible
    }
    for (const o of s.entities) (o.parentId ? map.get(o.parentId)! : root).add(map.get(o.id)!)
    root.traverse((m) => {
      if (m instanceof T.Mesh) {
        meshes++
        polygons +=
          Math.floor((m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3) *
          (m instanceof T.InstancedMesh ? m.count : 1)
        for (const mat of [m.material].flat()) {
          materials.add(mat)
          for (const v of Object.values(mat)) if (v instanceof T.Texture) textures.add(v)
        }
      }
    })
    const bounds = new T.Box3().setFromObject(root)
    const size = bounds.getSize(new T.Vector3()),
      center = bounds.getCenter(new T.Vector3())
    if (!Number.isFinite(size.length()) || bounds.isEmpty()) throw Error('badSource')
    return {
      map,
      root,
      maps,
      motions,
      embedded,
      center,
      radius: Math.max(0.001, size.length() / 2),
      meshes,
      polygons,
      materials: materials.size,
      textures: textures.size
    }
  } catch (e) {
    dispose(root)
    maps.forEach((v) => v.dispose())
    throw e
  }
}
export function illumination(s: Scene, root: T.Group, stage: T.Scene) {
  if (!s.lights.length) {
    stage.add(new T.HemisphereLight(0xffffff, 0x8195bc, 1.8))
    const sun = new T.DirectionalLight(0xfff4e5, 2.2)
    sun.position.set(5, 9, 4)
    stage.add(sun)
  }
  for (const l of s.lights) {
    const C =
      l.type === 'directional' ? T.DirectionalLight : l.type === 'ambient' ? T.AmbientLight : T.PointLight
    const light = new C(l.color, l.intensity)
    light.position.fromArray(l.position)
    root.add(light)
  }
}
export type World = Awaited<ReturnType<typeof world>>
