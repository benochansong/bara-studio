import { action } from './motion'
import {
  baseShade,
  baseStroke,
  baseCounter,
  basics,
  defaultFont,
  type Face,
  type Design,
  type Brand
} from './model'
export const names = [
  'Clean Title',
  'Bold Title',
  'Center Title',
  'Minimal Title',
  'Modern Title',
  'Subtitle Title',
  'Elegant Title',
  'Simple Header',
  'Section Header',
  'Chapter Title',
  'YouTube Bold',
  'Yellow Impact',
  'Red Impact',
  'Black Outline',
  'White Outline',
  'High Contrast',
  'Viral Highlight',
  'Question Title',
  'Strong Statement',
  'Opening Hook',
  'Economic Report',
  'Stock Analysis',
  'Market Update',
  'Financial Figure',
  'Breaking News',
  'News Headline',
  'Business Review',
  'Investment Report',
  'Industry Analysis',
  'Statistics Highlight',
  'Top 10 Intro',
  'Top 5 Intro',
  'Top 3 Intro',
  'Rank Number',
  'Golden Winner',
  'Silver Winner',
  'Bronze Winner',
  'Ranking Badge',
  'Ranking Card',
  'Final Winner',
  'Classic Lower Third',
  'Modern Lower Third',
  'Minimal Lower Third',
  'News Lower Third',
  'Interview Lower Third',
  'Documentary Lower Third',
  'Corporate Lower Third',
  'Location Label',
  'Date Label',
  'Expert Profile',
  'Cinematic Opening',
  'Film Title',
  'Golden Title',
  'Silver Title',
  'Metallic Title',
  'Dark Atmosphere',
  'Light Reveal',
  'Dramatic Title',
  'Historical Title',
  'Documentary Opening',
  'Salary Information',
  'Annual Income',
  'Monthly Income',
  'Percentage Figure',
  'Statistics Card',
  'Key Point Card',
  'Warning Card',
  'Comparison Card',
  'Source Citation',
  'Summary Card',
  'Shorts Bold',
  'Shorts Highlight',
  'Center Impact',
  'Vertical Ranking',
  'Quick Question',
  'Answer Reveal',
  'Social Badge',
  'Subscribe Message',
  'Like Reminder',
  'End Screen Title'
]
export const korean = [
  '깔끔한 제목',
  '굵은 제목',
  '중앙 제목',
  '간결한 제목',
  '현대적 제목',
  '부제목',
  '우아한 제목',
  '단순 머리말',
  '섹션 머리말',
  '장 제목',
  '유튜브 굵은 글자',
  '노란 강조',
  '빨간 강조',
  '검은 외곽선',
  '흰 외곽선',
  '고대비',
  '키워드 강조',
  '질문 제목',
  '강한 주장',
  '오프닝 문구',
  '경제 보고서',
  '주식 분석',
  '시장 소식',
  '금융 수치',
  '속보',
  '뉴스 헤드라인',
  '기업 리뷰',
  '투자 보고서',
  '산업 분석',
  '통계 강조',
  '상위 10개 도입',
  '상위 5개 도입',
  '상위 3개 도입',
  '순위 번호',
  '금상',
  '은상',
  '동상',
  '순위 배지',
  '순위 카드',
  '최종 우승',
  '클래식 하단 자막',
  '모던 하단 자막',
  '간결한 하단 자막',
  '뉴스 하단 자막',
  '인터뷰 자막',
  '다큐멘터리 자막',
  '기업 자막',
  '장소 표시',
  '날짜 표시',
  '전문가 프로필',
  '시네마틱 오프닝',
  '영화 제목',
  '금색 제목',
  '은색 제목',
  '금속 제목',
  '어두운 분위기',
  '빛으로 공개',
  '극적인 제목',
  '역사 제목',
  '다큐멘터리 도입',
  '연봉 정보',
  '연간 소득',
  '월간 소득',
  '백분율',
  '통계 카드',
  '핵심 카드',
  '경고 카드',
  '비교 카드',
  '출처 표시',
  '요약 카드',
  '쇼츠 굵은 글자',
  '쇼츠 강조',
  '중앙 임팩트',
  '세로 순위',
  '짧은 질문',
  '정답 공개',
  '소셜 배지',
  '구독 안내',
  '좋아요 안내',
  '종료 화면 제목'
]
type Recipe = [
  number,
  number,
  number,
  number,
  Design['align'],
  Design['back']['kind'],
  number,
  number,
  number,
  number
]
// Title size, normalized center and width, composition, panel and three motion cues, tracking.
const L = 'left',
  C = 'center',
  R = 'right',
  N = 'none'
const recipes: Recipe[] = [
  [86, 50, 50, 85, C, N, 1, 24, 2, 0],
  [134, 50, 48, 84, C, N, 7, 25, 1, -3],
  [108, 50, 50, 74, C, 'underline', 9, 28, 8, 4],
  [68, 38, 69, 59, L, N, 12, 25, 2, 8],
  [96, 47, 46, 72, L, 'accent', 6, 24, 5, 1],
  [61, 50, 80, 76, C, 'panel', 3, 1, 4, 1],
  [101, 50, 49, 83, C, N, 26, 25, 22, 6],
  [84, 45, 22, 72, L, 'underline', 9, 24, 5, 0],
  [80, 39, 30, 62, L, 'marker', 6, 25, 1, 2],
  [98, 50, 40, 81, R, 'accent', 5, 24, 3, 5],
  [133, 50, 50, 86, C, N, 13, 38, 7, -2],
  [148, 50, 60, 86, C, 'marker', 31, 25, 8, -5],
  [140, 46, 49, 72, L, 'solid', 33, 24, 5, 0],
  [136, 50, 42, 86, C, N, 14, 25, 4, -1],
  [122, 50, 57, 82, C, N, 17, 28, 1, 2],
  [114, 50, 51, 82, C, 'round', 8, 25, 10, 4],
  [113, 50, 62, 85, C, 'underline', 12, 38, 4, -3],
  [104, 50, 37, 72, C, 'bubble', 13, 24, 2, 0],
  [150, 50, 46, 77, L, 'accent', 5, 25, 1, -4],
  [124, 50, 48, 83, C, 'capsule', 31, 28, 8, 1],
  [96, 44, 47, 72, L, 'gradient', 6, 25, 5, 0],
  [84, 38, 35, 59, L, 'accent', 17, 24, 4, 1],
  [70, 50, 77, 82, L, 'solid', 5, 25, 6, 4],
  [116, 50, 50, 66, C, 'round', 7, 25, 1, 1],
  [88, 50, 67, 83, L, 'gradient', 5, 1, 3, -1],
  [92, 50, 75, 86, L, 'panel', 3, 25, 4, 2],
  [84, 60, 52, 62, R, 'underline', 5, 24, 1, 0],
  [92, 50, 36, 78, C, 'accent', 9, 25, 4, 2],
  [97, 50, 43, 74, L, 'round', 6, 24, 1, 1],
  [122, 50, 53, 72, C, 'badge', 13, 25, 7, -1],
  [182, 50, 47, 84, C, N, 31, 25, 8, 2],
  [156, 50, 47, 76, C, 'underline', 29, 24, 3, 4],
  [150, 50, 49, 68, C, 'capsule', 7, 25, 2, 6],
  [172, 50, 49, 64, C, 'round', 40, 24, 8, 1],
  [132, 50, 48, 79, C, 'gradient', 30, 25, 1, 3],
  [121, 50, 49, 75, C, 'round', 27, 24, 8, 4],
  [110, 50, 50, 72, C, 'panel', 28, 25, 2, 5],
  [98, 50, 52, 59, C, 'badge', 13, 24, 7, 0],
  [84, 50, 50, 78, L, 'round', 3, 25, 4, -1],
  [128, 50, 47, 81, C, 'capsule', 30, 25, 10, 7],
  [63, 39, 78, 61, L, 'solid', 6, 25, 5, 0],
  [66, 41, 77, 66, L, 'round', 3, 24, 4, 1],
  [54, 34, 79, 50, L, 'accent', 12, 25, 2, 2],
  [69, 50, 79, 81, L, 'gradient', 5, 24, 6, 1],
  [64, 36, 74, 56, L, 'panel', 9, 25, 1, 0],
  [60, 38, 76, 59, L, 'underline', 17, 24, 2, 4],
  [58, 44, 75, 69, L, 'round', 6, 25, 5, 2],
  [51, 31, 19, 44, L, 'capsule', 5, 24, 4, 1],
  [49, 69, 20, 43, R, 'badge', 1, 25, 3, 4],
  [68, 43, 73, 64, L, 'gradient', 3, 25, 1, 0],
  [117, 50, 49, 86, C, N, 21, 25, 22, 10],
  [99, 50, 52, 82, C, N, 26, 24, 10, 14],
  [131, 50, 50, 82, C, N, 30, 25, 2, 5],
  [120, 50, 47, 79, C, N, 22, 25, 8, 8],
  [130, 50, 52, 85, C, N, 29, 28, 10, 3],
  [105, 50, 55, 84, C, 'panel', 22, 24, 2, 9],
  [111, 50, 50, 78, C, N, 25, 30, 1, 2],
  [127, 50, 45, 84, C, N, 23, 24, 29, 1],
  [101, 50, 51, 78, C, 'underline', 26, 25, 1, 7],
  [90, 47, 65, 75, L, 'accent', 21, 24, 2, 3],
  [100, 50, 52, 76, L, 'round', 3, 25, 4, 0],
  [122, 50, 47, 79, C, 'gradient', 7, 25, 1, 2],
  [108, 50, 56, 66, C, 'capsule', 13, 24, 2, 1],
  [132, 50, 46, 68, C, 'round', 17, 25, 4, -1],
  [94, 50, 50, 75, L, 'solid', 6, 24, 5, 2],
  [88, 42, 45, 67, L, 'accent', 9, 38, 1, 0],
  [98, 50, 47, 70, C, 'round', 31, 24, 4, 1],
  [79, 50, 51, 81, L, 'gradient', 3, 25, 4, 1],
  [51, 50, 81, 80, R, 'panel', 1, 25, 2, 1],
  [87, 50, 48, 77, L, 'round', 17, 24, 2, 3],
  [127, 50, 38, 76, C, N, 13, 25, 7, -2],
  [112, 50, 55, 75, C, 'marker', 3, 38, 4, -1],
  [158, 50, 46, 84, C, N, 31, 28, 8, -3],
  [98, 50, 41, 67, C, 'round', 40, 25, 4, 0],
  [106, 50, 34, 73, C, 'bubble', 11, 24, 10, 1],
  [111, 50, 60, 70, C, 'badge', 39, 25, 7, 1],
  [68, 50, 25, 57, C, 'capsule', 3, 24, 4, 2],
  [86, 50, 70, 69, C, 'round', 13, 25, 7, 0],
  [81, 50, 64, 65, C, 'capsule', 14, 24, 1, 0],
  [111, 50, 51, 84, C, 'underline', 26, 25, 2, 6]
]
export const catalog = recipes.map(([size, x, y, w, align, back, enter, emph, exit, tracking], i) => ({
  id: i + 1,
  name: names[i],
  ko: korean[i],
  size,
  x,
  y,
  w,
  align,
  back,
  enter,
  emph,
  exit,
  tracking,
  seconds: i >= 40 && i < 50 ? 6 : i >= 70 ? 3 : 5,
  aspects: ['16:9', '9:16', '1:1', '4:3', '21:9', 'custom']
}))
export const rankingStyles = [
  'Minimal',
  'Modern',
  'Documentary',
  'Economic',
  'Premium',
  'Metallic',
  'Gold',
  'Dark',
  'Light',
  'Dynamic'
]
export const lowerStyles = [
  'News',
  'Documentary',
  'Corporate',
  'Interview',
  'Economic Report',
  'Minimal',
  'Modern',
  'Broadcast',
  'Sports',
  'Custom'
]
export const cards = [
  'Fact',
  'Salary',
  'Statistics',
  'Comparison',
  'Key Point',
  'Warning',
  'Timeline',
  'Quote',
  'Source',
  'Summary'
]
export function template(id: number, value = names[id - 1], fps = 30): Face {
  const p = catalog[id - 1],
    d = basics(),
    g = d.graphic
  if (!p) throw Error('titleInvalid')
  const f: Face = { value, font: defaultFont, size: p.size, color: '#f9fbff', design: d }
  d.template = id
  d.box.x = p.x / 100
  d.box.y = p.y / 100
  d.box.w = p.w / 100
  d.align = p.align
  d.back.kind = p.back
  d.tracking = p.tracking
  d.entrance = action(p.enter, fps)
  d.emphasis = action(p.emph, fps)
  d.exit = action(p.exit, fps)
  d.exit.duration = Math.round(0.46 * fps)
  if ([4, 6, 7, 46, 52, 56, 59, 60].includes(id)) d.weight = 400
  if ([7, 46, 52, 59].includes(id)) f.font = 'Noto Serif KR'
  if ((id >= 11 && id <= 20) || id >= 71) {
    d.weight = 900
    d.strokes = [{ ...baseStroke, width: 9 }]
    d.shadows = [{ ...baseShade, kind: 'long', distance: 10 }]
  }
  if ([12, 17, 19, 71, 72].includes(id)) {
    f.color = '#ffe140'
    d.back.color = '#202840'
  }
  if (id === 15) {
    f.color = '#182442'
    d.strokes[0].color = '#ffffff'
  }
  if ([13, 25, 67, 78].includes(id)) {
    d.back.color = '#c02338'
    d.back.end = '#59101e'
    g.accent = '#ffdc8b'
  }
  if (id >= 21 && id <= 30) {
    g.kind = 'card'
    g.style = id - 21
    d.back.auto = false
    if (id !== 25) d.back.color = '#102f5d'
  }
  if ([31, 32, 33].includes(id) && value === p.name) f.value = 'TOP ' + [10, 5, 3][id - 31]
  if ((id >= 34 && id <= 40) || id === 74) {
    g.kind = 'ranking'
    g.style = id === 74 ? 9 : [0, 6, 5, 4, 1, 3, 6][id - 34]
    g.rank = ({ 35: 1, 36: 2, 37: 3, 40: 1 } as Record<number, number>)[id] ?? 0
    d.back.auto = false
  }
  if (id >= 41 && id <= 50) {
    g.kind = 'lower'
    g.style = [7, 6, 5, 0, 3, 1, 2, 4, 8, 9][id - 41]
    d.back.auto = false
    d.box.h = 0.19
    d.box.maxLines = 2
    g.bar = id !== 43
    g.divider = ![43, 48, 49].includes(id)
  }
  if (id >= 51 && id <= 60) {
    d.shadows = [{ ...baseShade, kind: 'soft', blur: 13 }]
    if (id === 57) d.shadows[0] = { ...baseShade, kind: 'glow', color: '#4a8cff', blur: 24 }
  }
  if ([35, 36, 37, 40, 53, 54, 55].includes(id)) {
    d.depth.material = [35, 40, 53].includes(id) ? 'gold' : [36, 54].includes(id) ? 'silver' : 'metal'
    d.depth.depth = id === 55 ? 14 : 6
    d.depth.bevel = 2
    d.depth.emboss = true
  }
  if ([24, 30, 61, 62, 63, 64].includes(id)) {
    g.kind = 'number'
    d.counter = {
      ...baseCounter,
      to: '0',
      duration: Math.round(fps * 3),
      mode: [30, 64].includes(id) ? 'percent' : 'count',
      format: id >= 61 && id <= 63 ? 'won' : 'plain'
    }
  }
  if (id >= 65 && id <= 70) {
    g.kind = 'card'
    g.style = [2, 4, 5, 3, 8, 9][id - 65]
    d.back.auto = false
  }
  if (id === 77 || id === 79) g.icon = id === 77 ? '@' : '♥'
  return f
}
const palettes = [
  ['BARA Default', '#4285ff', '#dcf1ff', '#50e3c2', '#161b29'],
  ['Economic Blue', '#1665bf', '#eff8ff', '#5ce7f7', '#081e40'],
  ['Documentary Dark', '#53627c', '#faf8f0', '#dfa574', '#14171d'],
  ['Education White', '#4685f1', '#162134', '#0958be', '#f2f7ff'],
  ['Premium Gold', '#795221', '#fff5df', '#ffcc61', '#1e1511'],
  ['Industry Orange', '#b84117', '#fff9ee', '#ff9149', '#19191c'],
  ['Technology Cyan', '#008cab', '#dcfbff', '#2ceaff', '#091c29'],
  ['Minimal Black', '#3b3d40', '#ffffff', '#acb4c0', '#0a0a0a']
]
export const brands: Brand[] = palettes.map(([name, primary, secondary, accent, background], i) => ({
  id: 'kit-' + i,
  name,
  primary,
  secondary,
  accent,
  background,
  font: i === 2 ? 'Noto Serif KR' : defaultFont,
  secondaryFont: defaultFont,
  numberFont: 'Segoe UI',
  title: [1, 21, 60, 5, 53, 29, 57, 4][i],
  subtitle: 6,
  lower: 41 + i,
  animation: [1, 6, 26, 12, 30, 3, 9, 1][i],
  transition: [1, 20, 5, 1, 8, 15, 31, 1][i],
  margin: 0.07,
  portraitMargin: 0.085
}))
export function brandFace(f: Face, b: Brand, linked = false): Face {
  const d = f.design
  return {
    ...f,
    font: b.font,
    color: b.secondary,
    design: {
      ...d,
      brand: b.id,
      linked,
      edited: false,
      box: { ...d.box, margin: b.margin, portraitMargin: b.portraitMargin },
      back: { ...d.back, color: b.background, end: b.primary },
      graphic: {
        ...d.graphic,
        accent: b.accent,
        secondary: b.secondary,
        secondaryFont: b.secondaryFont,
        numberFont: b.numberFont,
        image: b.logo ?? d.graphic.image
      }
    }
  }
}
