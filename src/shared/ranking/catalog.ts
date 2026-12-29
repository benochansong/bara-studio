import { brands } from '../graphics/catalog'
import { fx, uid, type GraphicAnimation, type Layer } from '../graphics/model'
import type { RankingProject as R } from './model'
const pair = (a: string[], b: string) => a.map((name, i) => [name, b.split('|')[i]])
export const categories = pair(
  [
    'Career Ranking',
    'Salary Ranking',
    'Qualification Ranking',
    'Technology Ranking',
    'Industry Ranking',
    'Company Ranking',
    'Country Ranking',
    'Economic Ranking',
    'Financial Ranking',
    'Science Ranking',
    'Historical Ranking',
    'Product Ranking',
    'Education Ranking',
    'Lifestyle Ranking',
    'Travel Ranking',
    'Sports Statistics Ranking',
    'Environmental Ranking',
    'Future Trends Ranking',
    'Entertainment Ranking',
    'Custom Ranking'
  ],
  '직업|연봉|자격증|기술|산업|기업|국가|경제|금융|과학기술|역사|제품|교육|생활|여행|스포츠|환경|미래 전망|엔터테인먼트|사용자 지정'
)
export const fields = pair(
  'Work|Industry|Skills|Qualification|Training|Preparation|Entry salary|Average salary|Median salary|Experienced salary|Outlook|Requirements|Advantages|Challenges|Workplace|Reference year|Resources|Source|Duties|Summary'.split(
    '|'
  ),
  '업무|산업|필요 역량|관련 자격증|교육 과정|준비 기간|신입 연봉|평균 연봉|중위 연봉|경력별 연봉|고용 전망|진입 조건|장점|어려운 점|근무 환경|조사 기준연도|관련 자료|출처|주요 업무|핵심 요약'
)
export const suggested = pair(
  'Work|Annual salary|Qualification|Application|Growth|Revenue|Population|GDP|Return|Discovery|Period|Price|Curriculum|Features|Destination|Record|Emissions|Forecast|Views|Note'.split(
    '|'
  ),
  '주요 업무|연봉|자격증|응용|성장률|매출|인구|국내총생산|수익률|발견|시기|가격|교과 과정|특징|목적지|기록|배출량|예상치|조회수|참고'
)
export const layouts = pair(
  [
    'Full Screen Image',
    'Left Image Right Information',
    'Right Image Left Information',
    'Center Portrait',
    'Split Information',
    'Data Focus',
    'Chart Focus',
    'Timeline Focus',
    'Comparison Focus',
    'Documentary Layout',
    'News Layout',
    'Minimal Card',
    'Industrial Report',
    'Premium Ranking',
    'Vertical Shorts'
  ],
  '전체 이미지|왼쪽 이미지|오른쪽 이미지|중앙 인물|분할 정보|데이터 강조|차트 강조|시간순|비교 강조|다큐멘터리|뉴스|간결한 카드|산업 보고서|고급 순위|세로 쇼츠'
)
export const styles = pair(
  [
    'Economic Documentary',
    'Career Information',
    'Industrial Technology',
    'Professional News',
    'Financial Analysis',
    'Science Documentary',
    'Future Technology',
    'Premium Gold',
    'Modern Minimal',
    'Dark Professional',
    'Bright Education',
    'Fast Countdown',
    'Cinematic Ranking',
    'World Statistics',
    'Data Visualization',
    'Inspirational Story',
    'Luxury Ranking',
    'Simple Information',
    'YouTube Shorts',
    'Custom Brand'
  ],
  '경제 다큐|직업 정보|산업 기술|전문 뉴스|금융 분석|과학 다큐|미래 기술|프리미엄 골드|모던 미니멀|다크 프로|밝은 교육|빠른 공개|시네마 순위|세계 통계|데이터 시각화|영감 이야기|럭셔리|간결한 정보|유튜브 쇼츠|맞춤 브랜드'
)
const colors =
  '77D4EB 73F0CE FFB36A 8EBCFF 84E3AE 94C7F4 6DEBF7 F8D488 283639 A8BAC9 113A92 FDAC64 E9CCAC 66E3EA A19DFF FEA284 FFD686 0A6974 F4E872 81BCFF'.split(
    ' '
  )
export function brand(r: R) {
  const light = [8, 10, 17].includes(r.style)
  return {
    ...brands[r.style % brands.length],
    name: styles[r.style][0],
    background: light ? '#F1F5F9' : ['#0C1626', '#0A1C28', '#111929', '#151320'][r.style % 4],
    text: light ? '#172439' : '#F6F8FC',
    accent: r.accent || '#' + colors[r.style],
    intensity: r.intensity
  }
}
const names = pair(
  [
    'Clean Number',
    'Modern Slide',
    'Minimal Fade',
    'Corporate Reveal',
    'News Countdown',
    'Documentary Rank',
    'Professional Badge',
    'Precision Line',
    'Simple Scale',
    'Elegant Number',
    'Cinematic Zoom',
    'Dark Reveal',
    'Golden Light',
    'Spotlight Reveal',
    'Dramatic Scale',
    'Shadow Entrance',
    'Slow Discovery',
    'Metallic Reveal',
    'Cinematic Sweep',
    'Grand Entrance',
    'Digital Counter',
    'Data Scan',
    'HUD Reveal',
    'Cyber Grid',
    'Circuit Animation',
    'Digital Glitch',
    'Matrix Grid',
    'Technology Pulse',
    'Pixel Build',
    'Futuristic Panel',
    'Impact Zoom',
    'Fast Slide',
    'Bounce Reveal',
    'Spin Entrance',
    'Speed Lines',
    'Motion Burst',
    'Split Screen',
    'Flip Number',
    'Energy Ring',
    'Dynamic Badge',
    'Bronze Reveal',
    'Silver Reveal',
    'Gold Reveal',
    'Champion Badge',
    'Trophy Reveal',
    'Crown Entrance',
    'Winner Spotlight',
    'Luxury Gold',
    'Epic Winner',
    'Final Countdown'
  ],
  '정돈된 숫자|모던 슬라이드|간결한 페이드|기업 공개|뉴스 카운트다운|다큐 순위|전문 배지|정밀선|기본 확대|우아한 숫자|시네마 줌|암전 공개|황금빛|스포트라이트|극적 확대|그림자 등장|서서히 발견|금속 질감|시네마 스윕|대형 등장|디지털 카운터|데이터 스캔|계기판|사이버 격자|회로|디지털 간섭|점 격자|기술 맥동|픽셀 조립|미래 패널|충격 줌|빠른 슬라이드|바운스|회전 등장|속도선|방사형|화면 분할|뒤집기|에너지 고리|역동적 배지|동상|은상|금상|챔피언 배지|트로피|왕관|우승 조명|럭셔리 골드|장엄한 우승|최종 카운트다운'
)
const effects = [
  2, 5, 1, 12, 21, 10, 6, 18, 13, 17, 14, 16, 19, 25, 22, 3, 11, 20, 4, 15, 9, 12, 26, 7, 27, 15, 11, 30, 6,
  2, 22, 4, 7, 15, 5, 8, 12, 14, 29, 21, 13, 19, 20, 8, 6, 21, 25, 17, 22, 9
]
const shapes: Layer['shape'][] = [
  'Divider',
  'Rectangle',
  'Circle',
  'Corner Marker',
  'Ring',
  'Bracket',
  'Badge',
  'Divider',
  'Diamond',
  'Arc',
  'Ring',
  'Ellipse',
  'Star',
  'Circle',
  'Triangle',
  'Banner',
  'Arc',
  'Polygon',
  'Rectangle',
  'Ribbon',
  'Rectangle',
  'Divider',
  'Target Marker',
  'Rectangle',
  'Connector',
  'Dashed Line',
  'Circle',
  'Ring',
  'Rectangle',
  'Bracket',
  'Polygon',
  'Banner',
  'Circle',
  'Star',
  'Divider',
  'Triangle',
  'Rectangle',
  'Diamond',
  'Ring',
  'Badge',
  'Ring',
  'Ring',
  'Ring',
  'Badge',
  'Custom Path',
  'Custom Path',
  'Circle',
  'Diamond',
  'Star',
  'Arc'
]
export const reveals = names.map(([name, ko], i) => ({
  id: 'rank-' + (i + 1),
  name,
  ko,
  category: Math.floor(i / 10),
  effect: fx[effects[i]],
  shape: shapes[i],
  seconds: [0.57, 1.05, 0.82, 0.4, 0.93][Math.floor(i / 10)] + (i % 3) * 0.05,
  camera: [0, 6, 2, 4, 1][i % 5],
  slot: i >= 40 ? 'Winner' : 'Reveal',
  ratios: ['16:9', '9:16', '1:1']
}))
export function motion(
  property: GraphicAnimation['property'],
  values: number[],
  frames: number
): GraphicAnimation {
  return {
    id: uid(),
    property,
    enabled: true,
    loop: false,
    reverse: false,
    stretch: 1,
    delay: 0,
    keys: values.map((value, i) => ({
      id: uid(),
      mode: 'ease-out',
      frame: Math.round((i * Math.max(values.length - 1, frames)) / (values.length - 1)),
      value
    }))
  }
}
export function ornament(i: number, tall: boolean, duration: number, accent: string): Partial<Layer>[] {
  const p = reveals[i],
    ring = ['Ring', 'Arc', 'Ellipse', 'Circle'].includes(p.shape)
  const motif: Partial<Layer> = {
    shape: p.shape,
    role: 'motif',
    effect: 'Fade In',
    x: 0.5,
    y: 0.347,
    w: tall ? 0.55 : 0.28,
    h: tall ? 0.31 : 0.495,
    outline: true,
    stroke: accent,
    strokeWidth: 5,
    opacity: 0.4,
    channels: [motion('rotation', [(i % 2 ? -1 : 1) * (12 + i * 2), 0], duration)]
  }
  if (p.shape === 'Custom Path') {
    const path =
      i === 44
        ? [
            [0.22, 0],
            [0.78, 0],
            [0.73, 0.46],
            [0.55, 0.67],
            [0.55, 0.84],
            [0.8, 0.9],
            [0.8, 1],
            [0.2, 1],
            [0.2, 0.9],
            [0.45, 0.84],
            [0.45, 0.67],
            [0.27, 0.46]
          ]
        : [
            [0, 0.16],
            [0.27, 0.47],
            [0.5, 0],
            [0.73, 0.47],
            [1, 0.16],
            [0.85, 1],
            [0.15, 1]
          ]
    return [
      {
        ...motif,
        points: path.map(([x, y]) => ({ x, y })),
        closed: true,
        w: tall ? 0.17 : 0.075,
        h: 0.1,
        y: 0.17,
        outline: false,
        opacity: 1,
        effect: 'Drop In',
        fill: accent
      }
    ]
  }
  if ([23, 26, 28].includes(i))
    return Array.from({ length: 5 }, (_, j) => ({
      ...motif,
      x: 0.2,
      y: 0.18 + j * 0.085,
      w: i === 26 ? 0.012 : 0.065,
      h: i === 26 ? 0.02 : 0.065,
      repeat: 9,
      dx: 0.075,
      stagger: 1,
      delay: j,
      effect: 'Pop In' as const,
      opacity: 0.18
    }))
  if ([7, 0, 18, 21, 25, 34].includes(i))
    return Array.from({ length: i === 34 ? 7 : i === 7 ? 2 : 1 }, (_, j) => ({
      ...motif,
      x: 0.5,
      y: 0.52 - j * 0.023,
      h: 0.003,
      w: 0.52,
      opacity: 0.68,
      channels: [
        motion('w', [0.01, 0.52 - j * 0.03], duration + j),
        motion('y', [i === 21 ? 0.16 : 0.56, 0.52 - j * 0.023], duration)
      ]
    }))
  if (i === 35)
    return Array.from({ length: 12 }, (_, j) => ({
      ...motif,
      x: 0.5 + 0.23 * Math.cos((j * Math.PI) / 6),
      y: 0.35 + 0.24 * Math.sin((j * Math.PI) / 6),
      rotation: 30 * j,
      w: 0.014,
      h: 0.03,
      channels: [motion('scale', [0.1, 1.35, 1], duration + j)]
    }))
  if ([1, 15, 31, 36, 37].includes(i))
    return [-1, 1].map((sign) => ({
      ...motif,
      x: 0.5 + sign * 0.27,
      w: 0.04,
      h: 0.29,
      outline: false,
      channels: [
        motion('x', [0.5 + sign * 0.49, 0.5 + sign * 0.27], duration),
        motion('rotation', [sign * (i === 37 ? 180 : 9), sign * 10], duration)
      ]
    }))
  if (ring) motif.channels!.push(motion('progress', [0.02, 1], duration))
  if (i >= 40 || i === 38)
    return [
      motif,
      {
        ...motif,
        w: tall ? 0.61 : 0.31,
        h: tall ? 0.34 : 0.55,
        dash: [6, 12],
        strokeWidth: 3,
        channels: [motion('rotation', [35 + i, 0], duration * 2)]
      }
    ]
  return [motif]
}
