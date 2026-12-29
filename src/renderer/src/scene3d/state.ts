import * as T from 'three'
import { pose, simulated, stateTime, sample } from '../../../shared/scene3d/motion'
import type { World } from './world'
import { rad } from './world'
import type { Scene, Edit, Camera } from '../../../shared/scene3d/model'
export function move(w: World, s: Scene, e: Edit, frame: number) {
  const time = stateTime(s, e, frame),
    seconds = s.frameRateDenominator / s.frameRateNumerator
  const { root, map } = w
  for (const o of s.entities) {
    const g = map.get(o.id)!,
      v = e.overrides[o.id]
    g.visible = !(v?.hidden ?? !o.visible)
    g.position.fromArray(o.position)
    g.rotation.set(...rad(o.rotationDeg))
    g.scale.fromArray(o.scale)
  }
  for (const a of s.animations) {
    const g = map.get(a.target)!
    const t = Math.min(time, a.end ?? s.endFrame, e.motionEnd ?? s.endFrame) - (e.motionStart ?? a.start)
    if (t < 0) continue
    if (a.spin)
      g.rotation.set(
        ...rad(
          a.spin.map(
            (v, i) => s.entities.find((o) => o.id === a.target)!.rotationDeg[i] + v * t * seconds
          ) as [number, number, number]
        )
      )
    if (a.samples?.length) {
      const p = sample(a.samples, t)
      g.position.copy(p.position)
      if (p.rotation) g.quaternion.copy(p.rotation)
      if (p.scale) g.scale.copy(p.scale)
    }
  }
  for (const { mixer, actions, id } of w.motions) {
    const tracks = s.animations.filter((a) => a.index !== undefined && a.target === id)
    const active = tracks.find((v) => time >= v.start && time < (v.end ?? s.endFrame))
    mixer.stopAllAction()
    const index = e.animation >= 0 ? e.animation : (active?.index ?? (tracks.length ? -1 : 0)),
      act = actions[index]
    if (!act) continue
    act.reset().setLoop((active?.loop ?? e.loop) ? T.LoopRepeat : T.LoopOnce, Infinity)
    act.clampWhenFinished = true
    act.play()
    const start = e.motionStart ?? active?.start ?? 0
    mixer.setTime(
      (Math.max(0, Math.min(time, e.motionEnd ?? s.endFrame) - start) * s.frameRateDenominator) /
        s.frameRateNumerator
    )
  }
  for (const c of s.simulationCaches) {
    const p = simulated(s, c, time),
      g = map.get(c.target)!
    g.position.copy(p.position)
    if (p.rotation) g.quaternion.copy(p.rotation)
    if (p.scale) g.scale.copy(p.scale)
  }
  for (const o of s.entities) {
    const g = map.get(o.id)!,
      v = e.overrides[o.id]
    if (v?.position) g.position.fromArray(v.position)
    if (v?.scale) g.scale.fromArray(v.scale)
    if (v?.rotationDeg) g.rotation.set(...rad(v.rotationDeg))
    if (e.explode && g.children.length) g.position.multiplyScalar(1 + e.explode)
  }
  if (e.isolate) {
    const chosen = map.get(e.isolate)
    if (chosen) {
      const keep = new Set<T.Object3D>()
      chosen.traverse((o) => keep.add(o))
      chosen.traverseAncestors((o) => keep.add(o))
      map.forEach((o) => {
        if (!keep.has(o)) o.visible = false
      })
    }
  }
  root.updateMatrixWorld(true)
}
export function material(w: World, s: Scene, e: Edit, mode: string) {
  for (const g of w.map.values()) g.userData.studioRoot = true
  for (const o of s.entities) {
    const g = w.map.get(o.id)!,
      v = e.overrides[o.id]
    const walk = (m: T.Object3D) => {
      if (m instanceof T.Mesh) {
        for (const mat of [m.material as T.MeshStandardMaterial | T.MeshStandardMaterial[]].flat()) {
          const orig = (mat.userData.base ??= {
            color: mat.color.clone(),
            opacity: mat.opacity,
            map: mat.map,
            transparent: mat.transparent
          })
          mat.color.copy(orig.color)
          if (v?.color) mat.color.set(v.color)
          const map = v?.texture ? w.maps.get('canvas:' + v.texture) : orig.map
          mat.map = mode === 'solid' || mode === 'wire' ? null : (map ?? null)
          mat.wireframe = mode === 'wire'
          mat.opacity = v?.opacity ?? orig.opacity
          mat.transparent = orig.transparent || mat.opacity < 1 || !!v?.texture
          mat.needsUpdate = true
        }
      }
      for (const c of m.children) if (!c.userData.studioRoot) walk(c)
    }
    walk(g)
  }
}
export function lens(w: World, c: Camera, frame: number, aspect: number) {
  const motion = pose(c, frame)
  const m = c.world ? new T.Matrix4() : w.root.matrix,
    unit = m.getMaxScaleOnAxis()
  const r = w.radius,
    near = c.near ? c.near * unit : r / 5000,
    far = c.far ? c.far * unit : r * 5000
  const h = ((c.orthographic ?? 2) * unit) / 2
  const camera = c.orthographic
    ? new T.OrthographicCamera(-h * aspect, h * aspect, h, -h, near, far)
    : new T.PerspectiveCamera(motion.fov, aspect, near, far)
  camera.position.copy(motion.position).applyMatrix4(m)
  camera.up.set(0, 1, 0).transformDirection(m)
  const target = c.target ? w.map.get(c.target) : undefined
  if (target) camera.lookAt(target.getWorldPosition(new T.Vector3()))
  else if (motion.rotation) {
    camera.up.set(0, 1, 0).applyQuaternion(motion.rotation).transformDirection(m)
    camera.lookAt(
      new T.Vector3(0, 0, -1).applyQuaternion(motion.rotation).transformDirection(m).add(camera.position)
    )
  } else camera.lookAt(motion.target.applyMatrix4(m))
  camera.rotateZ(T.MathUtils.degToRad(motion.bank))
  camera.updateMatrixWorld()
  return camera
}
