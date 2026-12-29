import { DepthSurface, background as drawBackdrop } from '../../../shared/cinematic/depth'
import { LayerPreview } from '../performance/layers'
import { session, ColorRenderer } from '../color/runtime'
import { TitleRenderer } from '../../../shared/titles/renderer'
import type { TitleFrame } from './provider'
import { Compositor } from '../../../shared/transitions/painter'
import { transforms } from '../../../shared/camera/optics'
import { geometry } from '../../../shared/geometry'
import { clamp } from '../features/time'
import type { Preferences } from '../stores/preferences'
export const scales = {
  auto: 1,
  full: 1,
  threeQuarter: 4 / 3,
  half: 2,
  quarter: 4,
  eighth: 8
} satisfies Record<Preferences['quality'], number>
export class QualityController {
  divisor = 1
  private good = 0
  private last = 0
  sample(ratio: number, now: number) {
    this.good = ratio >= 0.95 ? this.good + 1 : 0
    if (now - this.last < 4000) return this.divisor
    const next = clamp(
      ratio < 0.82 ? this.divisor * 2 : this.good >= 4 ? this.divisor / 2 : this.divisor,
      1,
      8
    )
    if (next !== this.divisor) {
      this.last = now
      this.good = 0
      this.divisor = next
    }
    return this.divisor
  }
}
export class FrameCache<T extends { close(): void }> {
  private entries = new Map<string, { value: T; bytes: number }>()
  used = 0
  hits = 0
  misses = 0
  private providers = new WeakMap<object, number>()
  private generation = 0
  composition(provider: object, layers: unknown[][], dimensions: unknown[]) {
    if (!this.providers.has(provider)) this.providers.set(provider, ++this.generation)
    return JSON.stringify(['program-v1', layers, this.providers.get(provider), dimensions])
  }
  constructor(
    public maxBytes = 128 * 1024 ** 2,
    readonly maxFrames = 48
  ) {}
  resize(bytes: number) {
    this.maxBytes = bytes
    while (this.size && this.used > bytes) this.remove(this.entries.keys().next().value!)
  }
  get size() {
    return this.entries.size
  }
  get(key: string) {
    const entry = this.entries.get(key)
    if (!entry) {
      this.misses++
      return
    }
    this.entries.delete(key)
    this.entries.set(key, entry)
    this.hits++
    return entry.value
  }
  private remove(key: string) {
    const entry = this.entries.get(key)
    if (entry) {
      this.used -= entry.bytes
      entry.value.close()
      this.entries.delete(key)
    }
  }
  put(key: string, value: T, bytes: number) {
    if (bytes > this.maxBytes || !this.maxFrames) {
      value.close()
      return
    }
    this.remove(key)
    while (this.used + bytes > this.maxBytes || this.size >= this.maxFrames)
      this.remove(this.entries.keys().next().value!)
    this.entries.set(key, { value, bytes })
    this.used += bytes
  }
  invalidate(ids: Set<string>) {
    for (const key of this.entries.keys()) {
      if (key.startsWith('["program-v1",') && JSON.parse(key)[1].some(([id]: string[]) => ids.has(id)))
        this.remove(key)
      if (key.startsWith('["canvas-v1",') && ids.has(JSON.parse(key)[1])) this.remove(key)
    }
  }
  clear() {
    for (const key of this.entries.keys()) this.remove(key)
    this.hits = 0
    this.misses = 0
  }
}
export const frameCache = new FrameCache<ImageBitmap>()
export const resolution = (w: number, h: number, d: number) => [
  Math.max(1, Math.round(w / d)),
  Math.max(1, Math.round(h / d))
]
export function contain(w: number, h: number, sw: number, sh: number) {
  const scale = Math.min(w / sw, h / sh)
  return [(w - sw * scale) / 2, (h - sh * scale) / 2, sw * scale, sh * scale] as const
}
export type Picture = HTMLImageElement | HTMLVideoElement
export function dimensions(pic: Picture) {
  return pic instanceof HTMLImageElement
    ? [pic.naturalWidth, pic.naturalHeight]
    : [pic.videoWidth, pic.videoHeight]
}
export type PictureLayer = {
  cameraFrame?: number
  color?: import('../../../shared/color/model').Packet
  order?: number
  title?: TitleFrame
  assets?: Map<string, CanvasImageSource>
  frame?: number
  side?: import('../../../shared/transitions/timing').Side
  camera?: import('../../../shared/camera/model').Camera
  plane?: import('../../../shared/camera/model').Plane
  n?: number
  fps?: number
  pic?: Picture
  transform?: import('../../../shared/project').Transform
}
export interface FrameRenderer {
  dispose?(): void
  canvas: HTMLCanvasElement
  paint(
    width: number,
    height: number,
    background: string,
    pic?: Picture,
    key?: string,
    layers?: PictureLayer[],
    divisor?: number
  ): void
}
// A static layer reuses its matrix until the transform identity or dimensions change.
const matrices = new WeakMap<
  import('../../../shared/project').Transform,
  { key: string; g: ReturnType<typeof geometry> }
>()
function cachedGeometry(
  tr: import('../../../shared/project').Transform,
  src: { width: number; height: number },
  size: { width: number; height: number }
) {
  const key = [src.width, src.height, size.width, size.height].join(':')
  const prior = matrices.get(tr)
  if (prior?.key === key) return prior.g
  const g = geometry(tr, src, size)
  matrices.set(tr, { key, g })
  return g
}
import { TrackMatte, composite, mergeSamples } from '../../../shared/color/composite'
export class CanvasRenderer implements FrameRenderer {
  private titles = new TitleRenderer((w, h) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    return c
  })
  private effects = new Compositor((w, h) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    return c
  }, true)
  private matte = new TrackMatte(() => document.createElement('canvas'))
  private depth = new DepthSurface((w, h) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    return c
  })
  private scratch?: HTMLCanvasElement
  private layerPreview = new LayerPreview()
  private color = new ColorRenderer()
  private clean?: CanvasRenderer
  constructor(
    readonly canvas: HTMLCanvasElement,
    private compare = false
  ) {}
  dispose() {
    this.layerPreview.dispose()
    this.matte.dispose()
    this.clean?.dispose()
    this.color.dispose()
    if (session.after === this.canvas) {
      session.before = session.after = session.refresh = undefined
      session.issue = ''
    }
  }
  paint(
    width: number,
    height: number,
    background: string,
    pic?: Picture,
    key?: string,
    layers?: PictureLayer[],
    divisor = 1
  ) {
    const c = this.canvas
    if (width * height > 64000000) throw Error('Canvas limit')
    if (c.width !== width) c.width = width
    if (c.height !== height) c.height = height
    const ctx = c.getContext('2d')!
    ctx.clearRect(0, 0, width, height)
    if (background) {
      ctx.fillStyle = background
      ctx.fillRect(0, 0, width, height)
    }
    if (this.compare) {
      this.clean ??= new CanvasRenderer(document.createElement('canvas'))
      this.clean.paint(
        width,
        height,
        background,
        pic,
        undefined,
        layers?.map((v) => ({ ...v, color: undefined })),
        divisor
      )
      session.before = this.clean.canvas
      session.after = c
      session.version++
      session.issue = ''
      session.engine = 'CPU'
      session.refresh = () => this.paint(width, height, background, pic, undefined, layers, divisor)
    }
    if (!this.compare && layers) {
      session.layerStatus = 'Canvas'
      const used = this.layerPreview.paint(ctx, layers, width, height, divisor)
      c.dataset.layerEngine = session.layerStatus
      if (used) return
    } else this.layerPreview.dispose()
    if (!pic && !layers?.length) return
    if (this.compare) key = undefined
    const cached = key && frameCache.get(key)
    if (cached) {
      ctx.drawImage(cached, 0, 0)
      return
    }
    const active = layers ?? [{ pic }]
    for (const [slot, item] of active.entries()) {
      const routed = this.effects.route(ctx, item.side, item.frame ?? 0)
      const screen = this.matte.route(routed, item.transform?.blend, active[slot + 1]?.transform?.blend)
      if (item.title) {
        screen.save()
        screen.scale(1 / divisor, 1 / divisor)
        this.titles.draw(
          screen,
          item.title.clip,
          { width: width * divisor, height: height * divisor },
          item.frame!,
          item.fps!,
          item.assets!,
          item.title.follow,
          item.transform
        )
        screen.restore()
        continue
      }
      if (!item.pic) continue
      const [sw, sh] = dimensions(item.pic)
      const input = item.color
        ? this.color.render(item.pic, sw, sh, item.color, item.n ?? 0, item.frame ?? 0, divisor)
        : item.pic
      const image = this.depth.image(input, sw, sh, item.camera, item.cameraFrame ?? item.n ?? 0)
      drawBackdrop(screen, image, width, height, sw, sh, item.camera)
      const samples = item.transform
        ? transforms(
            item.transform,
            item.camera,
            item.cameraFrame ?? item.n ?? 0,
            item.fps ?? 30,
            { width: sw, height: sh },
            { width: width * divisor, height: height * divisor },
            item.plane,
            true
          )
        : [undefined]
      if (samples.length > 1) {
        const scratch = (this.scratch ??= document.createElement('canvas'))
        if (scratch.width !== width) scratch.width = width
        if (scratch.height !== height) scratch.height = height
        scratch.getContext('2d')!.clearRect(0, 0, width, height)
      }
      const dest = samples.length > 1 ? this.scratch!.getContext('2d')! : screen
      for (const tr of samples) {
        dest.save()
        if (tr) {
          const g = cachedGeometry(
            tr,
            { width: sw, height: sh },
            { width: width * divisor, height: height * divisor }
          )
          const { a, b, c, d, x, y } = g.matrix
          dest.globalAlpha = tr.opacity / 100 / samples.length
          dest.globalCompositeOperation = samples.length > 1 ? 'lighter' : composite(tr.blend)
          dest.transform(a / divisor, b / divisor, c / divisor, d / divisor, x / divisor, y / divisor)
          dest.beginPath()
          dest.rect(g.left, g.top, Math.max(0, g.right - g.left), Math.max(0, g.bottom - g.top))
          dest.clip()
          dest.drawImage(image, -g.w / 2, -g.h / 2, g.w, g.h)
        } else screen.drawImage(image, ...contain(width, height, sw, sh))
        dest.restore()
      }
      if (samples.length > 1) mergeSamples(screen, this.scratch!, item.transform?.blend)
      this.matte.finish(routed, item.transform?.blend)
    }
    this.effects.flush(ctx, layers?.[0]?.frame ?? 0)
    const bytes = width * height * 4
    if (key && bytes <= frameCache.maxBytes) {
      const copy = new OffscreenCanvas(width, height)
      copy.getContext('2d')!.drawImage(c, 0, 0)
      frameCache.put(key, copy.transferToImageBitmap(), bytes)
    }
  }
}
