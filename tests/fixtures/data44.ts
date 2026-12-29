import { newProject, defaults } from '../../src/shared/project'
import { analyze } from '../../src/shared/graphics/director'
import { brands } from '../../src/shared/graphics/catalog'
import { makeGraphic, approve, applyCharts } from '../../src/shared/visualization/compiler'
import { chart, type ChartDocument as C, type Kind } from '../../src/shared/visualization/model'
import { makeData } from '../../src/shared/visualization/values'
import { prepareRace, raceFrame } from '../../src/shared/visualization/race'
import { expect } from 'vitest'
export const sizes = {
  Career: 27000,
  Industry: 36000,
  BarChartRace: 9000,
  FinancialChart: 5400,
  Shorts: 1800,
  BarChart: 300,
  LineChart: 300,
  DonutChart: 300,
  NumberCounter: 300,
  MapVisualization: 300,
  Infographic: 300
}
export type Name = keyof typeof sizes
export const salaries = [3500, 4200, 5100, 6300, 7200].map((v, i) => [
  '직업 ' + String.fromCharCode(65 + i),
  String(v * 10000)
])
const list = (n: number, f: (i: number) => string[]) => Array.from({ length: n }, (_, i) => f(i))
export const raceData = list(26, (i) => [String(2000 + i)]).flatMap(([year], i) =>
  list(30, (j) => [
    year,
    '가상기업 ' + String(j + 1).padStart(2, '0'),
    String(Math.round(480 + 9 * i + 170 * Math.cos(0.54 * i + j * 0.4) + 115 * Math.sin(0.27 * i + j * 1.7)))
  ])
)
export function demo(name: Name) {
  const tall = name === 'Shorts',
    length = sizes[name],
    p = newProject(
      name === 'Career'
        ? '앞으로 주목할 기술직 TOP 10'
        : name === 'Industry'
          ? '미래 산업 시장의 변화'
          : name === 'BarChartRace'
            ? '2000년부터 2025년까지의 가상 기업 순위 변화'
            : 'Data ' + name,
      tall ? { ...defaults, width: 1080, height: 1920 } : defaults
    )
  const a = analyze(p),
    plans = []
  const series = list(12, (i) => [
    String(2014 + i),
    String(Math.round(45 + 12 * i + 19 * Math.sin(i))),
    String(Math.round(48 + 7 * i + 12 * Math.cos(i)))
  ])
  const donut = [
    ['설계', '31'],
    ['제조', '28'],
    ['검사', '20'],
    ['운영', '15'],
    ['기타', '6']
  ]
  const finance = list(60, (i) => {
    const open = 130 + Math.round(13 * Math.sin(i * 0.22)) + i,
      close = open + Math.round(6 * Math.cos(i * 1.462))
    return [
      new Date(Date.UTC(2025, 0, i + 1)).toISOString().slice(0, 10),
      String(open),
      String(Math.max(open, close) + 4),
      String(Math.min(open, close) - 4),
      String(close),
      String(250 + Math.round(85 * Math.cos(i)))
    ]
  })
  const geo = [
    ['서울', 126.978, 37.566, 39],
    ['대전', 127.385, 36.35, 21],
    ['광주', 126.852, 35.16, 12],
    ['부산', 129.076, 35.18, 31],
    ['강릉', 128.876, 37.752, 17]
  ] as const
  const ten = [
    ...salaries,
    ...[3900, 4650, 5450, 5900, 6750].map((v, j) => [
      '직업 ' + String.fromCharCode(70 + j),
      String(v * 10000)
    ])
  ].sort((a, b) => +b[1] - +a[1])
  const chapters: Record<Name, string[]> = {
    Career: [
      '전체',
      '경력',
      '자격',
      '분야',
      '비교',
      '연봉',
      '초임',
      '구간',
      '상위',
      '경력',
      '하위',
      '분야',
      '비교',
      '연봉',
      '종합'
    ],
    Industry: [
      '추세',
      '매출',
      '성장',
      '국가',
      '점유',
      '선',
      '순위',
      '종합',
      '매출',
      '추세',
      '성장',
      '국가',
      '점유',
      '선',
      '순위',
      '종합',
      '추세',
      '매출',
      '성장',
      '종합'
    ],
    BarChartRace: ['순위'],
    FinancialChart: ['금융'],
    Shorts: ['비교', '연봉', '월별'],
    BarChart: ['월별'],
    LineChart: ['선'],
    DonutChart: ['분야'],
    NumberCounter: ['연봉'],
    MapVisualization: ['지도'],
    Infographic: ['종합']
  }
  const scenes = chapters[name],
    len = length / scenes.length
  for (const [i, id] of scenes.entries()) {
    const panel = (kind: Kind, title: string, opts: Partial<C> = {}) => ({
      ...chart(kind, title),
      span: Math.min(len, 180),
      easing: 'Out' as const,
      ...opts
    })
    let rows = salaries,
      headers = ['직업', '연봉'],
      charts = [
        panel('Horizontal', '직업별 연봉 비교', {
          unit: '원',
          stagger: 11,
          subtitle: '직업 A – E    /    세전 연간 금액'
        })
      ]
    switch (id) {
      case '순위': {
        rows = raceData
        headers = ['연도', '기업', '매출']
        const c = panel('Race', '가상 기업 순위 변화', {
          subtitle: 'TOP 10    /    매출 · 억 원',
          ys: [1, 2],
          span: len,
          easing: 'Linear',
          dynamic: true
        })
        const race = prepareRace(makeData(p.id, headers, rows), c)
        for (let j = 0; j < 26; j++) {
          const expected = rows
            .slice(30 * j, 30 * j + 30)
            .sort((a, b) => +b[2] - +a[2] || a[1].localeCompare(b[1]))
            .slice(0, 10)
          expect(raceFrame(race, c, j / 25).items.map((r) => [r.id, r.value])).toEqual(
            expected.map((r) => [r[1], +r[2]])
          )
        }
        charts = [c]
        break
      }
      case '금융':
        rows = finance
        headers = ['날짜', '시가', '고가', '저가', '종가', '거래량']
        charts = [
          panel('Candle', '가상 종목  ·  가격과 거래량', {
            subtitle: 'KRW    /    5일 이동평균    /    종가 · 수익률 · 지수',
            ys: [1, 2, 3, 4, 5],
            unit: '원',
            span: len,
            easing: 'Linear'
          })
        ]
        break
      case '지도':
        rows = geo.map(([k, , , v]) => [k, String(v)])
        headers = ['지역', '개수']
        charts = [
          panel('Map', '지역별 사업장 분포', {
            subtitle: '다섯 도시  /  원의 크기는 가상 사업장 수',
            geo: geo.map(([key, x, y]) => ({ key, paths: [[[x, y]]] })),
            mapMode: 'Bubble',
            unit: '개'
          })
        ]
        break
      case '전체':
      case '상위':
      case '하위':
        rows = id === '전체' ? ten : id === '상위' ? ten.slice(0, 5) : ten.slice(5)
        charts = [
          panel(
            'Horizontal',
            id === '전체'
              ? '앞으로 주목할 기술직 TOP 10'
              : id === '상위'
                ? '상위 다섯 직업'
                : '나머지 다섯 직업',
            { unit: '원', span: 900, stagger: 55, subtitle: '가상 직업 A – J    /    세전 연봉 기준' }
          )
        ]
        break
      case '초임':
        rows = ten.map(([k, v]) => [k, String(+v * 0.8)])
        headers = ['직업', '초임']
        charts = [
          panel('Lollipop', '직업별 초임 비교', {
            unit: '원',
            span: 660,
            subtitle: '가상 연봉의 80%로 설정한 시험 자료'
          })
        ]
        break
      case '월별':
        rows = [...salaries].reverse()
        break
      case '비교':
        charts = [
          panel('Bar', '직업별 연봉 비교', {
            unit: '원',
            stagger: 16,
            subtitle: '연간 세전    /    평균 금액'
          })
        ]
        break
      case '자격':
        headers = ['직업', '자격']
        rows = salaries.map(([k], j) => [k, '가상 자격 과정 ' + (j + 1)])
        charts = [panel('Card', '직업별 자격 과정')]
        break
      case '연봉':
        charts = [
          panel('Counter', '연봉 알아보기', { unit: '원', offset: 2, limit: 1, subtitle: '세전 연간 금액' })
        ]
        break
      case '경력':
        rows = list(6, (j) => [j + '년', String(3500 + j * 550)])
        headers = ['경력', '연봉']
        charts = [panel('Line', '경력별 연봉 변화', { unit: '만 원' })]
        break
      case '구간':
        rows = salaries.map(([k, v]) => [k, v, String(+v + 10000000)])
        headers = ['직업', '하한', '상한']
        charts = [panel('Range', '세전 연봉 범위', { unit: '원', ys: [1, 2] })]
        break
      case '국가':
        rows = donut.map(([, v], j) => ['국가 ' + String.fromCharCode(65 + j), v])
        headers = ['국가', '시장 규모']
        charts = [panel('Lollipop', '국가별 시장 규모', { unit: '억 원' })]
        break
      case '점유':
      case '분야':
        rows = donut
        headers = ['분야', '비중']
        charts = [
          panel('Donut', id === '점유' ? '분야별 시장 점유율' : '업무 분야 구성비', {
            unit: '%',
            subtitle: '분류별 비중   /   전체 100%'
          })
        ]
        break
      case '종합': {
        const career = name === 'Career'
        rows = career ? salaries : donut
        headers = career ? ['직업', '연봉'] : ['분야', '비중']
        const unit = career ? '원' : '%'
        charts = [
          panel('Horizontal', career ? '직업별 비교' : '산업 분야 비교', { unit }),
          panel(career ? 'Bar' : 'Donut', career ? '세전 연간 금액' : '시장 구성비', { unit }),
          panel('Counter', '첫 번째 항목', { unit, limit: 1 }),
          panel('Lollipop', '항목별 분포', { unit })
        ]
        break
      }
      default: {
        rows = series
        headers = ['연도', '기업 A', '기업 B']
        if (id === '성장') {
          rows = series.slice(1).map(([k, v], j) => [k, String((+v / +series[j][1] - 1) * 100)])
          headers = ['연도', '증감률']
        }
        charts = [
          panel(
            id === '선' ? 'MultiLine' : id === '매출' ? 'Grouped' : id === '성장' ? 'Bar' : 'Area',
            id === '성장' ? '연도별 증감률' : id === '매출' ? '기업별 매출 비교' : '미래 산업 시장의 변화',
            {
              ys: ['선', '매출'].includes(id) ? [1, 2] : [1],
              digits: id === '성장' ? 1 : 0,
              unit: id === '성장' ? '%' : '억 원',
              subtitle: '2014 – 2025    /    가상 산업',
              span: Math.min(len, 270)
            }
          )
        ]
      }
    }
    if (name === 'Career') {
      for (const c of charts) {
        c.span = Math.max(c.span, 450)
        if (id === '연봉' && i > 8) c.offset = 4
      }
      if (i === 9) {
        rows = list(6, (j) => [j + '년', String(4200 + j * 300)])
        charts[0].title = '직업 B · 경력별 연봉 변화'
      }
      if (i === 11) {
        rows = [
          ['설계', '18'],
          ['제조', '21'],
          ['검사', '34'],
          ['운영', '19'],
          ['기타', '8']
        ]
        charts[0].title = '직업 B · 업무 구성비'
      }
    }
    const d = makeData(p.id, headers, rows, id)
    Object.assign(d.sources[0], { publisher: 'BARA STUDIO', period: '시각화 시험 자료', status: 'Sample' })
    const brand = {
      ...brands[0],
      background: '#101C33',
      text: '#F3F8FF',
      accent: '#42DCC7',
      secondary: '#6CA3FF',
      radius: 10
    }
    plans.push(approve(makeGraphic(a, d, charts, i * len, len, true, brand)))
  }
  return applyCharts(p, plans)
}
