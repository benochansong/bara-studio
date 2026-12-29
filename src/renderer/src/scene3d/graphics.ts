import * as T from 'three'
import type { World } from './world'
import type { Edit, Scene, Shot } from '../../../shared/scene3d/model'
export function decorate(
  ctx: CanvasRenderingContext2D,
  w: World,
  e: Edit,
  s: Scene,
  cam: T.Camera,
  shot: Shot | undefined,
  frame: number
) {
  const width = ctx.canvas.width,
    height = ctx.canvas.height,
    k = width / 1920
  ctx.save()
  ctx.scale(k, k)
  const h = height / k
  for (const [id, v] of Object.entries(e.overrides)) {
    const obj = w.map.get(id)
    if (!obj || !v.label || !obj.visible || frame < (v.from ?? 0) || frame >= (v.to ?? s.endFrame)) continue
    const p = obj.getWorldPosition(new T.Vector3()).project(cam)
    if (Math.abs(p.z) > 1) continue
    const outside = Math.abs(p.x) > 1 || Math.abs(p.y) > 1
    if (outside && (!v.edge || v.edge === 'hide')) continue
    const x = T.MathUtils.clamp((p.x + 1) * 960, 50, 1870),
      y = T.MathUtils.clamp(((1 - p.y) * h) / 2, 60, h - 60)
    ctx.font = '600 32px "Segoe UI","Malgun Gothic"'
    const text = (outside && v.edge === 'arrow' ? (p.x > 0 ? '→ ' : '← ') : '') + v.label
    const tw = Math.min(ctx.measureText(text).width, 760) + 56
    const left = x > 980,
      top = y > h * 0.32,
      dx = left ? -90 : 90,
      dy = top ? -144 : 144
    const tx = T.MathUtils.clamp(x + dx + (left ? -tw : 0), 20, 1900 - tw)
    ctx.strokeStyle = '#87efe0'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + dx, y + dy)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(x, y, 12, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#a3fff0'
    ctx.beginPath()
    ctx.arc(x, y, 5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#0b1a28ed'
    ctx.beginPath()
    ctx.roundRect(tx, y + dy - 34, tw, 68, 7)
    ctx.fill()
    ctx.fillStyle = '#98f4df'
    ctx.fillRect(tx, y + dy - 34, 5, 68)
    ctx.fillStyle = '#f1faf9'
    ctx.fillText(text, tx + 28, y + dy + 11, tw - 50)
  }
  if (shot?.subtitle) {
    const y = h * 0.895
    ctx.font = '600 39px "Segoe UI","Malgun Gothic"'
    ctx.textAlign = 'center'
    const tw = Math.min(ctx.measureText(shot.subtitle).width, 1640) + 80
    ctx.fillStyle = '#09111eda'
    ctx.beginPath()
    ctx.roundRect(960 - tw / 2, y - 54, tw, 82, 10)
    ctx.fill()
    ctx.fillStyle = '#f8f9ff'
    ctx.fillText(shot.subtitle, 960, y, 1640)
  }
  ctx.restore()
}
export function passes(ctx: CanvasRenderingContext2D, w: World, s: Scene, e: Edit) {
  s.renderPasses.forEach((p, i) => {
    const img = w.maps.get('pass:' + p.file)?.image as HTMLImageElement | undefined
    if (!img || !e.passes?.[i]) return
    ctx.save()
    ctx.globalAlpha = e.passes[i]
    ctx.globalCompositeOperation =
      p.kind === 'alpha' ? 'destination-in' : p.kind === 'shadow' ? 'multiply' : 'source-over'
    ctx.drawImage(img, 0, 0, ctx.canvas.width, ctx.canvas.height)
    ctx.restore()
  })
}
