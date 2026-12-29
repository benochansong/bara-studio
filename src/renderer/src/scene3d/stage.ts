import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { type Bundle, type Edit, type Camera, type V } from '../../../shared/scene3d/model'
import { switchAt, pose, pathCamera } from '../../../shared/scene3d/motion'
import { illumination, dispose, type World } from './world'
import { move, lens, material } from './state'
import { decorate, passes } from './graphics'
export function initial(w: World, b: Bundle): Edit {
  const s = b.scene
  const cameras = s.cameras.slice()
  for (const [id, c] of w.embedded) {
    const rotation = c.getWorldQuaternion(new T.Quaternion()).toArray()
    cameras.push({
      id,
      world: true,
      name: c.name || id,
      keys: [
        {
          frame: 0,
          interpolation: 'linear',
          position: c.getWorldPosition(new T.Vector3()).toArray(),
          rotation,
          fov: c instanceof T.PerspectiveCamera ? c.fov : 45
        }
      ],
      path: 'linear',
      orthographic: c instanceof T.OrthographicCamera ? c.top - c.bottom : undefined
    })
  }
  if (!cameras.length) cameras.push(pathCamera(13, w.center.toArray(), w.radius, 0, s.endFrame, '01'))
  return {
    cameras,
    shots: s.shots.length
      ? s.shots
      : [
          {
            id: crypto.randomUUID(),
            name: cameras[0].name,
            cameraId: cameras[0].id,
            start: 0,
            transition: 0,
            notes: '',
            subtitle: '',
            narration: ''
          }
        ],
    overrides: Object.fromEntries(s.annotations.map(({ target, ...v }) => [target, v])),
    explode: 0,
    transparent: false,
    speed: 1,
    loop: true,
    animation: -1,
    background: s.environment.background,
    brightness: 1
  }
}
export class Stage {
  scene = new T.Scene()
  renderer = new T.WebGLRenderer({
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance'
  })
  guides = new T.Group()
  free = new T.PerspectiveCamera()
  orbit: OrbitControls
  select?: T.BoxHelper
  cameraLine?: T.Line
  rig?: T.CameraHelper
  private last?: Edit
  private mode = ''
  private flat = new T.MeshNormalMaterial()
  private color = new T.MeshStandardMaterial({ color: '#d4dfea', roughness: 0.72 })
  private floor: T.GridHelper
  private ortho = false
  constructor(
    readonly b: Bundle,
    readonly w: World,
    element: HTMLCanvasElement,
    redraw: () => void
  ) {
    this.scene.add(w.root, this.guides)
    illumination(b.scene, w.root, this.scene)
    this.floor = new T.GridHelper(w.radius * 4, 40, 0x5f7e9b, 0x425267)
    this.guides.add(this.floor, new T.AxesHelper(w.radius * 0.6))
    this.orbit = new OrbitControls(this.free, element)
    this.view()
    this.orbit.addEventListener('change', redraw)
  }
  get backend() {
    const gl = this.renderer.getContext()
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).slice(0, 160)
  }
  view(axis: V = [0.8, 0.66, 1], id?: string, ortho = false) {
    const { w, free } = this,
      obj = w.map.get(id ?? '')
    const sphere = obj
      ? new T.Box3().setFromObject(obj).getBoundingSphere(new T.Sphere())
      : new T.Sphere(w.center, w.radius)
    free.near = w.radius / 10000
    free.far = w.radius * 10000
    free.fov = 48
    free.position
      .copy(sphere.center)
      .addScaledVector(new T.Vector3(...axis).normalize(), Math.max(sphere.radius, w.radius * 0.02) * 2.8)
    this.ortho = ortho
    this.orbit.target.copy(sphere.center)
    this.orbit.update()
  }
  pick(x: number, y: number) {
    const ray = new T.Raycaster()
    ray.setFromCamera(new T.Vector2(x, y), this.free)
    const hits = ray.intersectObject(this.w.root)
    for (const hit of hits) {
      let o: T.Object3D | null = hit.object
      while (o) {
        if (o.userData.studioRoot) for (const [id, v] of this.w.map) if (v === o && v.visible) return id
        o = o.parent
      }
    }
  }
  draw(
    out: HTMLCanvasElement,
    e: Edit,
    frame: number,
    width: number,
    height: number,
    opt?: { mode: string; grid: boolean; selected: string; path: boolean; camera: Camera; safe: boolean },
    only?: Camera
  ) {
    const { scene, w, renderer, b, free, guides } = this,
      s = b.scene
    if (
      renderer.getContext().isContextLost() ||
      Math.max(width, height) > renderer.capabilities.maxTextureSize
    )
      throw Error('gpu')
    const mode = opt?.mode ?? 'lit'
    if (e !== this.last || this.mode !== mode) {
      material(w, s, e, mode)
      this.mode = mode
      this.last = e
    }
    move(w, s, e, frame)
    guides.visible = !!opt
    this.orbit.enabled = !!opt
    scene.background = e.transparent && !opt ? null : new T.Color(e.background)
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = e.brightness
    renderer.clippingPlanes = e.section === undefined ? [] : [new T.Plane(new T.Vector3(-1, 0, 0), e.section)]
    scene.overrideMaterial = mode === 'normal' ? this.flat : mode === 'solid' ? this.color : null
    if (renderer.domElement.width !== width || renderer.domElement.height !== height)
      renderer.setSize(width, height, false)
    if (out.width !== width || out.height !== height) {
      out.width = width
      out.height = height
    }
    const ctx = out.getContext('2d')!
    ctx.clearRect(0, 0, width, height)
    const ratio = width / height
    if (opt) {
      this.floor.visible = opt.grid
      const target = w.map.get(opt.selected)
      if (this.select) this.select.visible = !!target
      if (target) {
        if (!this.select) {
          this.select = new T.BoxHelper(target, 0x80ffda)
          guides.add(this.select)
        }
        this.select.setFromObject(target)
      }
      if (this.rig) {
        guides.remove(this.rig)
        this.rig.dispose()
        this.rig = undefined
      }
      if (this.cameraLine) {
        guides.remove(this.cameraLine)
        dispose(this.cameraLine)
        this.cameraLine = undefined
      }
      if (opt.path) {
        const c = opt.camera
        this.cameraLine = new T.Line(
          new T.BufferGeometry().setFromPoints(
            Array.from({ length: 100 }, (_, i) => {
              const p = pose(c, (i * (s.endFrame - 1)) / 99).position
              return c.world ? p : p.applyMatrix4(w.root.matrix)
            })
          ),
          new T.LineBasicMaterial({ color: 0xffbe44 })
        )
        const preview = lens(w, c, frame, ratio)
        preview.far = w.radius * 0.25
        preview.updateProjectionMatrix()
        this.rig = new T.CameraHelper(preview)
        guides.add(this.cameraLine, this.rig)
      }
      free.aspect = ratio
      free.updateProjectionMatrix()
      let cam: T.Camera = free
      if (this.ortho) {
        const h = free.position.distanceTo(this.orbit.target) * 0.5
        cam = new T.OrthographicCamera(-h * ratio, h * ratio, h, -h, free.near, free.far)
        cam.position.copy(free.position)
        cam.quaternion.copy(free.quaternion)
      }
      renderer.render(scene, cam)
      ctx.drawImage(renderer.domElement, 0, 0)
      if (opt.safe) {
        ctx.strokeStyle = '#ffffff99'
        ctx.strokeRect(0.05 * width, 0.05 * height, 0.9 * width, 0.9 * height)
      }
      return
    }
    const { current, previous, mix } = switchAt(e.shots, frame)
    const render = (id: string | undefined, weight: number) => {
      const c = only ?? e.cameras.find((v) => v.id === id) ?? e.cameras[0]
      const camera = lens(w, c, frame, ratio)
      renderer.render(scene, camera)
      ctx.globalAlpha = weight
      ctx.drawImage(renderer.domElement, 0, 0)
      ctx.globalAlpha = 1
      return camera
    }
    if (!only && mix < 1) render(previous.cameraId, 1)
    const cam = render(current?.cameraId, only ? 1 : mix)
    passes(ctx, w, s, e)
    decorate(ctx, w, e, s, cam, only ? undefined : current, frame)
  }
  close() {
    this.orbit.dispose()
    this.w.motions.forEach((v) => {
      v.mixer.stopAllAction()
      v.mixer.uncacheRoot(v.mixer.getRoot())
    })
    this.w.maps.forEach((t) => t.dispose())
    this.flat.dispose()
    this.color.dispose()
    dispose(this.scene)
    this.renderer.setSize(1, 1, false)
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.scene.clear()
    this.w.map.clear()
    this.w.maps.clear()
    this.w.embedded.clear()
    this.w.motions.length = 0
  }
}
