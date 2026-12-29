import { progress } from '../animation/curves'
import { clamp } from '../transitions/range'
import { noise } from '../transitions/mask'
import type { Action, Design } from './model'
import { ease } from './numbers'
export const names = [
  'Fade In',
  'Fade Out',
  'Slide Up',
  'Slide Down',
  'Slide Left',
  'Slide Right',
  'Zoom In',
  'Zoom Out',
  'Smooth Reveal',
  'Soft Blur In',
  'Typewriter',
  'Character Fade',
  'Character Pop',
  'Character Bounce',
  'Character Wave',
  'Character Flip',
  'Character Rise',
  'Random Reveal',
  'Tracking Expand',
  'Tracking Collapse',
  'Cinematic Reveal',
  'Slow Focus',
  'Dramatic Entrance',
  'Floating Text',
  'Light Sweep',
  'Film Title',
  'Perspective Rise',
  'Smooth Rotation',
  'Depth Reveal',
  'Golden Reveal',
  'Impact Pop',
  'Elastic Bounce',
  'Rapid Zoom',
  'Digital Glitch',
  'RGB Split',
  'Shake',
  'Neon Flicker',
  'Highlight Sweep',
  'Mask Reveal',
  'Countdown Entrance'
]
export const korean = [
  '페이드 인',
  '페이드 아웃',
  '위로 슬라이드',
  '아래로 슬라이드',
  '왼쪽으로 슬라이드',
  '오른쪽으로 슬라이드',
  '확대',
  '축소',
  '부드러운 공개',
  '흐림에서 등장',
  '타자기',
  '글자 페이드',
  '글자 팝',
  '글자 바운스',
  '글자 물결',
  '글자 뒤집기',
  '글자 상승',
  '무작위 공개',
  '자간 확장',
  '자간 축소',
  '시네마틱 공개',
  '느린 초점',
  '극적인 등장',
  '떠다니는 글자',
  '빛 훑기',
  '영화 제목',
  '원근 상승',
  '부드러운 회전',
  '깊이 공개',
  '황금빛 공개',
  '충격 팝',
  '탄성 바운스',
  '빠른 줌',
  '디지털 글리치',
  'RGB 분리',
  '흔들림',
  '네온 깜박임',
  '강조 훑기',
  '마스크 공개',
  '카운트다운 등장'
]
export function action(id: number, fps = 30): Action {
  return {
    id,
    unit: (id >= 11 && id <= 20) || [34, 37, 38].includes(id) ? 'character' : 'text',
    start: 0,
    end: 0,
    duration: Math.max(
      1,
      Math.round(([11, 22, 24, 25, 26, 30].includes(id) ? 1.5 : id > 30 ? 0.58 : 0.88) * fps)
    ),
    delay: 0,
    stagger: 1,
    easing: id === 11 ? 'linear' : 'ease-out',
    direction: 0,
    intensity: 1,
    loop: false,
    reverse: false,
    seed: 137,
    typingSpeed: 0,
    cursor: id === 11 ? 'bar' : 'off',
    blink: true,
    pause: 4,
    punctuation: 6
  }
}
export type Glyph = {
  index: number
  line: number
  paragraph: number
  word: number
  order: number
  value: string
}
export function keysAt(d: Design, n: number) {
  const v: Partial<Record<Design['channels'][number]['field'], number>> = {}
  for (const ch of d.channels) {
    const ks = ch.keys
    if (!ks.length) continue
    const right = ks.findIndex((k) => k.frame > n)
    if (right <= 0) {
      v[ch.field] = right < 0 ? ks.at(-1)!.value : ks[0].value
      continue
    }
    const a = ks[right - 1],
      b = ks[right],
      u = progress(a, (n - a.frame) / (b.frame - a.frame))
    v[ch.field] = a.value + (b.value - a.value) * u
  }
  return v
}
export type Phase = 'entrance' | 'emphasis' | 'exit'
export const phases: Phase[] = ['entrance', 'emphasis', 'exit']
export function timeline(d: Design, n: number, duration: number) {
  const len = d.length ?? duration,
    frame = n + (d.offset ?? 0)
  const period = (v?: Action) => (v ? v.duration + v.delay : 0)
  const total = period(d.entrance) + period(d.exit)
  const scale = Math.min(1, len / Math.max(1, total))
  const a = Math.floor(period(d.entrance) * scale),
    b = Math.floor(period(d.exit) * scale)
  if (frame < a && d.entrance) return { a: d.entrance, n: frame, length: a, phase: 'entrance' as const }
  if (frame >= len - b && d.exit) return { a: d.exit, n: frame - len + b, length: b, phase: 'exit' as const }
  if (d.emphasis && frame >= a && frame < len - b)
    return { a: d.emphasis, n: frame - a, length: len - a - b, phase: 'emphasis' as const }
}
export function motion(d: Design, n: number, len: number, glyphs: Glyph[], fps: number) {
  const segment = timeline(d, n, len),
    sourceFrame = n + (d.offset ?? 0),
    keys = keysAt(d, sourceFrame)
  const a = segment?.a
  const baseline = {
    x: 0,
    y: 0,
    rotation: 0,
    sx: 1,
    sy: 1,
    alpha: 1,
    blur: keys.blur ?? 0,
    reveal: keys.reveal ?? 1,
    z: keys.z ?? 0,
    tracking: keys.tracking ?? 0,
    light: 0,
    highlight: 0,
    split: 0,
    glow: keys.glow ?? 0,
    cursor: false,
    mask: 0
  }
  if (!segment || !a) return { keys, run: () => baseline }
  const id = a.id
  const indices = glyphs.map((g) =>
    a.unit === 'paragraph'
      ? g.paragraph
      : a.unit === 'line'
        ? g.line
        : a.unit === 'word'
          ? g.word
          : a.unit === 'character'
            ? g.order
            : 0
  )
  const total = (indices.at(-1) ?? 0) + 1
  const wait: number[] = [0]
  for (let i = 0; i < glyphs.length - 1; i++) {
    const g = glyphs[i],
      idx = indices[i]
    if (indices[i + 1] !== idx)
      wait[indices[i + 1]] =
        (wait[idx] ?? 0) +
        (/[。.!?！？]/.test(g.value) ? a.punctuation : /[,，:;]/.test(g.value) ? a.pause : 0)
  }
  const exit = segment.phase === 'exit',
    emphasis = segment.phase === 'emphasis'
  const delay = Math.min(a.delay, segment.length - 1)
  const span = Math.max(1, Math.min(segment.length - delay, a.duration))
  let clock = segment.n - delay
  if (a.loop && clock >= 0) clock %= span
  if (emphasis && (clock < 0 || clock >= span)) return { keys, run: () => baseline }
  if (exit !== (a.id === 2 && segment.phase === 'entrance')) clock = span - 1 - clock
  const time = clamp(clock / Math.max(1, span - 1)),
    p = emphasis ? Math.sin(time * Math.PI) : time
  const theta = (a.direction * Math.PI) / 180
  return {
    keys,
    run: (g: Glyph) => {
      if (a.unit === 'selection' && (g.index < a.start || g.index >= a.end)) return baseline
      const idx = indices[g.order] ?? 0,
        i = a.reverse ? total - 1 - idx : idx
      const delta = Math.min(span * 0.78, a.stagger * Math.max(0, total - 1))
      const q = clamp((p * (span - 1) - (i * delta) / Math.max(1, total - 1)) / Math.max(1, span - 1 - delta))
      const u = ease(a.easing, q),
        r = (1 - u) * a.intensity,
        k = Math.sin(u * Math.PI) * a.intensity
      const o = { ...baseline, alpha: emphasis ? 1 : u }
      const s = (v: number) => {
        o.sx = o.sy = Math.max(0.01, v)
      }
      switch (id) {
        case 2:
          o.alpha = emphasis ? 1 - 0.6 * u : u * u
          break
        case 3:
          o.y = 75 * r
          break
        case 4:
          o.y = -70 * r
          break
        case 5:
          o.x = 144 * r
          break
        case 6:
          o.x = -140 * r
          break
        case 7:
          s(1 - 0.48 * r)
          break
        case 8:
          s(1 + 1.14 * r)
          break
        case 9:
          o.reveal = u * u * (3 - 2 * u)
          o.alpha = 1
          break
        case 10:
          o.blur += 12 * r
          break
        case 11: {
          const step = a.typingSpeed ? fps / a.typingSpeed : Math.max(1, a.stagger)
          const full = Math.max(1, total * step + (wait.at(-1) ?? 0))
          const pos = a.typingSpeed ? Math.max(0, clock) : time * full
          const at = i * step + (wait[i] ?? 0)
          o.alpha = +(pos >= at + step || time >= 1)
          const next = (i + 2) * step + (wait[i + 1] ?? wait[i] ?? 0)
          o.cursor =
            a.cursor !== 'off' &&
            !!o.alpha &&
            (pos < next || i === total - 1) &&
            (!a.blink || Math.floor((2 * sourceFrame) / fps) % 2 === 0)
          break
        }
        case 12:
          o.alpha = Math.sqrt(u)
          break
        case 13:
          s(u + 0.42 * k)
          break
        case 14:
          o.y = -48 * Math.abs(Math.sin(3 * Math.PI * u)) * r
          break
        case 15:
          o.y = 32 * k * Math.sin(2 * Math.PI * u + i * 0.64)
          break
        case 16:
          o.sx = Math.cos(Math.PI * r)
          break
        case 17:
          o.y = 50 * r * r
          o.blur += 4 * r
          break
        case 18:
          o.alpha = +(u >= noise(i, 0, a.seed))
          break
        case 19:
          o.tracking -= 22 * r
          break
        case 20:
          o.tracking += 45 * r
          break
        case 21:
          o.mask = r
          s(1 + 0.11 * r)
          break
        case 22:
          o.blur += 19 * r * r
          s(1 + 0.16 * r)
          break
        case 23:
          s(1 + 2.3 * r * r)
          o.rotation = -10 * r
          break
        case 24:
          o.y = -24 * k
          o.x = 10 * k
          break
        case 25:
          o.light = Math.max(0, 1 - Math.abs(g.order / Math.max(1, glyphs.length - 1) - time) * 5)
          break
        case 26:
          o.tracking += 18 * r
          o.blur += 3 * r
          break
        case 27:
          o.y = 90 * r
          o.sy = 1 - 0.65 * r
          o.z += -210 * r
          break
        case 28:
          o.rotation = 18 * r
          break
        case 29:
          o.z += -640 * r
          o.blur += 6 * r
          break
        case 30:
          o.light = k
          o.glow += 10 * k
          o.tracking += 12 * r
          break
        case 31:
          s(1 + 0.68 * Math.sin(5 * Math.PI * u) * r)
          break
        case 32:
          o.y = 125 * r * Math.cos(4 * Math.PI * u)
          s(1 - 0.22 * r)
          break
        case 33:
          s(1 + 4 * r ** 4)
          break
        case 34:
          o.x = (noise(i, Math.floor(sourceFrame), a.seed) - 0.5) * r * 80
          o.split = 8 * r
          break
        case 35:
          o.split = 24 * r
          break
        case 36:
          o.x = (noise(1, Math.floor(sourceFrame), a.seed) - 0.5) * r * 40
          o.y = (noise(2, Math.floor(sourceFrame), a.seed) - 0.5) * r * 60
          break
        case 37:
          o.glow += 16 * noise(i, Math.floor(sourceFrame), a.seed)
          o.alpha = clamp(u + 0.8 * k * (noise(i, Math.floor(sourceFrame), a.seed) - 0.5))
          break
        case 38:
          o.highlight = +(time > g.order / Math.max(1, glyphs.length))
          o.alpha = 1
          break
        case 39:
          o.mask = 1 - u
          o.y = 50 * r
          break
        case 40:
          s(1 + 1.3 * r)
          o.rotation = 36 * r
          o.blur += 7 * r
          break
      }
      if (emphasis) {
        o.alpha = id === 37 ? o.alpha : 1
        if ([1, 2, 9, 11, 12, 18].includes(id)) o.alpha = 1 - u * 0.5
      }
      const x = o.x,
        y = o.y
      o.x = x * Math.cos(theta) - y * Math.sin(theta)
      o.y = x * Math.sin(theta) + y * Math.cos(theta)
      return o
    }
  }
}
