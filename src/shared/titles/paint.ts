import { radians } from '../camera/optics'
import { clamp } from '../transitions/timing'
import type { Design, Face } from './model'
import { motion, timeline } from './motion'
import type { Context, Rect, Layout } from './layout'
export interface Decoration {
  color?: string
  scale?: number
  alpha?: number
  stroke?: string
  glow?: number
  bold?: boolean
  box?: string
  underline?: boolean
  fill?: { amount: number; color: string; reverse: boolean; soft: number }
}
export type Decorate = (
  layout: Layout,
  n: number,
  fps: number
) => (g: Layout['letters'][number]) => Decoration | undefined
export const decorations = new WeakMap<Face, Decorate>()
export type Make = (w: number, h: number) => HTMLCanvasElement
export function rectangle(c: Context, b: Rect, r = 0) {
  c.beginPath()
  c.roundRect(b.x, b.y, Math.max(1, b.w), Math.max(1, b.h), Math.max(0, r))
  c.fill()
}
export const opacity = (value: string, alpha: number) =>
  value +
  Math.round(clamp(alpha) * 255)
    .toString(16)
    .padStart(2, '0')
export function panel(c: Context, b: Rect, s: Design['back'], k: number) {
  if (s.kind === 'none') return
  const p = s.pad * k,
    x = b.x - p,
    y = b.y - p,
    w = b.w + 2 * p,
    h = b.h + 2 * p
  c.save()
  c.globalAlpha *= s.alpha
  c.fillStyle = s.color
  if (s.kind === 'gradient') {
    const gr = c.createLinearGradient(x, y, x + w, y + h)
    gr.addColorStop(0, s.color)
    gr.addColorStop(1, s.end)
    c.fillStyle = gr
  }
  if (s.shadow) {
    c.shadowColor = '#00000070'
    c.shadowBlur = 20 * k
    c.shadowOffsetY = 7 * k
  }
  if (s.kind === 'panel') c.globalAlpha *= 0.74
  const r = ['badge', 'capsule'].includes(s.kind) ? h / 2 : s.kind === 'solid' ? 0 : s.radius * k
  if (s.kind === 'marker') rectangle(c, { x, y: y + h * 0.45, w, h: h * 0.42 }, 2 * k)
  else if (s.kind === 'underline') rectangle(c, { x, y: y + h - 8 * k, w, h: 8 * k })
  else if (s.kind === 'accent') rectangle(c, { x, y, w: 9 * k, h })
  else rectangle(c, { x, y, w, h }, r)
  if (s.width) {
    c.lineWidth = s.width * k
    c.strokeStyle = s.border
    c.stroke()
  }
  if (s.kind === 'bubble') {
    c.beginPath()
    c.moveTo(x + w * 0.25, y + h - 1)
    c.lineTo(x + w * 0.23, y + h + 25 * k)
    c.lineTo(x + w * 0.32, y + h - 1)
    c.fill()
  }
  c.restore()
}
function brush(
  ctx: Context,
  o: Design['fill'],
  color: string,
  d: Design,
  b: Rect,
  input?: CanvasImageSource
) {
  if (o.mode === 'transparent') return '#00000000'
  const material = d.depth.material
  if (material === 'flat' && o.mode === 'solid') return color
  if (o.mode === 'image' && input) return ctx.createPattern(input, 'repeat') ?? color
  const x = b.x + b.w * o.x,
    y = b.y + b.h * o.y,
    angle = radians(o.angle),
    vx = Math.cos(angle),
    vy = Math.sin(angle)
  const radius = Math.max(1, (Math.abs(vx) * b.w + Math.abs(vy) * b.h) * 0.5 * o.scale)
  const g =
    o.mode === 'radial'
      ? ctx.createRadialGradient(x, y, 0, x, y, radius)
      : ctx.createLinearGradient(x - vx * radius, y - vy * radius, x + vx * radius, y + vy * radius)
  const metallic = {
    gold: ['#916123', '#fff2a8', '#d69628', '#fffbc7', '#ebaf32'],
    silver: ['#63718a', '#ffffff', '#93a5c1', '#fffaff', '#7c8aa1'],
    metal: ['#172d51', '#d3f1ff', '#57799d', '#dcecff', '#193757']
  }
  const stops =
    material === 'flat' ? o.stops : metallic[material].map((color, i) => ({ color, at: i * 0.25, alpha: 1 }))
  for (const s of stops) g.addColorStop(o.reverse ? 1 - s.at : s.at, opacity(s.color, s.alpha))
  return g
}
function inner(
  ctx: Context,
  make: Make,
  font: string,
  value: string,
  w: number,
  size: number,
  stroke?: Design['strokes'][number],
  shade?: Design['shadows'][number],
  k = 1
) {
  const a = make(Math.min(4096, Math.ceil(w + size * 2)), Math.min(4096, Math.ceil(size * 3))),
    g = a.getContext('2d')!,
    x = a.width / 2,
    y = a.height / 2
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = font
  if (stroke) {
    g.strokeStyle = stroke.color
    g.lineWidth = 2 * k * stroke.width
    g.lineJoin = stroke.join
    g.strokeText(value, x, y)
  } else if (shade) {
    g.fillStyle = shade.color
    g.fillRect(0, 0, a.width, a.height)
    g.globalCompositeOperation = 'destination-out'
    g.filter = 'blur(' + shade.blur * k + 'px)'
    const r = radians(shade.angle),
      dist = shade.kind === 'innerGlow' ? 0 : shade.distance
    g.fillText(value, x + (shade.x + dist * Math.cos(r)) * k, y + (shade.y + dist * Math.sin(r)) * k)
    g.filter = 'none'
  }
  g.globalCompositeOperation = 'destination-in'
  g.fillStyle = '#fff'
  g.fillText(value, x, y)
  ctx.drawImage(a, -x, -y)
}
export function letters(
  ctx: Context,
  f: Face,
  l: Layout,
  n: number,
  len: number,
  fps: number,
  make: Make,
  assets: Map<string, CanvasImageSource>
) {
  const d = f.design,
    dep = d.depth,
    k = l.scale,
    m = motion(d, n, len, l.letters, fps),
    keys = m.keys
  const cue = timeline(d, n, len)?.a,
    cursor = cue?.cursor,
    group = cue?.unit === 'text'
  const center = l.bounds.x + l.bounds.w / 2,
    mid = l.bounds.y + l.bounds.h / 2
  const th = radians(dep.light),
    vx = Math.cos(th),
    vy = Math.sin(th)
  const rgb = [keys.red, keys.green, keys.blue]
  const decorate = decorations.get(f)?.(l, n, fps)
  for (const v of l.letters) {
    const mark = decorate?.(v)
    if (mark?.alpha === 0) continue
    const o = m.run(v)
    if (o.alpha <= 0 || v.x - v.w / 2 > l.bounds.x + l.bounds.w * o.reveal) continue
    const st = v.style,
      fill = st.fill ?? d.fill
    const settings =
      keys.angle === undefined &&
      keys.stop === undefined &&
      keys.centerX === undefined &&
      keys.centerY === undefined
        ? fill
        : {
            ...fill,
            angle: keys.angle ?? fill.angle,
            x: keys.centerX ?? fill.x,
            y: keys.centerY ?? fill.y,
            stops: fill.stops.map((a, i) => (i ? a : { ...a, at: clamp(keys.stop ?? a.at) }))
          }
    const width = v.w,
      height = v.size
    const ox = v.x - center,
      oy = v.y - mid
    const ry = radians(dep.ry),
      rx = radians(dep.rx),
      rz = radians(dep.rz + o.rotation)
    const z = clamp(
      1 /
        (1 +
          (dep.perspective * (ox * Math.sin(ry) + oy * Math.sin(rx))) / Math.max(10, l.box.w) -
          o.z / 1800),
      0.3,
      3
    )
    const dx = ox * Math.cos(ry) * z * (group ? o.sx : 1),
      dy = oy * Math.cos(rx) * z * (group ? o.sy : 1)
    ctx.save()
    ctx.globalAlpha *= clamp(o.alpha * (mark?.alpha ?? 1))
    ctx.translate(center + o.x * k + (v.order - (l.letters.length - 1) / 2) * o.tracking * k, mid + o.y * k)
    if (group) ctx.rotate(rz)
    ctx.translate(dx, dy)
    if (!group) ctx.rotate(rz)
    ctx.scale(d.sx * o.sx * Math.cos(ry) * z, d.sy * o.sy * Math.cos(rx) * z)
    if (mark?.scale) ctx.scale(mark.scale, mark.scale)
    if (o.mask > 0) {
      ctx.beginPath()
      ctx.rect(-width, -height * (1 - o.mask), 2 * width, 2 * height * (1 - o.mask))
      ctx.clip()
    }
    if (o.blur > 0.1) ctx.filter = 'blur(' + Math.min(48, o.blur * k) + 'px)'
    ctx.font = v.font
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const glyph = { x: -width / 2, y: -height * 0.55, w: width, h: height * 1.1 }
    if (st.back) panel(ctx, glyph, st.back, k)
    if (mark?.box || st.highlight || o.highlight) {
      ctx.fillStyle = mark?.box ?? st.highlight ?? d.graphic.accent
      ctx.fillRect(glyph.x, glyph.y, glyph.w + 0.5, glyph.h)
    }
    const text = (x = 0, y = 0) => ctx.fillText(v.value, x, y)
    let color = mark?.color ?? st.color ?? f.color
    if (rgb.some((v) => v !== undefined))
      color =
        '#' +
        rgb
          .map((v, i) =>
            Math.round(clamp(v ?? parseInt(color.slice(i * 2 + 1, i * 2 + 3), 16), 0, 255))
              .toString(16)
              .padStart(2, '0')
          )
          .join('')
    const shadows = st.shadows ?? d.shadows
    if (!v.space) {
      for (const s of shadows) {
        if (s.kind === 'inner' || s.kind === 'innerGlow') continue
        const a = radians(s.angle),
          glow = s.kind === 'glow' || s.kind === 'neon',
          dist = glow ? 0 : s.distance
        const x = k * (Math.cos(a) * dist + s.x),
          y = k * (Math.sin(a) * dist + s.y)
        ctx.save()
        ctx.globalAlpha *= clamp(s.alpha * s.intensity * (keys.shadow ?? 1))
        ctx.fillStyle = s.color
        if (s.kind === 'long') {
          const count = Math.max(1, Math.min(48, Math.round(Math.hypot(x, y))))
          for (let i = 1; i <= count; i++) text((i * x) / count, (i * y) / count)
        } else {
          ctx.shadowColor = s.color
          ctx.shadowBlur = Math.min(128, k * (s.kind === 'soft' ? s.blur * 2 : s.blur))
          ctx.shadowOffsetX = x
          ctx.shadowOffsetY = y
          if (s.spread) {
            ctx.lineWidth = 2 * s.spread * k
            ctx.strokeStyle = s.color
            ctx.strokeText(v.value, 0, 0)
          }
          text()
          if (s.kind === 'neon') {
            ctx.shadowBlur = k * s.blur * 0.35
            text()
          }
        }
        ctx.restore()
      }
      if (o.split) {
        ctx.fillStyle = '#ff1144'
        text(-o.split * k, 0)
        ctx.fillStyle = '#00eaff'
        text(o.split * k, 0)
      }
      if (dep.depth) {
        ctx.fillStyle = dep.side
        for (let i = Math.ceil(dep.depth); i > 0; i--) text(-vx * i * k, -vy * i * k)
      }
      if (dep.bevel) {
        ctx.lineJoin = 'round'
        ctx.lineWidth = dep.bevel * k
        ctx.strokeStyle = opacity(dep.highlight, dep.power * 0.5)
        ctx.strokeText(v.value, vx * dep.bevel * k, vy * dep.bevel * k)
        if (dep.emboss) {
          ctx.strokeStyle = dep.side
          ctx.strokeText(v.value, -vx * dep.bevel * k, -vy * dep.bevel * k)
        }
      }
      const strokes = st.strokes ?? d.strokes
      for (const s of strokes)
        if (s.side === 'outer' && s.width) {
          ctx.lineJoin = s.join
          ctx.strokeStyle = opacity(s.color, s.alpha)
          ctx.lineWidth = k * (keys.stroke ?? s.width) * 2
          ctx.strokeText(v.value, 0, 0)
        }
      ctx.save()
      ctx.globalAlpha *= fill.alpha
      const b = fill.individual ? glyph : { ...l.bounds, x: l.bounds.x - v.x, y: l.bounds.y - v.y }
      ctx.fillStyle = mark?.color ?? brush(ctx, settings, color, d, b, assets.get(settings.image ?? ''))
      if (mark?.stroke || mark?.bold) {
        ctx.strokeStyle = mark.stroke ?? color
        ctx.lineWidth = v.size * (mark.stroke ? 0.09 : 0.038)
        ctx.lineJoin = 'round'
        ctx.strokeText(v.value, 0, 0)
      }
      if (mark?.glow) {
        ctx.shadowColor = mark.fill?.color ?? color
        ctx.shadowBlur = mark.glow * k
      }
      if (o.glow || o.light) {
        ctx.shadowBlur = k * (o.glow + 12 * o.light)
        ctx.shadowColor = d.graphic.accent
      }
      text()
      if (mark?.fill && mark.fill.amount > 0) {
        const a = mark.fill
        const start = a.reverse ? width / 2 : -width / 2
        const gr = ctx.createLinearGradient(start, 0, -start, 0)
        gr.addColorStop(clamp(a.amount - a.soft / 2), a.color)
        gr.addColorStop(clamp(a.amount + a.soft / 2), a.color + '00')
        ctx.fillStyle = a.amount >= 1 ? a.color : gr
        text()
      }
      if (o.light) {
        ctx.globalAlpha *= o.light * 0.88
        ctx.fillStyle = dep.highlight
        text()
      }
      ctx.restore()
      for (const s of strokes)
        if (s.side === 'center' && (keys.stroke ?? s.width) > 0) {
          ctx.lineJoin = s.join
          ctx.strokeStyle = opacity(s.color, s.alpha)
          ctx.lineWidth = k * (keys.stroke ?? s.width)
          ctx.strokeText(v.value, 0, 0)
        } else if (s.side === 'inner') {
          ctx.save()
          ctx.globalAlpha *= s.alpha
          inner(
            ctx,
            make,
            v.font,
            v.value,
            width,
            height,
            { ...s, width: keys.stroke ?? s.width },
            undefined,
            k
          )
          ctx.restore()
        }
      for (const s of shadows)
        if (s.kind === 'inner' || s.kind === 'innerGlow') {
          ctx.save()
          ctx.globalAlpha *= clamp(s.alpha * s.intensity)
          inner(ctx, make, v.font, v.value, width, height, undefined, s, k)
          ctx.restore()
        }
    }
    ctx.fillStyle = color
    if (mark?.underline ?? st.underline ?? d.underline)
      ctx.fillRect(-width / 2, height * 0.51, width, height * 0.055)
    if (st.strike ?? d.strike) ctx.fillRect(-width / 2, 0, width, height * 0.05)
    if (o.cursor)
      ctx.fillRect(
        width / 2,
        cursor === 'line' ? height * 0.5 : -height * 0.5,
        cursor === 'bar' ? height * 0.045 : height * 0.45,
        cursor === 'line' ? height * 0.06 : height
      )
    ctx.restore()
  }
}
