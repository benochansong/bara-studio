import { GlobalFonts, type SKRSContext2D as C, type Image } from '@napi-rs/canvas'
import { parts } from '../../shared/graphics/typography'
import type { L } from '../../shared/thumbnail/model'
export const families = () => GlobalFonts.families.map((f) => f.family)
export const fonts = new Set(families())
export function layout(c: C, l: L, w: number, h: number) {
  const font = fonts.has(l.font) ? l.font : fonts.has('Malgun Gothic') ? 'Malgun Gothic' : 'Noto Sans KR'
  const split = l.text.split('\n').map((s) => parts(s, 'Word'))
  const fit = (size: number) => {
    c.font = l.weight + ' ' + size + 'px "' + font + '", "Malgun Gothic", "Noto Sans KR", sans-serif'
    c.letterSpacing = Math.max(-0.18 * size, l.spacing) + 'px'
    const width = (str: string) => c.measureText(str).width
    const lines: string[] = []
    for (const words of split) {
      let line = ''
      for (const word of words) {
        if (l.wrap && line && width((line + word).trimEnd()) > w) {
          lines.push(line.trimEnd())
          line = ''
        }
        if (l.wrap && width(word.trimEnd()) > w) {
          for (const char of parts(word, 'Grapheme')) {
            if (line && width(line + char) > w) {
              lines.push(line)
              line = ''
            }
            line += char
          }
        } else line += word
      }
      lines.push(line.trimEnd())
    }
    return {
      size,
      lines,
      fits: lines.length * size * l.leading <= h && lines.every((line) => width(line) <= w + 0.01)
    }
  }
  let a = 4,
    b = l.fontSize
  if (l.autoFit)
    while (a + 1 <= b) {
      const mid = Math.ceil((a + b) / 2)
      if (fit(mid).fits) a = mid
      else b = mid - 1
    }
  return fit(l.autoFit ? a : b)
}
export function type(c: C, l: L, w: number, h: number, image?: Image) {
  const r = layout(c, l, w, h),
    { lines, size } = r,
    e = l.textStyle,
    step = l.leading * size
  const y = (h - lines.length * step) * (l.vertical === 'top' ? 0 : l.vertical === 'bottom' ? 1 : 0.5)
  c.lineJoin = 'round'
  c.textBaseline = 'alphabetic'
  if (l.skew || e === 'Isometric' || e === 'Perspective') {
    const a = Math.tan(((l.skew || -12) * Math.PI) / 180)
    c.translate(w / 2, h / 2)
    c.transform(1, e === 'Isometric' ? -0.11 : 0, a, 1, 0, 0)
    c.translate(-w / 2, -h / 2)
  }
  const colors: Record<string, string[]> = {
    Gradient: [l.fill, l.gradient || l.accent],
    Metal: ['#fbffff', '#7e91a2', '#ffffff', '#4e5f77', '#cfeaff'],
    Gold: ['#fffac7', '#fcaa20', '#fff9b9', '#e09109'],
    Fire: ['#fff59d', '#ff9d00', '#e93019'],
    Ice: ['#ffffff', '#98faff', '#2899ff'],
    Bevel: ['#ffffff', l.fill, l.fill, l.shade],
    Emboss: [l.shade, l.fill, '#ffffff'],
    'Inner shade': [l.shade, l.fill, l.fill]
  }
  for (const [i, line] of lines.entries()) {
    if (!line) continue
    const metrics = c.measureText(line),
      width = metrics.width,
      x = (w - width) * (l.align === 'left' ? 0 : l.align === 'right' ? 1 : 0.5),
      center = y + step * (i + 0.5)
    const baseline = center + (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2
    const rect = (ink: string, offset: number, height: number) => {
      c.fillStyle = ink
      c.fillRect(x - 0.035 * size, center + offset * size, width + 0.07 * size, size * height)
    }
    if (['Box', 'Ribbon', 'Label'].includes(e)) rect(l.shade, -0.5, 1)
    if (e === 'Ribbon') rect(l.accent, 0.41, 0.07)
    if (e === 'Marker' || e === 'Underline')
      rect(l.accent, e === 'Marker' ? 0.09 : 0.46, e === 'Marker' ? 0.34 : 0.06)
    c.save()
    const depth =
        l.depth ||
        (['Extrude', 'Isometric', 'Depth', 'Perspective', 'Long shadow', 'Layers', 'Float'].includes(e)
          ? Math.ceil(size * 0.082)
          : 0),
      angle = (l.direction * Math.PI) / 180
    if (depth) {
      c.fillStyle = ['Long shadow', 'Float'].includes(e) ? l.shade : l.side
      for (let j = depth; j > 0; j -= e === 'Float' ? depth : e === 'Layers' ? 5 : 1)
        c.fillText(line, x + j * Math.cos(angle), baseline + j * Math.sin(angle))
    }
    if (['Neon', 'Glow', 'Shadow', 'Highlight'].includes(e)) {
      c.shadowBlur = size * 0.135
      c.shadowColor = e === 'Shadow' ? l.shade : l.glowColor
      if (e === 'Shadow') {
        c.shadowOffsetX = l.shiftX
        c.shadowOffsetY = l.shiftY
      }
    }
    const stroke = (ink: string, n: number) => {
      if (n > 0) {
        c.strokeStyle = ink
        c.lineWidth = n
        c.strokeText(line, x, baseline)
      }
    }
    if (e === 'Triple') stroke(l.ink2, size * 0.205)
    if (['Double', 'Triple'].includes(e)) stroke(l.accent, size * 0.155)
    stroke(
      l.stroke,
      l.strokeWidth || (['Stroke', 'Double', 'Triple', 'Cutout'].includes(e) ? size * 0.087 : 0)
    )
    const stops = colors[e]
    if (stops) {
      const g = c.createLinearGradient(0, center - size * 0.48, 0, center + size * 0.48)
      stops.forEach((v, j) => g.addColorStop(j / (stops.length - 1), v))
      c.fillStyle = g
    } else if (e === 'Image' && image) c.fillStyle = c.createPattern(image, 'repeat') || l.fill
    else c.fillStyle = e === 'Highlight' ? l.accent : l.fill
    const tx = c.fillStyle
    const paint = (s: string, at: number, high: boolean) => {
      c.fillStyle = high ? l.accent : tx
      if (l.weight >= 800 && size > 18) {
        c.lineWidth = size * 0.024
        c.strokeStyle = c.fillStyle
        c.strokeText(s, at, baseline)
      }
      c.fillText(s, at, baseline)
    }
    if (l.highlight && line.includes(l.highlight)) {
      let prev = ''
      for (const [j, seg] of line.split(l.highlight).entries()) {
        if (j) {
          paint(l.highlight, x + c.measureText(prev).width, true)
          prev += l.highlight
        }
        if (seg) paint(seg, x + c.measureText(prev).width, false)
        prev += seg
      }
    } else paint(line, x, false)
    c.restore()
  }
  return r
}
