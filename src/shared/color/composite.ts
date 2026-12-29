import type { Transform } from '../project'
type Blend = Transform['blend']
type Target = CanvasRenderingContext2D
export const matte = (b?: Blend) => b === 'matteAlpha' || b === 'matteLuma'
export function composite(b?: Blend): GlobalCompositeOperation {
  if (!b || b === 'normal' || b === 'matteAlpha' || b === 'matteLuma') return 'source-over'
  return b
}
// Isolate only the immediately lower track. A destination-in on the final canvas
// would incorrectly punch holes in the backing and every other track.
export class TrackMatte {
  private pair: HTMLCanvasElement[] = []
  constructor(private create: (w: number, h: number) => HTMLCanvasElement) {}
  dispose() {
    this.pair = []
  }
  route(target: Target, blend?: Blend, next?: Blend) {
    if (!matte(blend) && !matte(next)) return target
    const i = matte(blend) ? 1 : 0
    const { width, height } = target.canvas
    const c = (this.pair[i] ??= this.create(width, height))
    if (c.width !== width) c.width = width
    if (c.height !== height) c.height = height
    const ctx = c.getContext('2d', { willReadFrequently: i === 1 })!
    ctx.clearRect(0, 0, width, height)
    return ctx
  }
  finish(target: Target, blend?: Blend) {
    if (!matte(blend) || !this.pair[0] || !this.pair[1]) return
    const [base, source] = this.pair
    const { width, height } = target.canvas
    if (blend === 'matteLuma') {
      const ctx = source.getContext('2d')!,
        img = ctx.getImageData(0, 0, width, height),
        data = img.data
      for (let i = 0; i < data.length; i += 4)
        data[i + 3] *= (data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722) / 255
      ctx.putImageData(img, 0, 0)
    }
    const ctx = base.getContext('2d')!
    ctx.save()
    ctx.globalCompositeOperation = 'destination-in'
    ctx.drawImage(source, 0, 0)
    ctx.restore()
    target.drawImage(base, 0, 0)
    ctx.clearRect(0, 0, width, height)
  }
}
export function mergeSamples(target: Target, image: CanvasImageSource, mode?: Blend) {
  target.save()
  target.globalCompositeOperation = composite(mode)
  target.drawImage(image, 0, 0)
  target.restore()
}
