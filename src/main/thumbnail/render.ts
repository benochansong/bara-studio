import { createCanvas, loadImage, type Canvas, type Image, type SKRSContext2D as C } from '@napi-rs/canvas'
import { paths, trace, linear } from '../../shared/graphics/vector'
import type { Doc, L, Quality, Finding } from '../../shared/thumbnail/model'
import { facts, numbers, rank } from '../../shared/thumbnail/catalog'
import { pattern } from './patterns'
import { fonts, type as paintType } from './type'
import { channel, mask, grade } from './pixels'
export type Media = Map<string, Buffer>
const cache = new Map<Buffer, Image>()
export function release() {
  cache.clear()
}
export async function decode(data: Buffer) {
  const hit = cache.get(data)
  if (hit) {
    cache.delete(data)
    cache.set(data, hit)
    return hit
  }
  const v = await loadImage(data)
  if (!v.width || !v.height || v.width * v.height > 40000000) throw Error('size')
  cache.set(data, v)
  let n = Array.from(cache.values()).reduce((n, a) => n + a.width * a.height, 0)
  for (const [k, a] of cache) {
    if (n <= 34000000 && cache.size <= 32) break
    n -= a.width * a.height
    cache.delete(k)
  }
  return v
}
const rad = Math.PI / 180
function drawPhoto(c: C, v: Image, l: L, w: number, h: number) {
  const { crop, fit, focus } = l
  const sw = v.width * crop.w,
    sh = v.height * crop.h,
    scale = fit === 'contain' ? Math.min(w / sw, h / sh) : Math.max(w / sw, h / sh)
  const a = fit === 'stretch' ? w : sw * scale,
    b = fit === 'stretch' ? h : sh * scale
  c.imageSmoothingEnabled = true
  c.imageSmoothingQuality = 'high'
  c.drawImage(v, crop.x * v.width, crop.y * v.height, sw, sh, (w - a) * focus.x, (h - b) * focus.y, a, b)
}
function vector(c: C, l: L, w: number, h: number, s: number) {
  if (l.pattern === 'Technician') {
    pattern(c, l, w, h)
    return
  }
  const contours = paths(l, w, h, l.radius * s).map((path) => path.map((p) => ({ x: p.x * w, y: p.y * h })))
  trace(c as unknown as CanvasRenderingContext2D, contours)
  c.lineJoin = l.join
  c.lineCap = l.cap
  c.lineWidth = Math.max(0.1, l.strokeWidth * s)
  c.setLineDash(l.dash.map((x) => s * x))
  c.fillStyle = l.fill
  c.strokeStyle = l.stroke
  if (l.gradient) {
    const g = c.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, l.fill)
    g.addColorStop(1, l.gradient)
    c.fillStyle = g
  }
  if (!l.outline && !linear(l.shape) && l.type !== 'line' && l.type !== 'icon') c.fill()
  if (l.strokeWidth || l.outline || linear(l.shape) || l.type === 'icon') {
    if (!l.strokeWidth) c.lineWidth = Math.max(1, s * 6)
    c.stroke()
  }
  if (l.pattern !== 'None') {
    c.save()
    c.clip()
    pattern(c, l, w, h)
    c.restore()
  }
}
const lum = (r: number, g: number, b: number) =>
  0.2126 * (r / 255) ** 2.2 + 0.7152 * (g / 255) ** 2.2 + 0.0722 * (b / 255) ** 2.2
function contrast(c: C, l: L, W: number, H: number) {
  const x = Math.max(0, Math.floor(W * (l.x - l.w / 2))),
    y = Math.max(0, Math.floor(H * (l.y - l.h / 2)))
  if (x >= W || y >= H) return 1
  const w = Math.max(1, Math.min(W - x, Math.ceil(W * l.w))),
    h = Math.max(1, Math.min(H - y, Math.ceil(H * l.h)))
  const bytes = c.getImageData(x, y, w, h).data
  let n = 0,
    sum = 0
  for (let p = 0; p < bytes.length; p += 4 * Math.max(1, Math.floor((w * h) / 200))) {
    sum += lum(bytes[p], bytes[p + 1], bytes[p + 2])
    n++
  }
  const bg = sum / n
  return Math.min(
    ...[l.fill, ...(l.highlight && l.text.includes(l.highlight) ? [l.accent] : [])].map((ink) => {
      const fg = lum(channel(ink, 0), channel(ink, 1), channel(ink, 2))
      return Math.round((10 * (Math.max(bg, fg) + 0.05)) / (Math.min(bg, fg) + 0.05)) / 10
    })
  )
}
function silhouette(c: C, a: Canvas, r: number, color: string) {
  const tint = createCanvas(a.width, a.height),
    g = tint.getContext('2d')
  g.drawImage(a, 0, 0)
  g.globalCompositeOperation = 'source-in'
  g.fillStyle = color
  g.fillRect(0, 0, a.width, a.height)
  for (let i = 0; i < 28; i++)
    c.drawImage(tint, Math.cos((i * Math.PI) / 14) * r, Math.sin((i * Math.PI) / 14) * r)
}
const overlap = (a: L, b: L) =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 0.003 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 - 0.003
export async function render(
  d: Doc,
  media: Media,
  width = d.width,
  only?: string,
  maskOnly = false,
  background = d.background
) {
  const s = width / d.width,
    W = width,
    H = Math.max(1, Math.round(d.height * s))
  if (W * H > 34000000 || W > 8192 || H > 8192) throw Error('size')
  const canvas = createCanvas(W, H),
    root = canvas.getContext('2d'),
    findings: Finding[] = [],
    text: Quality['text'] = []
  const flag = (code: string, l?: L, level: Finding['level'] = 'Warning', value?: number) =>
    findings.push({ code, level, layer: l?.id, value })
  if (background && !only) {
    root.fillStyle = background
    root.fillRect(0, 0, W, H)
  }
  let budget = 0,
    maskResult: Canvas | undefined
  const drawn: L[] = []
  const target = d.layers.find((l) => l.id === only)
  const parents = new Set<string>()
  for (let p = target?.parent; p && !parents.has(p); p = d.layers.find((l) => l.id === p)?.parent)
    parents.add(p)
  async function stack(ctx: C, parent?: string, include = !only) {
    let prior: Canvas | undefined
    const list = d.layers.filter((l) => l.parent === parent)
    for (const [j, l] of list.entries()) {
      if ((!include && l.id !== only && !parents.has(l.id)) || (!l.visible && l.id !== only)) continue
      drawn.push(l)
      const group = l.type === 'group',
        w = group ? W : Math.max(1, Math.round(l.w * W)),
        h = group ? H : Math.max(1, Math.round(l.h * H))
      budget += w * h
      if (w * h > 36000000 || Math.max(w, h) > 16384 || budget > 420000000) throw Error('size')
      const layer = createCanvas(w, h),
        c = layer.getContext('2d')
      const v = l.asset && media.get(l.asset),
        img = v ? await decode(v) : undefined
      if (
        !group &&
        (l.x - (l.w * l.scale) / 2 < -0.001 ||
          l.x + (l.w * l.scale) / 2 > 1.001 ||
          l.y - (l.h * l.scale) / 2 < -0.001 ||
          l.y + (l.h * l.scale) / 2 > 1.001)
      )
        flag('edge', l)
      if (group) await stack(c, l.id, include || l.id === only)
      else if (l.type === 'image') {
        if (!img) flag('missing', l, 'Error')
        else {
          drawPhoto(c, img, l, w, h)
          if (
            Math.max((d.width * l.w) / (img.width * l.crop.w), (d.height * l.h) / (img.height * l.crop.h)) >
            1.55
          )
            flag('resolution', l)
        }
      } else if (l.type === 'text') {
        if (!fonts.has(l.font)) flag('font', l)
        if (l.textStyle === 'Image' && !img) flag('missing', l, 'Error')
        c.scale(s, s)
        const r = paintType(c, l, l.w * d.width, l.h * d.height, img)
        if (!r.fits) flag('clip', l)
        if (!l.text.trim() || l.text.includes('�')) flag('glyph', l)
        const ratio = contrast(ctx, l, W, H)
        if (ratio < 3) flag('contrast', l, 'Warning', ratio)
        const weak = [640, 480, 320, 240, 160].filter((size) => (size * r.size * l.scale) / d.width < 10)
        if (weak.includes(320)) flag('small', l, 'Warning', r.size)
        text.push({ id: l.id, lines: r.lines, size: r.size, contrast: ratio, weak })
        if (drawn.some((a) => a !== l && a.type === 'text' && overlap(a, l))) flag('overlap', l)
        const available = numbers(facts(d.source))
        if (numbers(l.text).some((n) => !available.includes(n) && n !== rank(d.source)))
          flag('claim', l, 'Requires Review')
        if (/보장|무조건|반드시|guarantee/i.test(l.text)) flag('verify', l, 'Requires Review')
        if (d.source.hideWinner && d.source.ranking[0] && l.text.includes(d.source.ranking[0]))
          flag('winner', l, 'Requires Review')
      } else vector(c, l, w, h, s)
      grade(layer, l)
      mask(layer, l, s)
      if (maskOnly && l.id === only) {
        maskResult = layer
        continue
      }
      const clip = l.clipBelow || list[j + 1]?.clipBelow
      const out = clip ? createCanvas(W, H) : undefined,
        g = out?.getContext('2d') ?? ctx
      g.save()
      g.globalAlpha = l.opacity
      if (!out) g.globalCompositeOperation = l.mode
      g.translate(l.x * W, l.y * H)
      g.rotate(l.rotation * rad)
      g.scale(l.scale * (group ? l.w : 1), l.scale * (group ? l.h : 1))
      g.translate(-w * l.anchor.x, -h * l.anchor.y)
      if (l.blur) g.filter = 'blur(' + Math.min(128, l.blur * s) + 'px)'
      if (l.glow || l.shadow) {
        g.shadowBlur = Math.min(256, (l.glow || l.shadow) * s)
        g.shadowColor = l.glow ? l.glowColor : l.shade
        if (!l.glow) {
          g.shadowOffsetX = l.shiftX * s
          g.shadowOffsetY = l.shiftY * s
        }
      }
      if (l.type === 'image' || group || l.pattern === 'Technician') {
        if (l.outline2) silhouette(g, layer, (l.strokeWidth + l.outline2) * s, l.ink2)
        if (l.strokeWidth) silhouette(g, layer, l.strokeWidth * s, l.stroke)
      }
      g.drawImage(layer, 0, 0)
      g.restore()
      if (out) {
        if (l.clipBelow && prior) {
          g.globalCompositeOperation = 'destination-in'
          g.drawImage(prior, 0, 0)
        }
        ctx.save()
        ctx.globalCompositeOperation = l.mode
        ctx.drawImage(out, 0, 0)
        ctx.restore()
      }
      prior = out
    }
  }
  await stack(root)
  if (!drawn.length || !drawn.some((l) => l.type !== 'group' && l.opacity > 0))
    flag('empty', undefined, 'Error')
  if (
    !only &&
    !d.source.title &&
    !d.layers.some((l) => l.type === 'image' || (l.type === 'text' && l.text.trim()))
  )
    flag('verify', undefined, 'Requires Review')
  if (!d.source.rights && drawn.some((l) => l.asset)) flag('rights', undefined, 'Requires Review')
  if (d.source.ranking.length && Number(rank(d.source)) !== d.source.ranking.length)
    flag('rank', undefined, 'Requires Review')
  if (!d.source.references.length && d.source.numbers.length) flag('source', undefined, 'Requires Review')
  for (const a of drawn.filter((l) => l.role === 'Subject' && l.bounds)) {
    const b = a.bounds!
    if (
      drawn.some(
        (l) =>
          l.type === 'text' &&
          overlap(l, {
            ...a,
            x: a.x + (b.x + b.w / 2 - 0.5) * a.w,
            y: a.y + (b.y + b.h / 2 - 0.5) * a.h,
            w: a.w * b.w,
            h: a.h * b.h
          })
      )
    )
      flag('subject', a)
  }
  const lose = (keys: string) =>
    Math.max(0, 100 - findings.filter((f) => keys.split(' ').includes(f.code)).length * 23)
  const scores = [
    text.length ? lose('clip font glyph small overlap') : 0,
    lose('missing resolution subject'),
    lose('contrast'),
    Math.max(0, lose('edge overlap') - Math.max(0, drawn.length - 20) * 3),
    d.source.title ? lose('claim winner rank verify source') : 0,
    drawn.some((l) => l.type === 'text' && l.font === d.brand.font) ? 100 : 50
  ]
  const quality: Quality = {
    status:
      (['Error', 'Requires Review', 'Warning', 'Information'] as const).find((k) =>
        findings.some((f) => f.level === k)
      ) || 'Passed',
    scores,
    score: Math.round(
      scores.reduce((n, v, i) => n + v * d.weights[i], 0) / d.weights.reduce((a, b) => a + b)
    ),
    findings,
    notChecked: [
      'Face',
      'Spelling',
      'Semantic accuracy',
      'Licensing',
      'Glyph coverage',
      'Compression artifacts'
    ],
    text
  }
  return { canvas: maskResult ?? canvas, quality }
}
