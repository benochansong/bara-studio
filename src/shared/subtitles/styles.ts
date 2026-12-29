import { action } from '../titles/motion'
import {
  basics,
  baseShade,
  baseStroke,
  defaultFont,
  type Face,
  type Brand,
  type Design
} from '../titles/model'
import type { Animation, Highlight, Track } from './model'
export const names = [
  'Clean White',
  'White Black Outline',
  'Black Box',
  'Transparent Box',
  'Soft Shadow',
  'Minimal White',
  'Classic Subtitle',
  'Simple Yellow',
  'Light Background',
  'Dark Background',
  'YouTube Standard',
  'YouTube Bold',
  'Yellow Highlight',
  'Red Highlight',
  'Blue Accent',
  'High Contrast',
  'Strong Outline',
  'Modern YouTube',
  'Keyword Focus',
  'Creator Style',
  'Documentary Classic',
  'Documentary Modern',
  'Economic Report',
  'Business News',
  'Broadcast Caption',
  'Interview Caption',
  'Educational Caption',
  'Historical Caption',
  'Scientific Caption',
  'Information Caption',
  'Karaoke Yellow',
  'Karaoke Blue',
  'Progressive White',
  'Word Pop',
  'Word Highlight',
  'Active Word Box',
  'Dynamic Scale',
  'Color Sweep',
  'Phrase Highlight',
  'Typewriter Caption',
  'Shorts Bold',
  'Shorts Yellow',
  'Shorts Center',
  'Shorts Impact',
  'Shorts Minimal',
  'Shorts Word Pop',
  'Shorts Dynamic',
  'Shorts Neon',
  'Shorts High Contrast',
  'Shorts Premium'
]
export const koNames = [
  '흰색 기본',
  '흰색과 검정 외곽선',
  '검정 상자',
  '반투명 상자',
  '부드러운 그림자',
  '미니멀 화이트',
  '고전 자막',
  '노란색 기본',
  '밝은 배경',
  '어두운 배경',
  '유튜브 표준',
  '유튜브 굵게',
  '노랑 강조',
  '빨강 강조',
  '파랑 강조',
  '높은 대비',
  '강한 외곽선',
  '모던 유튜브',
  '키워드 중심',
  '크리에이터',
  '다큐 클래식',
  '다큐 모던',
  '경제 보고서',
  '비즈니스 뉴스',
  '방송 자막',
  '인터뷰 자막',
  '교육용',
  '역사 자막',
  '과학 자막',
  '정보 자막',
  '노란 노래방',
  '파란 노래방',
  '흰색 진행',
  '단어 팝',
  '단어 강조',
  '활성 단어 상자',
  '동적 배율',
  '색상 훑기',
  '구절 강조',
  '타자기',
  '쇼츠 굵게',
  '쇼츠 노랑',
  '쇼츠 중앙',
  '쇼츠 임팩트',
  '쇼츠 미니멀',
  '쇼츠 단어 팝',
  '쇼츠 동적',
  '쇼츠 네온',
  '쇼츠 고대비',
  '쇼츠 프리미엄'
]
export const motions = [
  'None',
  'Fade In',
  'Fade Out',
  'Slide Up',
  'Slide Down',
  'Soft Zoom',
  'Pop In',
  'Pop Out',
  'Bounce',
  'Smooth Reveal',
  'Word Reveal',
  'Character Reveal',
  'Typewriter',
  'Blur In',
  'Blur Out',
  'Tracking Expand',
  'Highlight Sweep',
  'Karaoke Fill',
  'Dynamic Scale',
  'Impact Reveal'
]
export const koMotions = [
  '없음',
  '나타남',
  '사라짐',
  '위로',
  '아래로',
  '부드러운 확대',
  '팝 등장',
  '팝 퇴장',
  '바운스',
  '부드러운 공개',
  '단어 공개',
  '글자 공개',
  '타자기',
  '흐림 등장',
  '흐림 퇴장',
  '자간 확장',
  '강조 훑기',
  '노래방 채우기',
  '동적 배율',
  '임팩트 공개'
]
export const motionIDs = [0, 1, 2, 3, 4, 7, 13, 31, 32, 9, 12, 17, 11, 10, 22, 20, 38, 0, 24, 33]
export function animate(id: number, duration = 10): Animation['enter'] {
  return {
    id,
    duration,
    delay: 0,
    intensity: 1,
    ease: 'ease-out',
    direction: 0,
    stagger: 1,
    scale: 1,
    opacity: 1
  }
}
export function convert(a: Animation['enter'], len: number) {
  const id = motionIDs[a.id - 1]
  if (!id || len < 4 || !a.duration) return
  const act = action(id)
  const duration = Math.max(1, Math.min(Math.floor(len * 0.28), a.duration))
  return {
    ...act,
    unit:
      a.id === 11
        ? ('word' as const)
        : a.id === 12 || a.id === 13
          ? ('character' as const)
          : ('text' as const),
    duration,
    delay: Math.min(Math.floor(len * 0.32) - duration, a.delay),
    easing: a.ease,
    stagger: a.stagger,
    direction: a.direction,
    intensity: a.intensity
  }
}
export const highlightDefaults: Highlight = {
  mode: 'off',
  effect: 'color',
  active: '#ffe138',
  completed: '#ffffff',
  upcoming: '#e0e4f2',
  scale: 1.18,
  duration: 0.2,
  speed: 1,
  ease: 'smooth',
  fill: 'word',
  reverse: false,
  soft: 0,
  glow: 0,
  offset: 0,
  words: 0,
  start: 0,
  end: 0
}
type Recipe = [
  number,
  number,
  string,
  number,
  Design['back']['kind'],
  string,
  number,
  number,
  number,
  number,
  number,
  Highlight['mode']?,
  Highlight['effect']?,
  string?,
  number?
]
// size, weight, foreground, outline, plate, background, alpha, y, tracking, in, out, timing, effect, accent, window
const W = '#ffffff',
  Y = '#ffdf34',
  K = '#080d18',
  N = 'none',
  B = 'solid',
  R = 'round',
  G = 'gradient',
  C = 'capsule'
const recipes: Recipe[] = [
  [57, 500, W, 0, N, K, 0, 0.86, 0, 1, 1],
  [60, 700, W, 4, N, K, 0, 0.86, 0, 1, 1],
  [56, 600, W, 0, B, '#000000', 1, 0.84, 1, 2, 3],
  [57, 500, W, 0, R, K, 0.57, 0.86, 0.2, 2, 1],
  [63, 600, W, 0, N, K, 0, 0.82, 0.6, 2, 3],
  [48, 400, W, 1, N, K, 0, 0.88, 2, 1, 3],
  [59, 600, '#fff5df', 2, N, K, 0, 0.85, 0.5, 2, 3],
  [62, 700, Y, 3, N, K, 0, 0.85, 1.5, 1, 1],
  [54, 700, K, 0, C, W, 0.97, 0.83, 0.2, 4, 3],
  [58, 800, W, 0, G, '#101522', 0.96, 0.84, 1, 6, 3],
  [66, 700, W, 4, N, K, 0, 0.83, -0.5, 2, 3],
  [78, 900, W, 7, N, K, 0, 0.81, -1, 7, 3],
  [70, 800, W, 5, N, K, 0, 0.8, 0, 4, 3, 'keyword', 'bold', Y],
  [72, 900, W, 4, R, '#1e0a0e', 0.9, 0.83, 0.3, 7, 8, 'keyword', 'box', '#e12c4b'],
  [62, 700, W, 0, G, '#091e41', 0.97, 0.84, 1.3, 10, 3, 'current', 'color', '#52cbff'],
  [74, 800, Y, 7, B, '#010309', 1, 0.79, 0.8, 1, 1],
  [81, 900, W, 10, N, K, 0, 0.815, -1.5, 6, 8],
  [65, 600, '#151834', 0, C, '#f3f7ff', 1, 0.82, 0.4, 4, 3],
  [68, 700, W, 2, R, K, 0.88, 0.84, 0, 2, 3, 'keyword', 'underline', '#8efed2'],
  [73, 800, W, 5, N, K, 0, 0.77, 1.7, 9, 5, 'current', 'pop', '#fc8d7c'],
  [54, 500, '#fff4da', 1, N, K, 0, 0.83, 1.8, 2, 3],
  [55, 500, W, 0, R, '#101621', 0.78, 0.86, 0.7, 4, 3],
  [56, 700, W, 0, G, '#061d42', 0.98, 0.83, 0.6, 4, 3, 'keyword', 'color', '#53ecff'],
  [57, 800, '#0b1d36', 0, B, '#eff4ff', 1, 0.84, 0.5, 10, 3],
  [62, 700, W, 2, B, '#172039', 0.96, 0.86, -0.2, 4, 3],
  [53, 600, W, 0, R, K, 0.81, 0.785, 0.6, 2, 3],
  [60, 700, K, 0, R, '#eff8fe', 1, 0.8, 0.8, 6, 3, 'keyword', 'underline', '#2556bb'],
  [58, 600, '#ffedc9', 2, G, '#2e211b', 0.84, 0.825, 1.4, 14, 3],
  [54, 600, '#d5faff', 1, R, '#071d2e', 0.94, 0.845, 1.6, 16, 3, 'keyword', 'color', '#75ffd3'],
  [60, 700, W, 1, C, '#224875', 0.94, 0.81, 0.4, 10, 3],
  [71, 800, W, 5, N, K, 0, 0.78, 0.8, 18, 3, 'karaoke', 'sweep', Y],
  [69, 700, W, 4, R, '#0b142e', 0.7, 0.8, 0.5, 18, 3, 'karaoke', 'sweep', '#55cfff'],
  [68, 700, '#8c98ae', 3, N, K, 0, 0.81, 1, 2, 3, 'progressive', 'color', W],
  [79, 900, W, 6, N, K, 0, 0.76, 1, 7, 8, 'current', 'pop', '#ff9e61'],
  [68, 700, W, 3, G, K, 0.93, 0.84, 0.3, 11, 3, 'current', 'bold', '#5cf6ca'],
  [66, 800, W, 2, N, K, 0, 0.8, 1.4, 2, 3, 'current', 'box', '#2066df'],
  [74, 700, W, 5, N, K, 0, 0.79, 1, 19, 3, 'current', 'scale', '#ffeb67'],
  [70, 800, W, 2, R, K, 0.91, 0.8, 0.2, 18, 3, 'karaoke', 'sweep', '#ffa0ec'],
  [65, 700, W, 4, N, K, 0, 0.82, 0.1, 4, 3, 'phrase', 'underline', '#62e9ff'],
  [63, 600, W, 0, B, K, 0.95, 0.85, 2, 13, 3],
  [102, 900, W, 7, N, K, 0, 0.66, -1.2, 7, 3, 'current', 'bold', Y, 3],
  [99, 800, Y, 6, N, K, 0, 0.63, 1.1, 4, 8, 'current', 'scale', W, 3],
  [92, 700, W, 3, R, K, 0.75, 0.5, 0.6, 6, 3, 'current', 'color', '#6ff0bf', 4],
  [120, 900, W, 10, N, K, 0, 0.58, -1, 20, 8, 'current', 'pop', '#ff523b', 1],
  [76, 500, K, 0, C, W, 0.94, 0.7, 0.8, 2, 3, 'off', 'color', Y, 4],
  [111, 900, W, 8, N, K, 0, 0.61, 0, 9, 3, 'current', 'pop', '#ffcf32', 1],
  [105, 800, W, 5, G, '#221254', 0.92, 0.6, 1, 19, 8, 'progressive', 'box', '#9c43fa', 2],
  [98, 700, '#e6fbff', 2, N, K, 0, 0.62, 1.5, 12, 3, 'current', 'glow', '#49fefe', 2],
  [103, 900, Y, 0, B, '#030303', 1, 0.68, -0.2, 10, 3, 'word', 'color', W, 3],
  [94, 700, '#fff4cf', 3, R, '#1c1524', 0.96, 0.645, 0.6, 6, 3, 'karaoke', 'sweep', '#ffd368', 3]
]
export function preset(id: number) {
  const [
    size,
    weight,
    color,
    line,
    kind,
    bg,
    alpha,
    y,
    tracking,
    enter,
    exit,
    mode = 'off',
    effect = 'color',
    accent = Y,
    words = 0
  ] = recipes[id - 1]
  const d = basics()
  d.weight = weight
  d.tracking = tracking
  d.leading = 1.23
  Object.assign(d.box, { maxLines: 2, pad: 8, x: 0.5, y, w: id > 40 ? 0.82 : 0.84, min: 26 })
  Object.assign(d.back, {
    kind,
    color: bg,
    end: id === 28 ? '#614529' : '#18365b',
    alpha,
    pad: id > 40 ? 24 : 14,
    radius: id % 3 === 0 ? 9 : 20
  })
  if (line) d.strokes = [{ ...baseStroke, width: line, color: K }]
  if ([5, 7, 11, 12, 17, 21, 28, 34, 44, 48, 50].includes(id))
    d.shadows = [
      {
        ...baseShade,
        kind: id === 48 ? 'glow' : 'drop',
        color: id === 48 ? '#12dbff' : K,
        blur: id === 5 ? 16 : 8,
        distance: id === 5 ? 6 : 4
      }
    ]
  if ([24, 25, 26, 29].includes(id)) d.align = 'left'
  if ([23, 24, 25, 27, 29, 50].includes(id)) {
    d.back.width = 3
    d.back.border = accent === Y ? (id === 50 ? Y : '#479fed') : accent
    d.back.auto = false
  }
  const f: Face = {
    value: '',
    font: [7, 21, 28, 50].includes(id) ? 'Noto Serif KR' : defaultFont,
    size,
    color,
    design: d
  }
  const highlight: Highlight = {
    ...highlightDefaults,
    mode,
    effect,
    active: accent,
    completed: mode === 'karaoke' ? accent : color,
    upcoming: color,
    words,
    soft: id === 38 ? 0.25 : 0,
    fill: id === 38 ? 'continuous' : 'word'
  }
  const animation = { enter: animate(enter, enter === 13 ? 26 : 10), exit: animate(exit, 7) }
  return { f, highlight, animation, aspect: id > 40 ? '9:16' : '16:9' }
}
export function kitTrack(t: Track, b: Brand): Track {
  const base = preset(t.defaultStyleId),
    f = structuredClone(b.caption ?? t.custom ?? base.f)
  f.font = b.secondaryFont || b.font
  f.color = b.secondary
  f.design.back.color = b.background
  f.design.back.end = b.primary
  f.design.back.border = b.accent
  f.design.strokes = f.design.strokes.map((v) => ({ ...v, color: b.background }))
  f.design.box.margin = b.margin
  f.design.box.portraitMargin = b.portraitMargin
  const entry = motionIDs.indexOf(b.animation) + 1
  return {
    ...t,
    brandKitId: b.id,
    brandLinked: true,
    custom: f,
    safe: { left: b.margin, right: b.margin, top: b.portraitMargin, bottom: b.portraitMargin },
    highlight: { ...(t.highlight ?? base.highlight), active: b.accent },
    animation: { ...(t.animation ?? base.animation), enter: animate(entry || 2) }
  }
}
