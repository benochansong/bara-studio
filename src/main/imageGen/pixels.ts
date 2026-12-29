import { createCanvas, loadImage, type Canvas } from '@napi-rs/canvas'
import { imageSize } from 'image-size'
import { createHash } from 'node:crypto'
import type { Job, Mask, Params } from '../../shared/imageGen/model'
export const hash = (b: Buffer | string) => createHash('sha256').update(b).digest('hex')
export function header(raw: Buffer) {
  if (raw.length < 32 || raw.length > 40 * 1024 * 1024) throw Error('size')
  const { width, height, type } = imageSize(raw)
  if (
    !['png', 'jpg', 'webp'].includes(type ?? '') ||
    width < 64 ||
    height < 64 ||
    width > 8192 ||
    height > 8192 ||
    width * height > 16777216
  )
    throw Error('corrupt')
  return { width, height, type }
}
export async function decode(raw: Buffer) {
  const { width, height } = header(raw)
  const image = await loadImage(raw)
  if (image.width * image.height !== width * height) throw Error('corrupt')
  const out = createCanvas(image.width, image.height)
  out.getContext('2d').drawImage(image, 0, 0)
  return out
}
export function placement(p: Params, w: number, h: number) {
  const { width, height, fit, x, y } = p
  const scale =
    p.tool === 'Outpaint' || fit === 'Extend' || fit === 'Original'
      ? 1
      : (fit === 'Fit' ? Math.min : Math.max)(width / w, height / h)
  const a = Math.round(w * scale),
    b = Math.round(h * scale)
  if (p.tool === 'Outpaint' && (a > width || b > height || (a === width && b === height)))
    throw Error('expand')
  return { left: Math.round((width - a) * x), top: Math.round((height - b) * y), w: a, h: b }
}
export function raster(m: Mask, p: Params) {
  const { width: w, height: h } = p,
    canvas = createCanvas(w, h),
    ctx = canvas.getContext('2d')
  const box = placement(p, m.width, m.height)
  if (p.tool === 'Outpaint') {
    ctx.fillRect(0, 0, w, h)
    ctx.clearRect(box.left, box.top, box.w, box.h)
  } else {
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const path of m.paths) {
      ctx.globalCompositeOperation = path.kind === 'Eraser' ? 'destination-out' : 'source-over'
      const [x, y] = path.points[0],
        [a, b] = path.points.at(-1)!
      ctx.beginPath()
      if (path.kind === 'Rectangle') ctx.fillRect(x, y, a - x, b - y)
      else if (path.points.length === 1) {
        ctx.arc(x, y, path.radius, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.moveTo(x, y)
        for (const [a, b] of path.points.slice(1)) ctx.lineTo(a, b)
        if (path.kind === 'Polygon') {
          ctx.closePath()
          ctx.fill()
        } else {
          ctx.lineWidth = path.radius * 2
          ctx.stroke()
        }
      }
    }
  }
  ctx.globalCompositeOperation = 'source-over'
  let layer = canvas
  if (m.expand) {
    const n = Math.abs(m.expand),
      dest = createCanvas(w, h),
      c = dest.getContext('2d')
    c.drawImage(layer, 0, 0)
    c.globalCompositeOperation = m.expand < 0 ? 'destination-in' : 'source-over'
    for (let i = 0; i < 16; i++)
      c.drawImage(
        layer,
        Math.round(Math.cos((i * Math.PI) / 8) * n),
        Math.round(Math.sin((i * Math.PI) / 8) * n)
      )
    layer = dest
  }
  const out = createCanvas(w, h),
    o = out.getContext('2d')
  if (m.invert) {
    o.fillRect(0, 0, w, h)
    o.globalCompositeOperation = 'destination-out'
  }
  if (m.feather) o.filter = 'blur(' + m.feather + 'px)'
  o.drawImage(layer, 0, 0)
  return out
}
type Input = { original: Canvas; protectedArea?: Canvas; upload: Buffer }
export async function prepare(raw: Buffer, j: Job): Promise<Input> {
  const original = await decode(raw),
    p = j.settings,
    { width: w, height: h } = p,
    m = j.mask
  if (p.tool === 'Upscale' || p.tool === 'Resize') return { original, upload: await original.encode('png') }
  if (
    m &&
    (m.width !== original.width ||
      m.height !== original.height ||
      (p.tool === 'Inpaint' && (w !== m.width || h !== m.height)))
  )
    throw Error('mask')
  const buf = createCanvas(w, h),
    c = buf.getContext('2d'),
    box = placement(p, original.width, original.height)
  c.fillStyle = '#808080'
  c.fillRect(0, 0, w, h)
  c.drawImage(original, box.left, box.top, box.w, box.h)
  if (!m) return { original, upload: await buf.encode('png') }
  const matte = raster(m, p)
  if (
    !matte
      .getContext('2d')
      .getImageData(0, 0, w, h)
      .data.some((v, i) => i % 4 === 3 && v > 0)
  )
    throw Error('mask')
  c.globalCompositeOperation = 'destination-out'
  c.drawImage(matte, 0, 0)
  return { original, protectedArea: m.protect ? buf : undefined, upload: await buf.encode('png') }
}
export async function finish(raw: Buffer, j: Job, input?: Input) {
  const c = await decode(raw),
    ctx = c.getContext('2d'),
    p = j.settings
  if (input?.protectedArea) {
    if (c.width !== p.width || c.height !== p.height) throw Error('resolution')
    ctx.drawImage(input.protectedArea, 0, 0)
  }
  const data = p.format === 'png' ? await c.encode('png') : await c.encode(p.format, 94)
  const info = header(data)
  if (info.type !== (p.format === 'jpeg' ? 'jpg' : p.format)) throw Error('corrupt')
  return {
    data,
    ...(await analyze(c, p)),
    hash: hash(data),
    width: c.width,
    height: c.height,
    originalWidth: input?.original.width ?? c.width,
    originalHeight: input?.original.height ?? c.height
  }
}
export async function analyze(c: Canvas, p: Params) {
  const w = c.width,
    h = c.height,
    k = Math.min(320 / w, 180 / h, 1),
    thumb = createCanvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)))
  thumb.getContext('2d').drawImage(c, 0, 0, thumb.width, thumb.height)
  const sample = createCanvas(16, 16),
    dc = sample.getContext('2d')
  dc.drawImage(c, 0, 0, 16, 16)
  const bytes = dc.getImageData(0, 0, 16, 16).data
  const gray = Array.from({ length: 256 }, (_, i) =>
    Math.round((bytes[i * 4] * 3 + bytes[i * 4 + 1] * 6 + bytes[i * 4 + 2]) / 10)
  )
  const mean = gray.reduce((n, v) => n + v, 0) / gray.length,
    flags: string[] = []
  const visual = gray.map((v, i) => (i % 2 ? '' : Math.min(15, Math.round(v / 17)).toString(16))).join('')
  if (w < 512 || h < 288) flags.push('low')
  if (Math.abs(w / h - p.width / p.height) > 0.015) flags.push('aspect')
  if (!bytes.some((x, i) => i % 4 === 3 && x > 0)) flags.push('transparent')
  else if (Math.max(...gray) < 3) flags.push('black')
  else if (Math.min(...gray) > 252) flags.push('white')
  else if (Math.max(...gray) - Math.min(...gray) < 5) flags.push('flat')
  else if (gray.reduce((s, v, i) => s + Math.abs(v - (gray[i + 1] ?? mean)), 0) < 750) flags.push('soft')
  return { thumbnail: thumb.toDataURL('image/png'), flags, visual }
}
