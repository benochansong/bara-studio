import type { Ease } from './schema'
import { base, compositions, type Preferences } from './schema'
import type { Size } from '../geometry'
import { createCamera, origin, type Pose } from '../camera/model'
// Time fractions, signed travel in % of frame, zoom delta in %, optical roll.
type Knot = [number, number, number, number, number?]
const r = (
  en: string,
  ko: string,
  easing: Ease,
  x: number,
  y: number,
  z: number,
  u: number,
  v: number,
  w: number,
  middle: Knot[] = [],
  angle = 0,
  seconds = 6
) => {
  const path: Knot[] = [[0, x, y, z, -angle / 2], ...middle, [1, u, v, w, angle / 2]]
  return {
    en,
    ko,
    easing,
    path,
    seconds,
    min: seconds <= 3 ? 0.45 : 1.5,
    range: [1, 1 + Math.max(...path.map((k) => k[3])) / 100]
  }
}
export const routes = [
  r('Static', '고정', 'Linear', 0, 0, 0, 0, 0, 0),
  r('Slow Zoom In', '느린 확대', 'Linear', 0, 0, 0, 0, 0, 7),
  r('Slow Zoom Out', '느린 축소', 'Sine', 0, 0, 8, 0, 0, 0),
  r('Smooth Push In', '부드러운 전진', 'Smootherstep', 0, 0.8, 2, 0, -0.4, 13),
  r('Smooth Pull Out', '부드러운 후퇴', 'Smoothstep', 0, -0.7, 14, 0, 0, 1),
  r('Pan Left', '왼쪽 팬', 'Sine', 4, 0, 10, -4, 0, 10),
  r('Pan Right', '오른쪽 팬', 'Linear', -4, 0, 10, 4, 0, 10),
  r('Tilt Up', '위로 틸트', 'Smoothstep', 0, 3, 9, 0, -3, 9),
  r('Tilt Down', '아래로 틸트', 'Ease In Out', 0, -3, 9, 0, 3, 9),
  r('Diagonal Move', '대각선 이동', 'Sine', -3, 2, 10, 3, -3, 12),
  r('Cinematic Push In', '시네마틱 전진', 'Cubic', -0.6, 1, 3, 0.4, -2, 18, [], 0.45, 8),
  r('Cinematic Pull Back', '시네마틱 후퇴', 'Quintic', 1, -2, 20, 0, 0, 1, [], -0.6, 8),
  r('Emotional Close Up', '감성 클로즈업', 'Bezier', 0, 0, 4, 0, -2, 23, [[0.28, 0, -0.2, 5]], 0, 9),
  r('Dramatic Reveal', '극적 공개', 'Ease Out', 5, 2, 26, 0, 0, 0, [[0.65, 0.5, 0.5, 5]], -2),
  r('Slow Discovery', '느린 탐색', 'Sine', -4, 1, 10, 2, -3, 16, [[0.6, 0, 0, 12]], 0, 9),
  r('Wide Establishing', '넓은 전경', 'Ease Out', -2, -1, 6, 0, 0, 0, [], 0, 10),
  r('Detail Focus', '세부 초점', 'Cubic', -2, 1, 8, 1, -1, 24, [[0.78, 1, -1, 24]]),
  r('Hero Focus', '주인공 강조', 'Spring', 0, 4, 12, 0, -1, 17, [], 0.7),
  r('Suspense Zoom', '긴장 확대', 'Ease In', 0, 0, 1, 0, -1, 19, [], 0.5, 9),
  r('Final Scene Pull Out', '마지막 장면 후퇴', 'Sine', -1, -2, 18, 0, 0, 0, [[0.82, 0, 0, 0]], 0, 10),
  r('Documentary Pan', '다큐멘터리 팬', 'Smoothstep', -4, -0.6, 11, 4, 0.8, 12),
  r('Historical Photo Motion', '역사 사진 이동', 'Sine', 2, 2, 8, -2, -2, 12, [], -0.8, 8),
  r('Archival Image Zoom', '기록 사진 확대', 'Ease Out', 0, 0, 0, 1, 0, 9, [], 0, 9),
  r('Map Exploration', '지도 탐색', 'Smoothstep', -5, 2, 15, 4, -4, 20, [
    [0.37, -1, -3, 17],
    [0.72, 3, 1, 20]
  ]),
  r('Investigation Focus', '조사 초점', 'Bezier', 3, 0, 9, 0, 1, 21, [[0.36, 2, 0, 11]]),
  r('Evidence Highlight', '근거 강조', 'Spring', 0, 0, 0, 0, 0, 16, [
    [0.16, 0, 0, 0],
    [0.72, 0, 0, 16]
  ]),
  r('Expert Interview', '전문가 인터뷰', 'Smootherstep', 0.2, 0, 1, -0.3, -0.35, 4, [], 0, 10),
  r('Environmental Reveal', '주변 환경 공개', 'Linear', 3, 1, 13, -1, -1, 4),
  r('Technical Detail', '기술 세부', 'Ease In Out', -1, -2, 9, 2, 1, 15, [[0.55, 0, -1, 14]]),
  r('News Report Motion', '뉴스 보도', 'Linear', 1, 0, 4, -1, 0, 5, [], 0, 4),
  r('Fast Push In', '빠른 전진', 'Ease Out', 0, 0, 0, 0, 0, 22, [[0.52, 0, 0, 22]], 0, 2),
  r(
    'Snap Zoom',
    '스냅 줌',
    'Spring',
    0,
    0,
    2,
    0,
    0,
    18,
    [
      [0.2, 0, 0, 2],
      [0.4, 0, 0, 18]
    ],
    0,
    2
  ),
  r(
    'Impact Zoom',
    '충격 확대',
    'Cubic',
    0,
    0,
    1,
    0,
    0,
    11,
    [
      [0.24, 0, 0, 26],
      [0.52, 0, 0, 9]
    ],
    0,
    2
  ),
  r(
    'Whip Pan',
    '휘핑 팬',
    'Quintic',
    -6,
    0,
    17,
    6,
    0,
    17,
    [
      [0.24, -6, 0, 17],
      [0.7, 6, 0, 17]
    ],
    1,
    2
  ),
  r('Controlled Shake', '제어된 흔들림', 'Sine', 0, 0, 6, 0, 0, 9, [], 0, 3),
  r('Handheld Simulation', '핸드헬드', 'Sine', -0.8, 1, 6, 1, -0.7, 6, [], 0.6, 5),
  r('Tracking Follow', '피사체 따라가기', 'Linear', 0, 0, 10, 0, 0, 12),
  r('Dynamic Reframe', '역동적 재구도', 'Spring', -3, 2, 11, 3, -1, 15, [[0.35, -2, 1, 8]], 1, 3),
  r('Direction Change', '방향 전환', 'Sine', -4, 0, 10, -2, -2, 13, [[0.6, 4, 1, 11]], 0, 4),
  r(
    'Speed Ramp Motion',
    '속도 변화',
    'Bezier',
    -3,
    0,
    8,
    2,
    1,
    16,
    [
      [0.45, -2, 0, 9],
      [0.66, 1, 1, 15]
    ],
    0,
    3
  ),
  r('Calm Breathing', '차분한 호흡', 'Sine', 0, 0, 1, 0, 0, 1, [[0.52, 0, -0.2, 4]], 0, 10),
  r('Hopeful Rise', '희망의 상승', 'Sine', 0, 2, 6, 0, -3, 13, [], 0, 8),
  r('Lonely Pull Back', '고독한 후퇴', 'Linear', 2, 0, 14, 0, 0, 0, [], 0, 10),
  r('Inspirational Push', '영감의 전진', 'Smoothstep', -0.3, 1, 4, 0, -2.5, 15, [], 0, 8),
  r('Reflective Drift', '사색의 이동', 'Sine', 2, 1, 6, -2, -0.5, 8, [[0.45, 0, -1, 7]], 0.4, 9),
  r('Warm Memory', '따뜻한 기억', 'Ease Out', -2, 0.5, 6, 2, 0, 9, [], 0.35, 8),
  r('Tension Build', '긴장 고조', 'Ease In', 0, 0, 1, 0, 0, 21, [[0.52, 0, 0, 4]], 0.8, 7),
  r('Emotional Release', '감정의 해소', 'Smoothstep', 0, -1, 16, 0, 0, 2, [[0.25, 0, -1, 18]], 0, 8),
  r('Quiet Ending', '고요한 마무리', 'Smootherstep', 0, 0, 5, 0, 0, 0, [[0.68, 0, 0, 0]], 0, 9),
  r(
    'Dreamlike Float',
    '꿈처럼 부유',
    'Sine',
    -2,
    0,
    10,
    2,
    0,
    10,
    [
      [0.26, -1, -2, 12, 0.5],
      [0.72, 1, 2, 11, -0.5]
    ],
    1,
    9
  )
].map((v, id) => ({
  ...v,
  id,
  category: Math.floor(id / 10),
  source: id === 36 ? 'Video' : 'Image / Video',
  capability: '2D',
  intensity: base.intensity
}))
const style = (
  en: string,
  ko: string,
  pool: number[],
  intensity: number,
  ratio: number,
  speed: number,
  composition: number,
  maxZoom: number
) => ({ en, ko, pool, intensity, ratio, speed, composition: compositions[composition], maxZoom })
export const styles = [
  style('Cinematic Documentary', '시네마틱 다큐', [10, 15, 20, 11, 14], 52, 0.14, 1, 12, 1.25),
  style('Economic Analysis', '경제 분석', [29, 25, 1, 4], 29, 0.42, 0.85, 15, 1.08),
  style('Technology Documentary', '기술 다큐', [28, 14, 16, 3, 27], 46, 0.21, 1, 14, 1.16),
  style('Industrial Documentary', '산업 다큐', [20, 27, 15, 28], 43, 0.18, 0.94, 11, 1.2),
  style('Career Information', '직업 정보', [26, 16, 29, 27], 36, 0.3, 0.92, 13, 1.13),
  style('Educational Lecture', '교육 강의', [26, 1, 29], 24, 0.55, 0.75, 15, 1.08),
  style('Motivational Story', '동기 부여', [41, 43, 17, 12], 54, 0.16, 0.88, 10, 1.18),
  style('Emotional Essay', '감성 에세이', [40, 42, 44, 45, 48], 34, 0.23, 0.72, 7, 1.14),
  style('Historical Documentary', '역사 다큐', [21, 22, 23, 20], 39, 0.19, 0.8, 2, 1.18),
  style('News Analysis', '뉴스 분석', [29, 26, 25], 31, 0.4, 1, 12, 1.09),
  style('TOP Ranking', '순위', [30, 25, 17, 37], 61, 0.22, 1.3, 0, 1.18),
  style('Science Explanation', '과학 해설', [14, 28, 23, 16], 45, 0.3, 0.94, 14, 1.17),
  style('Travel Documentary', '여행 다큐', [15, 20, 9, 27, 49], 59, 0.1, 0.84, 11, 1.24),
  style('Product Review', '제품 리뷰', [16, 17, 28, 3], 50, 0.18, 0.92, 14, 1.21),
  style('YouTube Shorts', '유튜브 쇼츠', [36, 37, 30, 32, 17], 67, 0.08, 1.3, 15, 1.2)
]
export function profile(style: number, k: Preferences = base): Preferences {
  const s = styles[style]
  return {
    ...k,
    style,
    intensity: s.intensity,
    composition: s.composition,
    speed: s.speed,
    staticRatio: s.ratio,
    maxZoom: s.maxZoom
  }
}
export function motion(id: number, k: Preferences, format: Size, duration: number, fps: number, uid: string) {
  const c = createCamera(uid, duration),
    r = routes[id],
    last = duration - 1,
    a = (k.intensity / 52) * Math.min(1, last / (fps * r.min)),
    lo = Math.min(last, k.holdIn + k.delay),
    hi = Math.max(lo, last - k.holdOut)
  const poses = new Map<number, Pose>()
  c.speed = k.speed
  c.seed = k.seed
  c.maxZoom = k.maxZoom
  c.maxPan = format.width * k.tracking.speed
  for (const [time, x, y, z, roll = 0] of r.path) {
    const frame = Math.round(lo + time * (hi - lo))
    poses.set(frame, {
      ...origin(frame),
      uid: uid + '-' + frame,
      x: (x * a * format.width) / 100,
      y: (y * a * format.height) / 100,
      zoom: Math.min(k.maxZoom, 1 + (z * a) / 100),
      rotation: roll * a,
      ease: r.easing
    })
  }
  c.poses = Array.from(poses.values())
  if ((id === 34 || id === 35) && a)
    Object.assign(c.shake, {
      enabled: true,
      frequency: id === 34 ? 5 : 1.8,
      amplitude: a * format.width * (id === 34 ? 0.003 : 0.001),
      rotation: a * 0.25,
      seed: k.seed
    })
  return c
}
