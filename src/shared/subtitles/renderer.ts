import type { FrameRate, ProjectSettings } from '../project'
import { clamp } from '../transitions/timing'
import { decorations, type Decorate, type Decoration } from '../titles/paint'
import { ease } from '../titles/numbers'
import { cutRuns } from '../titles/rich'
import { titleClip } from '../titles/plan'
import type { Title } from '../titles/model'
import { convert, preset } from './styles'
import { matches } from './keywords'
import { seconds } from './timing'
import { indexOfCues, type Book, type Track, type Cue, type Word, type Highlight } from './model'
export const outputTracks = (book: Book) => book.tracks.filter((t) => t.export)
export function visibleTracks(book: Book) {
  const solo = book.tracks.some((t) => t.solo && t.enabled)
  return book.tracks.filter((t) => t.enabled && t.visible && (!solo || t.solo))
}
function find(words: Word[], time: number) {
  let l = 0,
    h = words.length
  while (l < h) {
    const m = (l + h) >>> 1
    if (words[m].startTime <= time) l = m + 1
    else h = m
  }
  return l - 1
}
function brush(
  c: Cue,
  h: Highlight,
  b: Book,
  r: FrameRate,
  words: Word[],
  text: string,
  first: number
): Decorate {
  const keywords = c.keywords || h.mode === 'keyword' ? matches(text, b.dictionary) : []
  const dict = b.dictionary
  return (l, n) => {
    const time = seconds(c.startFrame + n, r) + h.offset
    const curr = find(words, time)
    const current = curr >= 0 && time < words[curr].endTime ? curr : -1
    const group = (i: number) => Math.floor(i / 3)
    const parts = l.letters.map((g) => {
      const a = g.index + first
      const i = words.findIndex((w) => w.characterStart <= a && w.characterEnd > a)
      return { i, g }
    })
    const lineStarts = new Map<number, { a: number; b: number }>(),
      extents = new Map<number, { x: number; y: number }>()
    for (const { i, g } of parts)
      if (i >= 0) {
        const a = lineStarts.get(g.line),
          w = words[i]
        lineStarts.set(g.line, {
          a: Math.min(a?.a ?? Infinity, w.startTime),
          b: Math.max(a?.b ?? 0, w.endTime)
        })
        const v = extents.get(i)
        extents.set(i, {
          x: Math.min(v?.x ?? Infinity, g.x - g.w / 2),
          y: Math.max(v?.y ?? -Infinity, g.x + g.w / 2)
        })
      }
    return (g) => {
      const i = parts[g.order].i,
        w = words[i]
      const manual = g.style
      const key = keywords.some((m) => m.start <= g.index && m.end > g.index)
      const mark: Decoration = {}
      const at = g.index + first
      const inRange = at >= h.start && at < h.end
      const on =
        h.mode === 'range'
          ? inRange
          : h.mode === 'phrase'
            ? current >= 0 && i >= 0 && group(i) === group(current)
            : h.mode === 'previous'
              ? !!w && time >= w.endTime
              : h.mode === 'upcoming'
                ? !!w && time < w.startTime
                : h.mode === 'keyword' || h.mode === 'off'
                  ? false
                  : i >= 0 && current === i
      if (h.mode === 'word' && w && !on) mark.alpha = 0
      const base = w ? clamp((time - w.startTime) / Math.max(0.000001, w.endTime - w.startTime)) : 0
      const u = ease(h.ease, clamp(base * h.speed))
      if (h.mode === 'karaoke' && w) {
        let amount = u
        const area = extents.get(i)!
        if (h.fill === 'character' || h.fill === 'continuous' || h.fill === 'dual') {
          const x = area.x + (h.reverse ? 1 - u : u) * (area.y - area.x)
          amount = clamp(((h.reverse ? g.x - x : x - g.x) + g.w / 2) / Math.max(0.001, g.w))
          if (h.fill === 'character') amount = +(amount >= 0.5)
        } else if (h.fill === 'line') {
          const span = lineStarts.get(g.line)!
          const linePhase = clamp((time - span.a) / Math.max(0.001, span.b - span.a))
          amount = base > 0 ? clamp(linePhase * h.speed) : 0
        } else if (h.fill === 'progressive') amount = +(u > 0)
        mark.color = base >= 1 ? (h.fill === 'dual' ? h.active : h.completed) : h.upcoming
        if (base < 1) {
          mark.fill = { amount, color: h.active, soft: h.soft, reverse: h.reverse }
          if (on) mark.glow = h.glow * 25
        }
      } else if (on || key || (h.mode === 'progressive' && w && time >= w.endTime)) {
        const active =
          key && h.mode !== 'keyword' ? dict.color : h.mode === 'progressive' && !on ? h.completed : h.active
        const eff = key && h.mode !== 'keyword' ? dict.effect : (w?.highlightStyle ?? h.effect)
        if (eff === 'box') mark.box = active
        else if (eff === 'sweep')
          mark.fill = {
            amount: w ? u : clamp((seconds(n, r) * h.speed) / Math.max(0.001, h.duration)),
            color: active,
            soft: h.soft,
            reverse: h.reverse
          }
        else mark.color = active
        if (eff === 'underline') mark.underline = true
        if (eff === 'bold') mark.bold = true
        if (eff === 'glow') mark.glow = 16
        if (eff === 'stroke') mark.stroke = active
        if (eff === 'scale') mark.scale = h.scale
        if (eff === 'pop')
          mark.scale =
            1 +
            (h.scale - 1) *
              Math.sin(
                Math.PI *
                  clamp(
                    ((time - (w?.startTime ?? seconds(c.startFrame, r))) * h.speed) /
                      Math.max(0.001, h.duration)
                  )
              )
      } else if (w && h.mode !== 'off' && h.mode !== 'keyword')
        mark.color = time >= w.endTime ? h.completed : h.upcoming
      if (manual.color) {
        delete mark.color
        delete mark.fill
      }
      if (manual.highlight) delete mark.box
      if (manual.weight) delete mark.bold
      return mark
    }
  }
}
export function displayCue(c: Cue) {
  const breaks = c.metadata?.lineBreaks
  if (!breaks) return c
  const insert = breaks.filter((i) => i > 0 && i < c.text.length && c.text[i - 1] !== ' ')
  const index = (n: number) => n + insert.filter((i) => i <= n).length
  let text = c.text
  for (const i of [...breaks].reverse())
    text = text.slice(0, i - (text[i - 1] === ' ' ? 1 : 0)) + '\n' + text.slice(i)
  return {
    ...c,
    text: text.trimEnd(),
    textRuns: c.textRuns?.map((v) => ({ ...v, start: index(v.start), end: index(v.end) })),
    wordTimings: c.wordTimings?.map((v) => ({
      ...v,
      characterStart: index(v.characterStart),
      characterEnd: index(v.characterEnd)
    }))
  }
}
export function captionLayer(b: Book, t: Track, c: Cue, r: FrameRate, windowStart = 0) {
  c = displayCue(c)
  const speaker = b.speakers.find((s) => s.id === c.speakerId)
  const style = c.styleId ?? speaker?.styleId
  const recipe = preset(style ?? t.defaultStyleId)
  const f = structuredClone(c.styleOverrides ?? (!style ? t.custom : undefined) ?? recipe.f)
  const anim = c.animation ?? (!style ? t.animation : undefined) ?? recipe.animation
  const h = { ...(c.highlight ?? (!style ? t.highlight : undefined) ?? recipe.highlight) }
  if ([anim.enter.id, anim.exit.id].includes(18)) h.mode = 'karaoke'
  const timed = c.wordTimings ?? []
  const group = h.words && timed.length ? timed.slice(windowStart, windowStart + h.words) : timed
  const first = group[0] && h.words ? group[0].characterStart : 0
  const last = group.length && h.words ? group.at(-1)!.characterEnd : c.text.length
  const label =
    t.labels && (speaker || c.metadata?.voice)
      ? (speaker?.label || speaker?.name || c.metadata?.voice) + '  '
      : ''
  f.value = label + c.text.slice(first, last)
  const d = f.design
  d.runs = cutRuns(c.textRuns ?? [], first, last).map((m) => ({
    ...m,
    start: m.start + label.length,
    end: m.end + label.length
  }))
  if (speaker) f.color = speaker.color
  if (c.alignment) d.align = c.alignment
  const box = d.box,
    safe = t.safe
  if (
    b.dual !== 'custom' &&
    (t.role === 'primary' || t.role === 'secondary') &&
    b.tracks.some(
      (v) =>
        v.role === 'secondary' &&
        v.visible &&
        v.enabled &&
        indexOfCues(v.cues).between(c.startFrame, c.endFrame).length
    )
  ) {
    const upper = (b.dual === 'primaryAbove') === (t.role === 'primary')
    box.y = upper ? (b.dual === 'opposite' ? 0.15 : 0.64) : 0.855
  }
  if (b.dual !== 'custom' && (t.role === 'additional' || t.role === 'accessibility')) {
    const other = b.tracks.filter(
      (v) => v.enabled && v.visible && indexOfCues(v.cues).between(c.startFrame, c.endFrame).length
    )
    if (other.length > 1)
      box.y = Math.max(
        safe.top,
        0.43 -
          0.18 *
            other
              .filter((v) => v.role === 'additional' || v.role === 'accessibility')
              .findIndex((v) => v.id === t.id)
      )
  }
  Object.assign(box, c.position ?? speaker?.position ?? {})
  box.w = Math.min(c.metadata?.size ?? box.w, 1 - safe.left - safe.right)
  box.x = clamp(box.x, safe.left + box.w / 2, 1 - safe.right - box.w / 2)
  box.y = clamp(box.y, safe.top, 1 - safe.bottom)
  box.margin = box.portraitMargin = Math.min(...Object.values(safe))
  const length = c.endFrame - c.startFrame
  d.entrance = convert(anim.enter, length)
  d.exit = convert(anim.exit, length)
  const needs = !!(
    c.keywords ||
    h.mode !== 'off' ||
    anim.enter.scale !== 1 ||
    anim.enter.opacity !== 1 ||
    anim.exit.scale !== 1 ||
    anim.exit.opacity !== 1
  )
  if (needs) {
    const paint = brush(c, h, b, r, group, f.value, first - label.length)
    decorations.set(f, (l, n, fps) => {
      const fn = paint(l, n, fps)
      const phase = n < length / 2 ? anim.enter : anim.exit
      const step = n < length / 2 ? n : length - 1 - n
      const k =
        phase.id === 1
          ? 0
          : 1 - clamp((step - phase.delay) / Math.max(1, Math.min(length * 0.28, phase.duration)))
      return (g) => {
        const m = fn(g) ?? {}
        if (k) {
          m.alpha = (m.alpha ?? 1) * (1 + k * (phase.opacity - 1))
          m.scale = (m.scale ?? 1) * (1 + k * (phase.scale - 1))
        }
        return m
      }
    })
  }
  return titleClip(f, t.id, c.startFrame, length, c.id)
}
const defaults = Array.from({ length: 50 }, (_, i) => preset(i + 1).highlight)
export class CaptionIndex {
  private cache = new Map<string, Title>()
  private tracks: Track[]
  constructor(
    private book: Book,
    private size: ProjectSettings,
    output = false
  ) {
    this.tracks = output ? outputTracks(book) : visibleTracks(book)
  }
  for(c: Cue, t: Track, n = c.startFrame) {
    const h =
      c.highlight ?? (c.styleId ? undefined : t.highlight) ?? defaults[(c.styleId ?? t.defaultStyleId) - 1]
    const a = c.wordTimings
    const start =
      h.words && a?.length
        ? Math.floor(Math.max(0, find(a, seconds(n, this.size.frameRate))) / h.words) * h.words
        : 0
    const key = c.id + '#' + start
    let layer = this.cache.get(key)
    if (!layer) {
      layer = captionLayer(this.book, t, c, this.size.frameRate, start)
      if (this.cache.size >= 128) this.cache.delete(this.cache.keys().next().value!)
      this.cache.set(key, layer)
    }
    return layer
  }
  at(n: number) {
    const out: Title[] = []
    for (const t of this.tracks)
      for (const c of indexOfCues(t.cues).at(n)) if (!c.disabled) out.push(this.for(c, t, n))
    return out
  }
}
