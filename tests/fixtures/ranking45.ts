import { newProject } from '../../src/shared/project'
import { blank, makeItem, metric } from '../../src/shared/ranking/model'
import { makeData } from '../../src/shared/visualization/values'
import { raceData } from './data44'
export const titles = {
  Full_Production: '중장년층이 살펴볼 수 있는 기술직 TOP 10',
  Industry: '미래 산업 기술 순위 테스트',
  Race: '가상 기업의 연도별 순위 변화',
  Shorts: '기술직 TOP 5 테스트',
  Countdown: '기술직 순위 공개 테스트'
}
export type Name = keyof typeof titles
export const names = Object.keys(titles) as Name[]
const trade =
  '산업안전관리|전기설비 유지관리|소방설비|공조냉동|기계설비 유지관리|데이터센터 운영|자동화설비|배관|용접|위험물 관리'.split(
    '|'
  )
const tech =
  '스마트 제조|에너지 저장|차세대 반도체|친환경 모빌리티|우주 통신|양자 센서|서비스 로봇|해상 풍력|디지털 트윈|스마트 농업'.split(
    '|'
  )
const work =
  '작업장 위험 요소 점검|전기설비 상태 확인|소방시설 정기 점검|공조 장치 운전 기록 관리|기계설비 예방 정비|서버실 온도와 전원 관리|로봇 설비 점검|관로 연결과 누출 점검|금속 접합부 점검|보관 시설의 안전 확인'.split(
    '|'
  )
const cert =
  '산업안전기사|전기기사|소방설비기사|공조냉동기계기사|설비보전기사|전기산업기사|자동화설비산업기사|배관기능사|피복아크용접기능사|위험물기능사'.split(
    '|'
  )
const context =
  '생산 라인|전력망|공정 설계|운송 수단|저궤도 위성|정밀 계측|물류 현장|해상 발전소|산업 현장 모사|온실 관리'.split(
    '|'
  )
export function demo45(name: Name) {
  const p = newProject(titles[name]),
    r = blank(p),
    industry = name === 'Industry',
    race = name === 'Race',
    small = name === 'Shorts' || name === 'Countdown'
  r.title = p.name
  r.subtitle = '가상 점수로 구성한 기능 시험'
  r.duration = { Full_Production: 900, Industry: 1200, Race: 300, Shorts: 60, Countdown: 60 }[name]
  if (name === 'Shorts') {
    r.width = 1080
    r.height = 1920
    r.count = 5
    r.vertical = true
    r.style = 18
    r.reveal = 31
  }
  if (name === 'Countdown') {
    r.skip = ['Intro', 'Summary']
    r.reveal = 30
  }
  r.mode = race ? 'Dynamic' : small ? 'Single' : 'Weighted'
  r.voice = race || name === 'Countdown' ? 'None' : 'Local'
  r.category = race ? 5 : industry ? 4 : 0
  if (race) {
    r.skip = ['Intro']
    r.style = 9
  }
  if (industry) r.style = 2
  const labels = race
    ? ['가상 매출']
    : industry
      ? ['가상 시장 규모', '성장률', '확산 지수', '실증 점수', '수요 지수']
      : small
        ? ['가상 점수']
        : ['평균 연봉', '고용 전망', '진입 접근성', '직업 안정성', '근무 환경']
  r.criteria = labels.map((v, i) => ({
    ...metric(
      v,
      labels.length === 1 ? 100 : [30, 25, 15, 20, 10][i],
      !i && !small ? (industry || race ? '억 원' : '만 원') : i === 1 && industry ? '%' : '점'
    ),
    digits: 1
  }))
  const data = race
    ? Array.from({ length: 30 }, (_, j) => raceData[j][1])
    : (industry ? tech : trade).slice(0, r.count)
  r.items = data.map((title, j) => {
    const row = makeItem(
      title,
      Object.fromEntries(
        r.criteria.map((c, k) => [
          c.id,
          !k && !small ? 3600 + 170 * j : industry && k === 1 ? 5 + j * 0.8 : 40 + 5 * j + k
        ])
      )
    )
    row.source = {
      ...row.source,
      status: 'Sample',
      publisher: 'BARA 가상 자료',
      period: race ? '2000–2025' : '2025',
      datasetName: r.title,
      method: '기능 시험'
    }
    if (race)
      row.series = Object.fromEntries(raceData.filter((a) => a[1] === title).map(([y, , v]) => [y, +v]))
    else if (industry) {
      row.forecast = true
      row.series = Object.fromEntries(
        Array.from({ length: 6 }, (_, k) => [2020 + k, 3600 + 170 * j - (5 - k) * (85 + j * 6)])
      )
      row.subtitle = context[j] + ' 분야의 가상 시나리오입니다.'
      row.facts = {
        '활용 분야': context[j] + '에 적용하는 상황을 가정했습니다.',
        '비교 방법': '같은 기간의 가상 시장 규모와 성장률을 비교합니다.',
        '해석 시 주의': '실제 시장 전망이나 투자 판단 자료가 아닙니다.'
      }
    } else if (!small) {
      row.subtitle = work[j]
      row.facts = {
        '주요 업무': work[j] + ' 업무를 예로 들었습니다.',
        '관련 자격증': cert[j],
        '준비 과정': '관심 분야의 응시 요건과 실습 과정을 확인하세요.',
        고려사항: '자격증 취득이 취업을 보장하지 않습니다.'
      }
    }
    return row
  })
  if (race) r.items[1].series['2004'] = r.items[0].series['2004'] = 1100
  r.original = makeData(
    p.id,
    ['이름', ...labels.map((l, k) => l + ' (' + r.criteria[k].unit + ')'), '출처', '기준연도', '검증'],
    r.items.map((i) => [
      i.title,
      ...r.criteria.map((c) => String(i.values[c.id])),
      i.source.publisher,
      i.source.period,
      'Sample'
    ]),
    r.title
  )
  r.original.sources = [r.items[0].source]
  return { r, p }
}
