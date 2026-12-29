import { brands } from '../graphics/catalog'
import { chart, kinds, type Kind, type VisualizationDataset as D, type ChartDocument as C } from './model'
import { needed, series } from './validation'
const labels =
  '세로 막대|가로 막대|묶은 막대|누적 막대|100% 누적 막대|선|다중 선|영역|누적 영역|원형|도넛|산점도|거품|방사형|히스토그램|폭포|깔때기|트리맵|열 지도|상자 수염|범위|기울기|롤리팝|게이지|목표 대비|그림 문자|연표|간트|캔들|순위 경주|카운터|지도|시가·고가·저가·종가|정보 카드'.split(
    '|'
  )
export const kindName = (k: Kind, ko: boolean) => (ko ? labels[kinds.indexOf(k)] : k)
const styles =
  'BARA Professional|Modern Economy|Financial Report|Dark Trading|Clean Business|Technology Blue|Industrial Report|Documentary|Minimal White|Minimal Dark|Premium Gold|Educational|Science Future|News Analysis|Warm Storytelling|Creative Color|Government Statistics|YouTube Ranking|YouTube Shorts|Custom Brand'.split(
    '|'
  )
export const themes = styles.map((name, i) => {
  const [bg, accent, second] =
    '101C33 42DCC7 6CA3FF|162444 74C6FF F9C56B|F0F4FA 0656B3 1A806C|11141D 33EBAA F28380|F5F8FA 07599A 6132DF|071B38 50C8FF 5997FF|222832 FEC95E 48E7D9|18252A C4DC8F F6B37F|FFFFFF 3547AF 006B69|15171D 99AEF4 F58FA5|201E25 F5CB78 E88B61|FFF8EB C3452B 106B79|122134 A4AAFF 8AE6C9|102653 66B7FF F66477|38232B F8BEA1 E49AA5|251338 F793EF 73D3FF|F4F6FA 123E9C 077F72|1C1535 F6D661 F393C4|161729 77EBD9 9FA1F9|17191F 699DFD 3FE3DC'
      .split('|')
      [i].split(' ')
  return {
    ...brands[0],
    id: 'data-' + i,
    name,
    channelName:
      '전문 방송|현대 경제|금융 보고|어두운 거래 화면|기업 보고|기술 블루|산업 보고|다큐멘터리|간결한 흰색|간결한 검정|프리미엄 골드|교육|미래 과학|뉴스 분석|따뜻한 이야기|창의적 색상|공공 통계|유튜브 순위|유튜브 쇼츠|사용자 브랜드'.split(
        '|'
      )[i],
    background: '#' + bg,
    primary: '#' + bg,
    accent: '#' + accent,
    secondary: '#' + second,
    text: [2, 4, 8, 11, 16].includes(i) ? '#101B32' : '#F3F8FF',
    radius: i % 3 === 0 ? 4 : 14
  }
})
export const templates = [
  ['Annual Revenue', '연간 매출', 'Bar'],
  ['Monthly Performance', '월간 실적', 'Line'],
  ['Revenue Growth', '매출 성장', 'Bar+Counter'],
  ['Market Share', '시장 점유율', 'Donut'],
  ['Company Comparison', '기업 비교', 'Grouped'],
  ['Sales Ranking', '판매 순위', 'Horizontal'],
  ['Customer Growth', '고객 증가', 'Area+Counter'],
  ['Business Overview', '사업 개요', 'Bar+Donut'],
  ['Annual Report', '연차 보고서', 'Line+Bar'],
  ['Key Metrics', '핵심 지표', 'Counter+Counter'],
  ['Salary Ranking', '연봉 순위', 'Horizontal+Counter'],
  ['Career Comparison', '직업 비교', 'Grouped+Range'],
  ['Salary Range', '연봉 범위', 'Range'],
  ['Starting Salary', '초임', 'Counter'],
  ['Experience Growth', '경력별 성장', 'Line+Range'],
  ['Job Outlook', '고용 전망', 'Slope'],
  ['Education Period', '교육 기간', 'Gantt'],
  ['Qualification Path', '자격 경로', 'Timeline'],
  ['Employment Statistics', '고용 통계', 'Stacked'],
  ['Career Summary', '직업 요약', 'Card+Range'],
  ['Stock Price', '주가', 'Candle'],
  ['Market Capitalization', '시가 총액', 'Treemap'],
  ['Exchange Rate', '환율', 'Line+Counter'],
  ['Interest Rate', '금리', 'Line+Bar'],
  ['Inflation', '물가 상승률', 'Waterfall'],
  ['GDP Comparison', '국내 총생산 비교', 'Horizontal+Bar'],
  ['Financial Overview', '금융 개요', 'Candle+Counter'],
  ['Profit Growth', '이익 증가', 'Waterfall+Line'],
  ['Portfolio Distribution', '포트폴리오 구성', 'Pie'],
  ['Market Movement', '시장 변화', 'OHLC'],
  ['Technology Growth', '기술 성장', 'Area+Line'],
  ['Industrial Statistics', '산업 통계', 'Radar+Heatmap'],
  ['Production Volume', '생산량', 'Bar+Area'],
  ['Automation Progress', '자동화 진척', 'Gauge'],
  ['Energy Consumption', '에너지 소비', 'StackedArea'],
  ['Industry Comparison', '산업 비교', 'Grouped+Horizontal'],
  ['Research Investment', '연구 투자', 'Bubble'],
  ['Manufacturing Output', '제조 실적', 'Heatmap'],
  ['Technology Adoption', '기술 도입', 'Line+Gauge'],
  ['Future Industry', '미래 산업', 'MultiLine+Area'],
  ['World Population', '세계 인구', 'Map'],
  ['Country Ranking', '국가 순위', 'Race'],
  ['Region Comparison', '지역 비교', 'Horizontal+Map'],
  ['Population Growth', '인구 증가', 'Area+Bar'],
  ['City Data', '도시 자료', 'Map+Counter'],
  ['Geographic Distribution', '지역 분포', 'Map+Donut'],
  ['Country Highlight', '국가 강조', 'Map+Card'],
  ['Regional Growth', '지역별 성장', 'MultiLine'],
  ['Population Comparison', '인구 구성', 'Bar+Grouped'],
  ['World Overview', '세계 개요', 'Map+Horizontal+Donut'],
  ['Annual Trend', '연간 추이', 'Line'],
  ['Monthly Trend', '월간 추이', 'MultiLine'],
  ['Historical Change', '역사적 변화', 'StackedArea'],
  ['Growth Timeline', '성장 연표', 'Timeline+Area'],
  ['Animated Race', '순위 경주', 'Race'],
  ['Market Evolution', '시장의 진화', 'Race+Counter'],
  ['Moving Average', '이동평균', 'Candle+Line'],
  ['Time Comparison', '기간 비교', 'Slope+Grouped'],
  ['Forecast Comparison', '예측치 비교', 'MultiLine+Line'],
  ['Milestone Timeline', '주요 이정표', 'Timeline+Counter'],
  ['Percentage Explanation', '백분율 설명', 'Donut+Gauge'],
  ['Basic Comparison', '기초 비교', 'Lollipop'],
  ['Process Diagram', '과정 도식', 'Timeline+Card'],
  ['Statistics Summary', '통계 요약', 'Box+Histogram'],
  ['Simple Distribution', '단순 분포', 'Histogram'],
  ['Survey Results', '설문 결과', 'Pictogram'],
  ['Fact Board', '사실 정보판', 'Card+Counter'],
  ['Research Summary', '연구 요약', 'Scatter+Card'],
  ['Learning Progress', '학습 진척', 'Gauge+Counter'],
  ['Key Number', '핵심 숫자', 'Counter'],
  ['TOP 5 Overview', '상위 다섯 항목', 'Horizontal'],
  ['TOP 10 Overview', '상위 열 항목', 'Horizontal'],
  ['Countdown Data', '카운트다운', 'Counter+Horizontal'],
  ['Fast Comparison', '빠른 비교', 'Bar+Lollipop'],
  ['Shorts Statistics', '쇼츠 통계', 'Counter+Bar'],
  ['Vertical Ranking', '세로 순위', 'Race'],
  ['Big Number Reveal', '큰 숫자 공개', 'Counter'],
  ['Dramatic Growth', '급성장', 'Area+Horizontal'],
  ['Data Summary', '데이터 요약', 'Horizontal+Donut+Counter'],
  ['Final Conclusion', '마무리', 'Bar+Card+Counter']
].map(([en, ko, spec], i) => ({
  id: 'v' + (i + 1),
  en,
  ko,
  category: Math.floor(i / 10),
  kinds: spec.split('+') as Kind[],
  version: 1
}))
export function fields(kind: Kind, d: D) {
  const count = ['Candle', 'OHLC'].includes(kind)
    ? 5
    : series(kind)
      ? Math.min(4, d.columns.length - 1)
      : needed(kind)
  return Array.from({ length: Math.max(needed(kind), count) }, (_, i) => i + 1).filter(
    (j) => j < d.columns.length
  )
}
export function preset(i: number, d: D, ko: boolean, base: C, duration: number) {
  const rec = templates[i],
    title = ko ? rec.ko : rec.en
  return rec.kinds.map((k, j) => {
    const c = chart(k, title + (j ? '  ·  ' + kindName(k, ko) : ''), fields(k, d))
    if (!c.ys.length) c.ys = [0]
    c.digits = base.digits
    c.calendar = base.calendar
    if (k === 'Map') c.geo = base.geo
    if (rec.kinds[0] === 'Candle' && j && d.columns.length > 4) c.ys = [4]
    if (rec.kinds[0] === 'Race' && j && d.columns.length > 2) c.ys = [2]
    if (k === 'Race') {
      c.easing = 'Linear'
      c.top = i === 75 ? 5 : i === 41 ? 15 : 10
      c.dynamic = i !== 41
      c.pause = i === 54 ? 0.2 : 0.05
    } else {
      c.span = Math.max(1, Math.round(duration * [0.55, 0.74, 0.95][i % 3]))
      c.delay = Math.round(duration * 0.05 * j)
      c.easing = (['Out', 'Linear', 'Smooth'] as const)[i % 3]
      c.stagger = ['Bar', 'Horizontal', 'Pictogram', 'Lollipop'].includes(k) ? (i >= 70 ? 2 : 6) : 0
    }
    if (k === 'Counter') {
      c.offset = Math.min(j, Math.max(0, d.rows.length - 1))
      c.limit = 1
      if (i === 72) c.from = 10
    }
    if (i === 70 || i === 71) c.limit = i === 70 ? 5 : 10
    if ([5, 10, 70, 71].includes(i) && k === 'Horizontal') c.sort = true
    if (i === 58) c.forecast = Math.floor(0.8 * d.rows.length)
    if (i === 76) c.span = Math.round(duration * 0.31)
    if (i === 51) c.calendar = false
    return c
  })
}
