import { drawChart } from '../visualization/render'
import type { Link } from '../titles/renderer'
import type { Context, Size } from '../titles/layout'
import { clamp, formatValue, type GraphicDocument, type Layer, type Point } from './model'
import { evaluate, flatten } from './animation'
import { linear, paths, trace } from './vector'
import { write } from './typography'
import { locate } from './tracking'
export function connector(a: Point, b: Point, route: GraphicDocument['route']) {
  const middle = { x: b.x + (a.x - b.x) * 0.33, y: b.y }
  return route === 'Curve'
    ? flatten([
        { ...a, out: { x: a.x, y: b.y } },
        { ...b, in: middle }
      ])
    : route === 'Elbow'
      ? [a, middle, b]
      : [a, b]
}
const xy = (p: Point, w: number, h: number) => ({ x: p.x * w, y: p.y * h })
export function drawGraphic(
  ctx: Context,
  d: GraphicDocument,
  n: number,
  size: Size,
  frame: number,
  assets: Map<string, CanvasImageSource>,
  ref?: Link
) {
  const { width: W, height: H } = size,
    s = Math.min(W, H) / 1080
  const groups = new Map(d.layers.filter((l) => l.type === 'group').map((l) => [l.id, l]))
  const anchors = new Map<Layer['space'], ReturnType<typeof locate>>()
  const at = (space: Layer['space']) => {
    if (!anchors.has(space)) anchors.set(space, locate(d, space, frame, size, ref))
    return anchors.get(space)!
  }
  const transform = (v: Layer, x: number, y: number, w: number, h: number) => {
    ctx.translate(x + (v.anchor.x - 0.5) * w, y + (v.anchor.y - 0.5) * h)
    ctx.rotate((v.rotation * Math.PI) / 180)
    ctx.scale(v.scale, v.scale)
    ctx.translate(-v.anchor.x * w, -v.anchor.y * h)
    ctx.globalAlpha *= v.opacity
  }
  const parent = (l: Layer): boolean => {
    const g = l.parent && groups.get(l.parent)
    if (!g) return true
    const a = evaluate(d, g, n)
    if (!a || !parent(g)) return false
    transform(a.v, a.v.x * W, a.v.y * H, W, H)
    return true
  }
  let plate: CanvasImageSource | undefined
  // Snapshot before painting this document, so the lens never feeds back its own border or connector.
  if (d.layers.some((l) => l.visible && l.type === 'lens')) {
    const canvas = ctx.canvas
    if (typeof document !== 'undefined') {
      const copy = document.createElement('canvas')
      copy.width = canvas.width
      copy.height = canvas.height
      copy.getContext('2d')!.drawImage(canvas, 0, 0)
      plate = copy
    } else plate = assets.get('__plate')
  }
  for (const layer of d.layers) {
    if (layer.type === 'group' || !layer.visible) continue
    for (let j = 0; j < layer.repeat; j++) {
      const a = evaluate(d, layer, n, j)
      if (!a || a.v.opacity <= 0) continue
      const { v, p } = a,
        pt = at(v.space),
        line = v.type === 'line',
        target = v.role === 'target' || (v.space !== 'screen' && !line && v.type !== 'lens')
      if (v.binding) {
        const b = d.dataBindings.find((b) => b.id === v.binding)
        if (b) {
          v.text = formatValue(b, p.in)
          if (!v.text) continue
        }
      }
      const X = (target ? pt.x + v.x - d.target.x : v.x) * W,
        Y = (target ? pt.y + v.y - d.target.y : v.y) * H
      const w = W * v.w,
        h = H * v.h
      if (
        !v.parent &&
        !line &&
        !v.rotation &&
        v.type !== 'spotlight' &&
        (X + w * v.scale < 0 || X - w * v.scale > W || Y + h * v.scale < 0 || Y - h * v.scale > H)
      )
        continue
      ctx.save()
      try {
        if (!parent(layer)) continue
        ctx.globalAlpha *= pt.alpha
        ctx.globalCompositeOperation = v.blend
        ctx.strokeStyle = v.stroke
        ctx.lineWidth = Math.max(0.1, v.strokeWidth * s)
        ctx.lineCap = v.cap
        ctx.lineJoin = v.join
        ctx.setLineDash(
          (v.shape === 'Dotted Line' ? [1, 9] : v.shape === 'Dashed Line' ? [16, 10] : v.dash).map(
            (x) => x * s
          )
        )
        ctx.lineDashOffset = v.dashOffset * s
        if (v.shadow) {
          ctx.shadowBlur = clamp(v.shadow * s, 0, 96)
          ctx.shadowColor = '#00000055'
          ctx.shadowOffsetY = v.shadow * 0.33 * s
        }
        if (v.blur) ctx.filter = 'blur(' + v.blur * s + 'px)'
        if (line) {
          ctx.globalAlpha *= v.opacity
          const path = connector(xy(pt, W, H), { x: X, y: Y }, d.route)
          trace(ctx, [path], v.progress)
          ctx.stroke()
          if (d.route === 'Double') {
            ctx.translate(0, 7 * s)
            ctx.stroke()
          }
          continue
        }
        if (v.type === 'spotlight') {
          ctx.fillStyle = '#000000aa'
          ctx.beginPath()
          ctx.rect(0, 0, W, H)
          ctx.moveTo(X + (w / 2) * v.scale, Y)
          ctx.ellipse(X, Y, (w / 2) * v.scale, (h / 2) * v.scale, 0, 0, Math.PI * 2)
          ctx.fill('evenodd')
          continue
        }
        transform(v, X, Y, w, h)
        const panel = d.visualization?.panels.find((c) => c.id === layer.id)
        if (panel) {
          drawChart(ctx, d, panel, n, w, h)
          continue
        }
        if (v.mask !== 'None') {
          ctx.beginPath()
          if (v.mask === 'Ellipse') ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2)
          else
            ctx.rect(0, 0, w * (v.mask === 'Left' ? v.progress : 1), h * (v.mask === 'Top' ? v.progress : 1))
          ctx.clip()
        }
        ctx.fillStyle = v.fill
        if (v.gradient || v.effect === 'Gradient Sweep') {
          const x = clamp(v.sweep) * w,
            grad = ctx.createLinearGradient(x - w, 0, x + w, h * 0.2)
          grad.addColorStop(0, v.fill)
          grad.addColorStop(0.5, v.gradient ?? d.brand.accent)
          grad.addColorStop(1, v.fill)
          ctx.fillStyle = grad
        }
        if (v.type === 'text') {
          write(ctx, d.reduce ? { ...v, effect: 'None' } : v, w, h, s, d.reduce ? 1 : p.in, n, d.brand.accent)
          continue
        }
        if (v.type === 'image' || v.type === 'lens') {
          const img = v.type === 'lens' ? plate : assets.get(v.asset ?? '')
          if (img) {
            if (v.type === 'lens') {
              const origin = img as HTMLCanvasElement,
                sw = (v.w * origin.width) / v.zoom,
                sh = (v.h * origin.height) / v.zoom
              ctx.drawImage(
                img,
                pt.x * origin.width - sw / 2,
                pt.y * origin.height - sh / 2,
                sw,
                sh,
                0,
                0,
                w,
                h
              )
            } else ctx.drawImage(img, 0, 0, w, h)
          }
          if (v.strokeWidth) {
            if (v.mask === 'Ellipse') ctx.stroke()
            else ctx.strokeRect(0, 0, w, h)
          }
          continue
        }
        const list = paths(v, w, h, v.radius * s).map((q) => q.map((k) => xy(k, w, h)))
        const outline = v.outline || linear(v.shape)
        if (!outline) {
          trace(ctx, list)
          ctx.save()
          if (v.effect === 'Stroke Reveal') ctx.globalAlpha *= clamp((p.in - 0.6) * 2.5)
          if (v.shape === 'Progress Bar') {
            ctx.beginPath()
            ctx.rect(0, 0, w * v.progress, h)
            ctx.clip()
            trace(ctx, list)
          }
          ctx.fill()
          ctx.restore()
        }
        if (outline || v.strokeWidth || v.effect === 'Stroke Reveal' || v.effect === 'Trim Paths') {
          if (!v.strokeWidth) ctx.lineWidth = 4 * s
          if (!outline && v.alignStroke !== 'Center') {
            trace(ctx, list)
            if (v.alignStroke === 'Outside') ctx.rect(-W, -H, W * 3, H * 3)
            ctx.clip('evenodd')
            ctx.lineWidth *= 2
          }
          trace(ctx, list, v.progress)
          ctx.stroke()
        }
      } finally {
        ctx.restore()
      }
    }
  }
}
