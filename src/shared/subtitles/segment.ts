import { clusters } from '../titles/rich'
import { width, fontString, type Context, type Size } from '../titles/layout'
import type { Face } from '../titles/model'
import { z } from 'zod'
export const settings = z
  .object({
    chars: z.int().min(2).max(500),
    lines: z.int().min(1).max(8),
    min: z.number().min(0.05).max(60),
    max: z.number().min(0.1).max(600),
    cps: z.number().min(1).max(100),
    pause: z.number().min(0).max(10),
    width: z.number().min(0.1).max(1),
    sentence: z.boolean(),
    punctuation: z.boolean(),
    paragraph: z.boolean()
  })
  .refine((v) => v.min <= v.max)
export type Settings = z.infer<typeof settings>
export const profiles = ['YouTube Standard', 'Documentary', 'Educational', 'News', 'Shorts', 'Custom']
export function profile(i = 0): Settings {
  return {
    chars: [22, 25, 21, 20, 12, 24][i],
    lines: 2,
    min: i === 1 ? 1.5 : i === 4 ? 0.65 : 1.2,
    max: i === 1 ? 7 : i === 4 ? 3 : 6,
    cps: i === 4 ? 14 : 12,
    pause: 0.15,
    width: i === 4 ? 0.8 : 0.84,
    sentence: true,
    punctuation: true,
    paragraph: true
  }
}
export function measure(ctx: Context, f: Face, size: Size, options: Settings) {
  const k = Math.min(size.width, size.height) / 1080,
    d = f.design,
    font = fontString(f.font, d.weight, f.size * k, d.italic)
  const max = Math.max(
    1,
    size.width *
      Math.min(
        options.width,
        d.box.w,
        1 - 2 * (size.height > size.width ? d.box.portraitMargin : d.box.margin)
      ) -
      2 * d.box.pad * k
  )
  return (s: string) => (width(ctx, font, s) + (d.tracking + (s.trim() ? 0 : d.spacing)) * k) / max
}
const protectedUnit =
  /(?:월급\s*)?(?:[₩$€£]?\d[\d,.]*\s*[조억만천]\s*)+원?|(?:\d{4}년\s*\d+월|RX\s+9070\s+XT|AI\s+반도체|정보처리기사|전기기능사|TOP\s*\d+|BARA\s+STUDIO|인공지능\s+산업|산업안전기사)|\d[\d,]*(?:\.\d+)?(?:%|년|위|개월|원|달러|명|시|개)?|[a-z]+(?:['’-][a-z]+)*/giu
const end = /[.!?。！？…][”’"')\]]*$/u
export type Part = { text: string; breaks: number[]; warning: boolean }
export function segment(script: string, o: Settings, ratio: (g: string) => number = () => 1 / o.chars) {
  const chunks: Part[] = []
  if (!script.trim() || script.length > 1000000) throw Error('script')
  let text = '',
    breaks: number[] = [],
    warning = false
  const flush = () => {
    if (text.trim()) chunks.push({ text, breaks, warning })
    else if (chunks.length) chunks.at(-1)!.text += text
    text = ''
    breaks = []
    warning = false
  }
  const paragraphs = o.paragraph ? (script.match(/[^\n]*\n|[^\n]+$/g) ?? []) : [script]
  for (const p of paragraphs) {
    const held = new Set<number>()
    for (const m of p.matchAll(protectedUnit))
      for (let k = m.index + 1; k < m.index + m[0].length; k++) held.add(k)
    const cells = clusters(p).map((g) => ({ ...g, w: g.value === '\n' ? 0 : ratio(g.value) }))
    const index = (i: number) => cells[i]?.index ?? p.length
    let left = 0
    while (left < cells.length) {
      let right = left,
        used = 0,
        forced = false
      for (; right < cells.length; right++) {
        const g = cells[right]
        if (right > left && (right - left >= o.chars || used + g.w > 1.001) && g.value.trim()) break
        used += g.w
        if (
          (g.value === '\n' && o.paragraph) ||
          (o.sentence &&
            end.test(g.value) &&
            !held.has(index(right + 1)) &&
            (!cells[right + 1] || /[\s”’"')\]]/.test(cells[right + 1].value)))
        ) {
          right++
          while (right < cells.length && /[\s”’"')\]]/.test(cells[right].value)) right++
          forced = true
          break
        }
      }
      if (right === left) right++
      let stop = right
      if (!forced && right < cells.length) {
        let best = -Infinity
        const remain = cells.length - left
        const target = remain <= 2 * o.chars ? remain / 2 : o.chars * 0.92
        for (let i = left + 1; i <= right; i++) {
          const a = cells[i - 1].value,
            b = cells[i]?.value ?? ''
          const next = p.slice(index(i), index(i) + 10)
          let score = -Math.abs(i - left - target) * 2
          if (/\s/u.test(a)) score += 64
          if (/\s/u.test(b)) score -= 35
          if (o.punctuation && /[,，:;、]\s*$/.test(p.slice(Math.max(0, index(i) - 2), index(i)))) score += 40
          if (/^(은|는|을|를|이|가|도|에|에서|으로|와|과|수|것|등|때|줄|바|한테)(?:\s|$)/.test(next))
            score -= 58
          if (/[([“‘]/.test(a) || /[)\]”’!?,.]/.test(b)) score -= 60
          if (held.has(index(i))) score -= 200
          if (i - left < 3 || cells.length - i < 3) score -= 24
          if (score > best) {
            stop = i
            best = score
          }
        }
      }
      if (held.has(index(stop)) || cells[left].w > 1) warning = true
      const line = p.slice(index(left), index(stop))
      if (text && text.trim() && line.trim()) breaks.push(text.length)
      text += line
      if (forced || breaks.length + 1 >= o.lines) flush()
      left = stop
    }
    if (o.paragraph && text.trim()) flush()
  }
  flush()
  if (chunks.length > 10000 || chunks.map((p) => p.text).join('') !== script) throw Error('content')
  return chunks
}
export function wrapped(part: Part) {
  let s = part.text
  for (const i of [...part.breaks].reverse()) s = s.slice(0, i) + '\n' + s.slice(i)
  return s
}
