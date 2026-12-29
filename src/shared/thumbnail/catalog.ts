import { brands } from '../graphics/catalog'
import { brand, type Source, type L } from './model'
const names = [
  'TOP 3 Gold',
  'TOP 5 Modern',
  'TOP 10 Professional',
  'Career Ranking',
  'Salary Ranking',
  'Technology Ranking',
  'Country Ranking',
  'Company Ranking',
  'Premium Countdown',
  'Winner Focus',
  'Stock Market',
  'Financial Report',
  'Economic Analysis',
  'Market Growth',
  'Company Comparison',
  'Price Movement',
  'Future Industry',
  'Currency Analysis',
  'Market Crisis',
  'Investment Education',
  'Career Change',
  'Technical Career',
  'Midlife Career',
  'Career Preparation',
  'Job Comparison',
  'Industrial Career',
  'Qualification Guide',
  'Job Information',
  'Career Roadmap',
  'Employment Guide',
  'Artificial Intelligence',
  'Quantum Computing',
  'Space Industry',
  'Robotics',
  'Data Center',
  'Semiconductor',
  'Computer Technology',
  'Future City',
  'Industrial Automation',
  'Science Explanation',
  'Exam Preparation',
  'Qualification Study',
  'Key Concept',
  'Problem Explanation',
  'Quick Lesson',
  'Computer Education',
  'Programming',
  'Database',
  'Network',
  'Technical Diagram',
  'Classic Documentary',
  'Industrial Documentary',
  'Nature Documentary',
  'Historical Documentary',
  'Economic Documentary',
  'Science Documentary',
  'Travel Documentary',
  'Human Story',
  'Investigation',
  'Cinematic Documentary',
  'Warm Oil Painting',
  'Life Advice',
  'Personal Growth',
  'Inspirational Quote',
  'Quiet Life',
  'Emotional Portrait',
  'New Beginning',
  'Hopeful Morning',
  'Deep Reflection',
  'Calm Minimal',
  'Before After',
  'Left Right',
  'Versus',
  'Two Careers',
  'Two Companies',
  'Product Comparison',
  'Advantages Disadvantages',
  'Technology Comparison',
  'Then Now',
  'Double Portrait',
  'Bold Number',
  'Large Headline',
  'Strong Contrast',
  'Big Arrow',
  'Focus Circle',
  'Surprise Reveal',
  'Speed Lines',
  'Spotlight Subject',
  'Premium Gold',
  'Modern Geometric',
  'Shorts Professional',
  'Shorts Ranking',
  'Shorts Education',
  'Shorts Quote',
  'Shorts Economy',
  'Shorts Technology',
  'Shorts Career',
  'Shorts Minimal',
  'Shorts Emotional',
  'Shorts Custom Brand'
]
const korean =
  '골드 3위권|모던 5위권|전문 순위 10|직업 순위|급여 순위|기술 순위|국가 순위|기업 순위|고급 카운트다운|우승자 강조|주식 시장|재무 보고|경제 분석|시장 성장|기업 비교|가격 동향|미래 산업|통화 분석|시장 위기|투자 교육|이직|기술직|중장년 직업|취업 준비|직업 비교|산업 직군|자격증 안내|직업 정보|진로 설계|취업 안내|인공지능|양자컴퓨팅|우주 산업|로봇|데이터센터|반도체|컴퓨터 기술|미래 도시|산업 자동화|과학 설명|시험 준비|자격 공부|핵심 개념|문제 풀이|빠른 학습|컴퓨터 교육|프로그래밍|데이터베이스|네트워크|기술 도해|클래식 다큐|산업 다큐|자연 다큐|역사 다큐|경제 다큐|과학 다큐|여행 다큐|인물 이야기|탐사|영화풍 다큐|따뜻한 유화|인생 조언|개인 성장|영감의 한마디|조용한 삶|감성 인물|새로운 출발|희망의 아침|깊은 성찰|차분한 미니멀|전후|좌우|대결|두 직업|두 기업|제품 비교|장단점|기술 비교|과거와 현재|두 인물|굵은 숫자|대형 제목|강한 대비|큰 화살표|원형 강조|깜짝 공개|속도선|스포트라이트|프리미엄 골드|모던 기하|전문 쇼츠|순위 쇼츠|교육 쇼츠|인용 쇼츠|경제 쇼츠|기술 쇼츠|직업 쇼츠|미니멀 쇼츠|감성 쇼츠|브랜드 쇼츠'.split(
    '|'
  )
export const layouts = [
  'Left portrait',
  'Right portrait',
  'Center',
  'Number',
  'Split',
  'Before / after',
  'VS',
  'Duo',
  'Trio',
  'Full',
  'Top',
  'Behind',
  'Layers',
  'Diagonal',
  'Focus',
  'Data',
  'Rank',
  'Portrait',
  'Cinema',
  'Custom'
]
const matrix = [
  [3, 4, 16, 1, 15, 8, 7, 6, 12, 14],
  [15, 0, 4, 13, 6, 1, 10, 8, 2, 11],
  [1, 0, 17, 10, 8, 13, 16, 14, 12, 4],
  [14, 1, 9, 13, 8, 0, 12, 18, 4, 10],
  [10, 0, 1, 12, 4, 14, 13, 15, 7, 8],
  [18, 13, 9, 2, 4, 1, 8, 17, 10, 11],
  [17, 0, 1, 2, 10, 14, 4, 9, 18, 11],
  [5, 4, 6, 7, 8, 12, 13, 10, 11, 2],
  [3, 10, 4, 1, 0, 12, 13, 14, 16, 8],
  [0, 16, 1, 2, 15, 10, 13, 18, 17, 19]
]
export const profiles = brands.map((b, i) =>
  brand.parse({
    ...b,
    ...(i === 7
      ? { font: 'Noto Serif KR', text: '#fff1d3', background: '#392419', accent: '#ffcf8e' }
      : i === 4
        ? { background: '#081d39', accent: '#ffdb32' }
        : {})
  })
)
const bindings = [4, 2, 4, 10, 3, 5, 7, 0, 9, 11]
const patterns: L['pattern'][] = [
  'Rays',
  'Grid',
  'Stripes',
  'Orbits',
  'Dots',
  'Vignette',
  'Paper',
  'Split',
  'Speed',
  'Light'
]
export const templates = names.map((name, i) => {
  const category = Math.floor(i / 10),
    index = i % 10,
    layout = matrix[category][index],
    profile = profiles[bindings[category]]
  return {
    id: i + 1,
    version: 1,
    name,
    ko: korean[i],
    category,
    index,
    layout,
    description: name + ' · ' + layouts[layout],
    ratio: category === 9 ? '9:16' : '16:9',
    profile,
    pattern: patterns[(category + index * 3) % 10],
    editable: ['Photo', 'Headline', 'Graphic', 'Surface', 'Accent'],
    capabilities: ['Canvas2D'],
    safe: 0.06,
    preview: 'live'
  }
})
export const numbers = (s: string): string[] =>
  s.match(/\d+(?:[.,]\d+)*(?:%|위|명|대|원|만|억|년|배|회|강|달러|시간|[kKMG]?[hH]z)?/g) ?? []
export const facts = (s: Source) =>
  [s.title, s.description, s.script, s.series, ...s.ranking, ...s.numbers].join(' ')
export function rank(s: Source) {
  return s.title.match(/TOP\s*(\d+)/i)?.[1] || String(s.ranking.length || '')
}
export function recommend(s: Source) {
  const t = s.title || s.script
  return s.short
    ? 92
    : /습관|인생|성장|마음/.test(t)
      ? 61
      : /자격|기사|학습|시험/.test(t)
        ? 43
        : /기술직|직업|취업/.test(t)
          ? 21
          : rank(s)
            ? 3
            : /양자|과학|기술/.test(t)
              ? 32
              : /경제|금융|시장/.test(t)
                ? 11
                : 51
}
export function copy(s: Source) {
  const head = (s.title || s.script.split(/[.!?\n]/)[0] || s.description).trim(),
    top = rank(s)
  const core = head
    .replace(/새롭게 준비할 수 있는 |에 대해 알아보는 |에 대한 |의 모든 것/g, '')
    .replace(/대에 /, '대 ')
    .replace(/\s*TOP\s*\d+/i, '')
    .trim()
  const ko = /[가-힣]/.test(head),
    n = top ? 'TOP ' + top : numbers(head)[0] || s.numbers[0] || ''
  const lead = core
      .split(/\s+/)
      .slice(0, 4)
      .join(' ')
      .replace(/[.。…!！?？]+$/u, '')
      .trimEnd(),
    key = s.keywords[0] || core.split(' ').at(-1) || ''
  const options = /작은 습관이 인생을 바꾸는 이유/.test(head)
    ? ['작은 습관의 힘', '인생을 바꾸는 하루', '오늘부터 달라질 수 있다']
    : /50대.*기술직/.test(head)
      ? ['50대 기술직', '지금부터 준비할 기술직', '두 번째 직업을 찾는다면']
      : ko
        ? [core, lead + '의 핵심', lead + '?']
        : [core, lead + ' in focus', lead + '?']
  const list = [
    ...options,
    n && !lead.includes(n) ? n + ' · ' + lead : head,
    s.ranking.length > 1 && !s.hideWinner ? s.ranking.slice(0, 2).join(' vs ') : lead,
    [core, top && n].filter(Boolean).join(' '),
    ...(ko
      ? [key + ' 알아보기', lead + ' 이야기', lead + '의 변화', key + ' 핵심 정리']
      : [key + ' explained', 'Inside ' + lead, lead + ' ahead', key + ' essentials'])
  ]
  return list
    .map((main, i) => ({
      main,
      secondary: core,
      support: s.series,
      highlight: key,
      numbers: numbers(main),
      layout: layouts[i],
      palette: recommend(s),
      claim: head,
      source: s.references,
      verification: 'Review'
    }))
    .filter(
      (v) =>
        v.main &&
        head &&
        !/무조건|보장|100%\s*성공|반드시|guarantee/i.test(v.main) &&
        (!s.hideWinner || !s.ranking[0] || !v.main.includes(s.ranking[0]))
    )
}
export const backgroundPrompt = (s: Source, subject: string, side: string) => ({
  prompt: [
    s.title,
    s.keywords.join(', '),
    subject,
    s.short ? 'vertical portrait' : 'cinematic widescreen',
    'editorial photograph, subject on ' +
      side +
      ', clean negative space opposite for headline, soft rim light, no text'
  ].join(', '),
  negative: 'text, letters, numbers, logo, watermark, captions, typography'
})
