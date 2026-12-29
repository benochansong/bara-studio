import type { Face, RunStyle } from './model'
import { clusters, atRun } from './rich'
import type { Glyph } from './motion'
import { clamp } from '../transitions/range'
export type Size = { width: number; height: number }
export type Context = CanvasRenderingContext2D
export type Letter = Glyph & {
  font: string
  size: number
  style: RunStyle
  x: number
  y: number
  w: number
  space: boolean
}
export const fontString = (family: string, weight: number, size: number, italic = false) =>
  (italic ? 'italic ' : '') +
  weight +
  ' ' +
  Math.max(0.1, size).toFixed(3) +
  'px "' +
  family.replace(/["\\;,{}]/g, '') +
  '", "Malgun Gothic", "Segoe UI Emoji", sans-serif'
const metrics = new Map<string, number>()
export function resetLayout() {
  metrics.clear()
  store = new WeakMap()
  generation++
}
export let generation = 0
export function width(ctx: Context, font: string, value: string) {
  const key = font + '\n' + value
  let size = metrics.get(key)
  if (size === undefined) {
    ctx.font = font
    size = ctx.measureText(value).width
    if (metrics.size >= 16000) metrics.delete(metrics.keys().next().value!)
    metrics.set(key, size)
  }
  return size
}
export type Rect = { x: number; y: number; w: number; h: number }
export type Layout = {
  letters: Letter[]
  box: Rect
  body: Rect
  bounds: Rect
  size: number
  scale: number
  top: number
  bottom: number
  badge: number
  portrait: boolean
  overflow: boolean
  lines: number
  rtl: boolean
}
let store = new WeakMap<Face, { key: string; layout: Layout }>()
export function layout(ctx: Context, f: Face, s: Size): Layout {
  const key = s.width + 'x' + s.height,
    cached = store.get(f)
  if (cached?.key === key) return cached.layout
  const d = f.design,
    b = d.box,
    g = d.graphic,
    W = s.width,
    H = s.height,
    portrait = W < H
  const m = portrait ? b.portraitMargin : b.margin,
    scale = b.responsive ? Math.min(W, H) / 1080 : 1
  const w = Math.max(1, Math.min(W * b.w, W * (1 - 2 * m))),
    available = H * (1 - 2 * m)
  const pad = Math.min(w * 0.22, b.pad * scale),
    badge = g.kind === 'ranking' || g.image || g.icon ? Math.min(162 * scale, w * 0.22) : 0
  const top = (portrait && badge ? badge : 0) + (g.subtitle || g.previous ? 48 * scale : 0)
  const bottom =
    (g.description || g.company || g.location || g.date ? 50 * scale : 0) +
    (g.value || d.counter ? 96 * scale : 0)
  const limit = Math.max(1, w - pad * 2 - (portrait ? 0 : badge))
  const cap = Math.min(available, H * (b.mode === 'fixed' ? b.h : Math.max(b.h, portrait ? 0.68 : 0.55)))
  const rtl =
    d.direction === 'rtl' ||
    (d.direction === 'auto' && /^[\s\d\p{P}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(f.value))
  const parts = clusters(f.value.replace(/\r/g, '')).map((v) => ({ ...v, style: atRun(d.runs, v.index) }))
  const compose = (size: number) => {
    const lines: { list: Letter[]; width: number; h: number; para: boolean; indent: number }[] = []
    let para = 0,
      word = 0,
      wasSpace = true
    const row = (para: boolean) => {
      const indent = para ? d.indent * scale : 0
      const l = { width: indent, h: size * d.sy, para, list: [] as Letter[], indent }
      lines.push(l)
      return l
    }
    let line = row(true)
    let excess = false
    const all = parts.map(({ value, index, style }) => {
      const space = /\s/u.test(value)
      const small = d.caps === 'small' && value !== value.toUpperCase()
      if (d.caps !== 'none') value = value.toUpperCase()
      const sz = ((size * (style.size ?? f.size)) / Math.max(1, f.size)) * (small ? 0.74 : 1)
      const font = fontString(style.font ?? f.font, style.weight ?? d.weight, sz, style.italic ?? d.italic)
      const w = Math.max(
        0.1,
        (d.writing === 'vertical' ? sz : width(ctx, font, value) * d.sx) +
          (space ? d.spacing : 0) * scale +
          d.tracking * scale
      )
      return { index, value, style, size: sz, font, w, space }
    })
    for (const [idx, v] of all.entries()) {
      if (v.value === '\n') {
        para++
        line = row(true)
        wasSpace = true
        continue
      }
      if (wasSpace && !v.space) {
        word++
        let next = v.w
        if (b.wrap && line.list.length) {
          for (let k = idx + 1; k < all.length && !all[k].space && next < limit; k++) next += all[k].w
          if (next <= limit && line.width + next > limit) line = row(false)
        }
      }
      if (line.list.length && (d.writing === 'vertical' || (b.wrap && line.width + v.w > limit + 0.1))) {
        line = row(false)
        if (v.space) continue
      }
      wasSpace = v.space
      if (lines.length > b.maxLines) {
        excess = true
        break
      }
      line.list.push({
        ...v,
        x: 0,
        y: 0,
        order: 0,
        line: lines.length - 1,
        paragraph: para,
        word: Math.max(0, word - 1)
      })
      line.width += v.w
      line.h = Math.max(line.h, v.size * d.sy)
    }
    const max = Math.max(0, ...lines.map((v) => v.width))
    const h = lines.reduce((n, l, i) => n + l.h * d.leading + (i && l.para ? scale * d.paragraph : 0), 0)
    return {
      lines,
      h,
      max,
      size,
      overflow: excess || max > limit + 0.1 || h + pad * 2 + top + bottom > cap + 0.1
    }
  }
  const min = Math.min(f.size, b.min) * scale,
    max = Math.min(f.size, Math.max(b.max, b.min)) * scale
  let out = compose(max)
  if (b.fit && out.overflow) {
    let lo = min,
      hi = max
    out = compose(lo)
    if (!out.overflow)
      for (let i = 0; i < 9; i++) {
        const mid = (lo + hi) / 2,
          r = compose(mid)
        if (r.overflow) hi = mid
        else {
          lo = mid
          out = r
        }
      }
  }
  const { lines, h, size, overflow } = out
  const bw = b.mode === 'autoWidth' ? Math.min(w, out.max + pad * 2 + (portrait ? 0 : badge)) : w
  const bh = b.mode === 'fixed' ? cap : Math.min(available, Math.max(size, h) + pad * 2 + top + bottom)
  const x = clamp(b.x * W - bw / 2, m * W, W * (1 - m) - bw),
    y = clamp(b.y * H - bh / 2, m * H, H * (1 - m) - bh)
  const body = {
    x: x + pad + (portrait ? 0 : badge),
    y: y + top + pad,
    w: bw - pad * 2 - (portrait ? 0 : badge),
    h: bh - top - bottom - 2 * pad
  }
  const letters: Letter[] = []
  let cursor = body.y + (body.h - h) * (d.vertical === 'middle' ? 0.5 : d.vertical === 'bottom' ? 1 : 0)
  const first = cursor
  for (const [i, l] of lines.entries()) {
    if (i && l.para) cursor += scale * d.paragraph
    let left =
      body.x + l.indent + (d.align === 'center' ? 0.5 : d.align === 'right' ? 1 : 0) * (body.w - l.width)
    const gap =
      d.align === 'justify' && i < lines.length - 1 && !lines[i + 1].para
        ? (body.w - l.width) / Math.max(1, l.list.filter((v) => v.space).length)
        : 0
    const logical = l.list
    // Keep Latin numbers readable inside right-to-left paragraphs.
    const groups: Letter[][] = []
    let dir = rtl
    for (const g of logical) {
      const next = g.space ? dir : /[\p{Script=Hebrew}\p{Script=Arabic}]/u.test(g.value)
      if (next !== dir || !groups.length) groups.push([])
      dir = next
      groups.at(-1)!.push(g)
    }
    const order = (rtl ? groups.reverse() : groups).flatMap((a) =>
      /[\p{Script=Hebrew}\p{Script=Arabic}]/u.test(a[0].value) ? a.reverse() : a
    )
    for (const g of order) {
      g.x = left + g.w / 2
      g.y = cursor + (l.h * d.leading) / 2 - (g.style.shift ?? d.shift) * scale
      left += g.w + (g.space ? gap : 0)
    }
    for (const v of logical) {
      v.order = letters.length
      letters.push(v)
    }
    cursor += l.h * d.leading
  }
  let left = body.x,
    right = body.x + out.max
  if (letters.length) {
    left = Math.min(...letters.map((v) => v.x - v.w / 2))
    right = Math.max(...letters.map((v) => v.x + v.w / 2))
  }
  const result = {
    letters,
    box: { x, y, w: bw, h: bh },
    body,
    bounds: { x: left, y: first, w: right - left, h },
    size,
    scale,
    top,
    bottom,
    badge,
    portrait,
    overflow,
    lines: lines.length,
    rtl
  }
  store.set(f, { key, layout: result })
  return result
}
