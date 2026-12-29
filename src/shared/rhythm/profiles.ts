import type { Config, Profile } from './model'
export const titles = [
  'Professional Documentary',
  'Economic Documentary',
  'Career Information',
  'Industrial Technology',
  'Financial Analysis',
  'Science Explanation',
  'Educational Lecture',
  'Motivational Speech',
  'Emotional Essay',
  'Historical Documentary',
  'News Report',
  'Interview',
  'Cinematic Storytelling',
  'Product Review',
  'Travel Documentary',
  'Fast Ranking',
  'Professional TOP 10',
  'Data Visualization',
  'YouTube Shorts',
  'Custom Editing Profile'
]
export const korean =
  '전문 다큐멘터리|경제 다큐멘터리|직업 정보|산업 기술|금융 분석|과학 해설|교육 강의|동기부여 연설|감성 에세이|역사 다큐멘터리|뉴스 보도|인터뷰|영화식 이야기|제품 리뷰|여행 다큐멘터리|빠른 순위|전문 TOP 10|데이터 시각화|유튜브 쇼츠|사용자 설정'.split(
    '|'
  )
export function style(i = 0): Profile {
  const shot = [6, 7, 6, 5, 8, 6, 10, 7, 9, 8, 4, 10, 6, 4, 5, 2.6, 5, 8, 1.6, 5][i],
    fast = shot < 4,
    soft = [7, 8, 9, 12].includes(i)
  return {
    id: 'style' + i,
    name: titles[i],
    shot,
    minimum: fast ? 0.45 : 1.2,
    maximum: shot * 2.5,
    sensitivity: 0.55,
    threshold: -40,
    strength: fast ? 1 : 0.75,
    transitions: soft ? [1, 5] : [1, 7, 5],
    frequency: soft ? 0.62 : fast ? 0.25 : 0.35,
    camera: fast ? 0.8 : soft ? 0.2 : 0.45,
    bRoll: fast ? 0.6 : 0.32,
    graphic: fast ? 0.6 : 0.4,
    reading: fast ? 1 : 2,
    fade: 8,
    emotion: i === 8 ? 'Calm' : i === 7 ? 'Inspiration' : i === 9 ? 'Nostalgia' : 'Neutral',
    motion: fast ? 0.8 : 0.35,
    arc: soft ? 8 : [15, 16].includes(i) ? 7 : 6,
    points: [],
    pause: 0.8,
    before: 0.12,
    after: 0.18,
    shift: 6,
    interval: 1,
    offset: 5,
    duration: fast ? 6 : soft ? 24 : 14,
    ramp: 13
  }
}
export const initial = (): Config => ({
  profile: style(),
  mode: 'Semi Automatic',
  features: [
    'Scene',
    'Smart',
    'Silence',
    'Beat',
    'Transition',
    'Match',
    'BRoll',
    'Audio',
    'Rhythm',
    'Quality'
  ],
  allowed: [],
  regions: [],
  scope: [],
  pip: false,
  gridLocked: false
})
export const curves = [
  [50, 50],
  [20, 85],
  [85, 20],
  [35, 70, 30, 70, 35],
  [25, 85, 25],
  [85, 25, 85],
  [65, 40, 45, 58, 70, 35],
  [80, 45, 55, 70, 85, 30],
  [40, 25, 45, 60, 30, 15],
  [50, 50]
]
export function intensity(p: Profile, x: number) {
  const a =
    p.arc === 9 && p.points.length
      ? [...p.points].sort((a, b) => a[0] - b[0])
      : curves[p.arc].map((y, i, a) => [i / (a.length - 1), y / 100])
  const i = a.findIndex(([at]) => at >= x)
  if (i < 1) return a[i < 0 ? a.length - 1 : 0][1]
  const [l, v] = a[i - 1],
    [r, w] = a[i]
  return v + ((w - v) * (x - l)) / (r - l)
}
export function preferred(p: Profile, x: number) {
  const slow = ['Calm', 'Sadness', 'Nostalgia', 'Resolution'].includes(p.emotion)
  return Math.min(
    p.maximum,
    Math.max(
      p.minimum,
      p.shot * (1.5 - intensity(p, x)) * (slow ? 1.18 : ['Tension', 'Surprise'].includes(p.emotion) ? 0.8 : 1)
    )
  )
}
