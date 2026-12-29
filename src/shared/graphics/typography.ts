import { clusters } from '../titles/rich'
import { fontString, width, type Context } from '../titles/layout'
import { clamp, type Layer } from './model'
import { ease } from './animation'
export function parts(s: string, unit: Layer['unit']) {
  if (unit === 'Grapheme' || unit === 'Character') return clusters(s).map((c) => c.value)
  return unit === 'Word'
    ? (s.match(/\S+\s*|\s+/gu) ?? [])
    : unit === 'Phrase'
      ? s.split(/(?<=[,;:，])/u)
      : unit === 'Sentence'
        ? Array.from(new Intl.Segmenter('ko', { granularity: 'sentence' }).segment(s), (r) => r.segment)
        : s.split(unit === 'Paragraph' ? /\n\n/ : /\n/)
}
// Keep panel and typography aligned while a lower third is edited. Never override manual placement.
export function fitPanel(ctx: Context, d: import('./model').GraphicDocument) {
  const id = Number(d.templateId.slice(1))
  const panel = d.layers.find((l) => l.role === 'panel')
  if (
    !panel ||
    d.width < d.height ||
    !(id <= 10 || (id >= 101 && id <= 110)) ||
    d.layers.some((l) => l.locked || l.parent || l.overrides.some((k) => ['x', 'w'].includes(k)))
  )
    return d
  const scale = Math.min(d.width, d.height) / 1080
  const texts = d.layers.filter((l) => l.role === 'title' || l.role === 'detail')
  if (!texts.length) return d
  const need = Math.max(
    ...texts.map(
      (l) =>
        Math.max(
          ...l.text.split('\n').map((s) => width(ctx, fontString(l.font, l.weight, l.fontSize * scale), s))
        ) / d.width
    )
  )
  const extra = d.layers.some((l) => l.role === 'icon') ? 0.17 : 0
  const inset = (d.padding * scale) / d.width
  const w = clamp((need + inset * 2) / (1 - extra), 0.32, 0.8)
  const x = panel.x < 0.5 ? 0.08 + w / 2 : 0.92 - w / 2
  return {
    ...d,
    layers: d.layers.map((l) => {
      if (l.role === 'logo' || l.type === 'group' || l.overrides.includes('x')) return l
      if (texts.includes(l))
        return { ...l, x: x + (extra * w) / 2, w: Math.max(0.01, w * (1 - extra) - inset * 2) }
      const ratio = w / panel.w
      return { ...l, x: x + (l.x - panel.x) * ratio, w: l.w > 0.1 ? l.w * ratio : l.w }
    })
  }
}
export function fit(ctx: Context, l: Layer, w: number, h: number, s: number) {
  let size = l.fontSize * s
  const min = Math.min(size, 22 * s)
  while (true) {
    const font = fontString(l.font, l.weight, size)
    const lines: string[] = []
    for (const line of l.text.split('\n')) {
      let run = ''
      for (const word of parts(line, 'Word')) {
        if (run && width(ctx, font, run + word) > w) {
          lines.push(run)
          run = ''
        }
        if (width(ctx, font, word) > w) {
          for (const { value: g } of clusters(word)) {
            if (run && width(ctx, font, run + g) > w) {
              lines.push(run)
              run = ''
            }
            run += g
          }
        } else run += word
      }
      lines.push(run)
    }
    const leading = size * 1.24,
      overflow = lines.length * leading > h + 0.01 || lines.some((line) => width(ctx, font, line) > w + 0.1)
    if (!overflow || size <= min) return { size, font, lines, leading, overflow }
    size = Math.max(min, size * 0.89)
  }
}
export function overflow(ctx: Context, d: import('./model').GraphicDocument) {
  return d.layers.some(
    (l) =>
      l.visible &&
      l.type === 'text' &&
      fit(ctx, l, l.w * d.width, l.h * d.height, Math.min(d.width, d.height) / 1080).overflow
  )
}
export function write(
  ctx: Context,
  l: Layer,
  w: number,
  h: number,
  s: number,
  t: number,
  n: number,
  accent: string
) {
  const { size, font, lines, leading } = fit(ctx, l, w, h, s)
  ctx.font = font
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const effect = l.effect,
    unit = ['Staggered Words', 'Word Reveal'].includes(effect)
      ? 'Word'
      : ['Typewriter', 'Character Reveal'].includes(effect)
        ? 'Grapheme'
        : l.unit
  const chunks = lines.map((line) => parts(line, unit)),
    count = chunks.reduce((a, line) => a + line.length, 0)
  let i = 0
  for (const [j, line] of chunks.entries()) {
    const measured = line.map((str) => width(ctx, font, str)),
      length = measured.reduce((a, b) => a + b, 0)
    let x = l.align === 'left' ? 0 : l.align === 'center' ? (w - length) / 2 : w - length
    const y = h / 2 + (j - (lines.length - 1) / 2) * leading
    for (const [m, str] of line.entries()) {
      const u = clamp((t - (i / Math.max(1, count)) * 0.65) / 0.35),
        v = ease(u),
        delta = 1 - v,
        step = measured[m]
      ctx.save()
      if (effect === 'Typewriter') ctx.globalAlpha *= Number(t * count >= i + 1)
      else if (count > 1 && effect !== 'None') ctx.globalAlpha *= v
      ctx.translate(x + step / 2, y)
      if (effect === 'Staggered Words' || effect === 'Word Reveal' || effect === 'Character Reveal')
        ctx.translate(0, delta * size * 0.52)
      if (effect === 'Wave Text') ctx.translate(0, Math.sin(n * 0.17 + i * 0.6) * size * 0.18)
      if (effect === 'Tracking Expansion') ctx.translate(delta * size * (i - count / 2) * 0.28, 0)
      if (effect === 'Focus Text') ctx.filter = 'blur(' + delta * 10 * s + 'px)'
      if (effect === 'Highlight Sweep') {
        ctx.save()
        ctx.fillStyle = accent
        ctx.fillRect(-step / 2, size * 0.48, step * v, 4 * s)
        ctx.restore()
        ctx.scale(1 + 0.1 * Math.sin(u * Math.PI), 1 + 0.1 * Math.sin(u * Math.PI))
      }
      if (effect === 'Outline Reveal' || l.outline || l.strokeWidth > 0) {
        ctx.lineWidth = Math.max(1, s * l.strokeWidth)
        ctx.strokeText(str, -step / 2, 0)
      }
      if (effect === 'Outline Reveal') ctx.globalAlpha *= v
      if (!l.outline) ctx.fillText(str, -step / 2, 0)
      ctx.restore()
      x += step
      i++
    }
  }
}
