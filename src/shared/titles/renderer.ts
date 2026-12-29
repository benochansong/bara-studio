import { drawGraphic } from '../graphics/render'
import type { TimelineClip, Transform, Project } from '../project'
import { geometry, evaluateTransform } from '../geometry'
import { calculateCameraTransform, evaluateCameraAtFrame, sourcePoint } from '../camera/optics'
import { type Title, face } from './model'
import { layout, generation, type Context, type Size } from './layout'
import { graphics } from './graphics'
import { letters, decorations, type Make } from './paint'
import { local } from '../transitions/timing'
export type Link = { clip: TimelineClip; size: Size }
export function linkFor(c: Title, p: Project): Link | undefined {
  const id = c.text.motionGraphic?.clipId ?? c.text.design?.graphic.linkId
  if (!id) return
  const clip = p.sequences
    .find((s) => s.id === p.activeSequenceId)
    ?.tracks.flatMap((t) => t.clips)
    .find((a) => a.id === id && a.type !== 'text')
  const a = p.mediaAssets.find((a) => a.id === clip?.assetId)
  if (clip && a) return { clip, size: { width: a.metadata.width ?? 1920, height: a.metadata.height ?? 1080 } }
}
export const imageIds = (c: Title) => {
  const d = c.text.design
  return [
    ...new Set(
      [
        ...(c.text.motionGraphic?.layers.map((l) => l.asset) ?? []),
        d?.graphic.image,
        d?.fill.mode === 'image' ? d.fill.image : undefined,
        ...(d?.runs ?? []).map((r) => (r.style.fill?.mode === 'image' ? r.style.fill.image : undefined))
      ].filter((id): id is string => !!id)
    )
  ]
}
type Cache = { key: string; image: HTMLCanvasElement; bytes: number }
export class TitleRenderer {
  private cache = new Map<Title, Cache>()
  private used = 0
  constructor(private make: Make) {}
  dispose() {
    this.cache.clear()
    this.used = 0
  }
  draw(
    ctx: Context,
    c: Title,
    size: Size,
    frame: number,
    fps: number,
    assets: Map<string, CanvasImageSource>,
    ref?: Link,
    override?: Transform
  ) {
    const f = face(c.text),
      d = f.design,
      g = d.graphic
    const n = local(frame, c.startFrame, c.durationFrames),
      tr = override ?? evaluateTransform(c.transform, n, c.animation, size)
    const w = size.width,
      h = size.height,
      geom = geometry(tr, size, size)
    const m = geom.matrix
    const point = { x: g.tx * w, y: g.ty * h }
    if (ref && g.follow !== 'screen') {
      const v = ref.clip,
        a = local(frame, v.startFrame, v.durationFrames)
      const base = evaluateTransform(v.transform, a, v.animation, ref.size)
      const cam = v.camera?.enabled ? v.camera : undefined
      const z = cam ? calculateCameraTransform(base, cam, a, fps, ref.size, size) : base
      const anchor = g.follow === 'focus' && cam ? evaluateCameraAtFrame(cam, a, fps).focus : undefined
      const pos = sourcePoint(z, ref.size, size, anchor ?? { x: g.tx, y: g.ty })
      if (g.follow === 'camera') {
        m.x += pos.x - point.x
        m.y += pos.y - point.y
      } else {
        const q = geom.local(pos)
        point.x = q.x + w / 2
        point.y = q.y + h / 2
      }
    }
    ctx.save()
    ctx.globalAlpha *= tr.opacity / 100
    ctx.transform(m.a, m.b, m.c, m.d, m.x, m.y)
    ctx.translate(-w / 2, -h / 2)
    ctx.beginPath()
    ctx.rect(geom.left + w / 2, geom.top + h / 2, geom.right - geom.left, geom.bottom - geom.top)
    ctx.clip()
    const doc = c.text.motionGraphic
    const render = (surface: Context) => {
      if (doc) {
        drawGraphic(surface, doc, n + doc.offset, size, frame, assets, ref)
        return
      }
      const l = layout(surface, f, size)
      graphics(surface, f, l, n, c.durationFrames, point, assets.get(g.image ?? ''))
      letters(surface, f, l, n, c.durationFrames, fps, this.make, assets)
    }
    const bytes = w * h * 4,
      cap = 64 * 1024 * 1024
    const at = n + (doc?.offset ?? 0)
    const staticLayer = doc
      ? !doc.visualization &&
        bytes <= cap &&
        at >= doc.entry &&
        at < (doc.originalDuration ?? doc.endFrame - doc.startFrame) - doc.exit - 1 &&
        doc.layers.every(
          (l) =>
            !l.visible ||
            (l.space === 'screen' &&
              l.blend === 'source-over' &&
              !l.binding &&
              l.type !== 'image' &&
              l.type !== 'lens' &&
              !l.channels.length &&
              l.repeat === 1 &&
              l.start + l.delay + doc.entry <= at &&
              l.end >= doc.endFrame - doc.startFrame + doc.offset &&
              !['Wave Text', 'Ticker', 'Outline Pulse'].includes(l.effect))
        )
      : !decorations.has(f) &&
        !d.graphic.chart &&
        !d.counter &&
        !d.entrance &&
        !d.exit &&
        !d.emphasis &&
        !d.channels.length &&
        !ref &&
        !imageIds(c).length &&
        bytes <= cap
    if (staticLayer) {
      let hit = this.cache.get(c)
      const key = [w, h, generation, doc?.updatedAt].join('-')
      if (hit && hit.key !== key) {
        this.used -= hit.bytes
        this.cache.delete(c)
        hit = undefined
      }
      if (!hit) {
        while (this.used + bytes > cap && this.cache.size) {
          const [clip, value] = this.cache.entries().next().value!
          this.cache.delete(clip)
          this.used -= value.bytes
        }
        const image = this.make(w, h)
        render(image.getContext('2d')!)
        hit = { key, image, bytes }
        this.used += bytes
        this.cache.set(c, hit)
      }
      ctx.drawImage(hit.image, 0, 0)
    } else render(ctx)
    ctx.restore()
  }
}
