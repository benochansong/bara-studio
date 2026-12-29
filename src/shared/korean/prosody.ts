export const names = [
  '표준 한국어',
  '차분한 설명',
  '밝은 설명',
  '또렷한 발음',
  '부드러운 내레이션',
  '경제 뉴스',
  '주식 분석',
  '기업 분석',
  '금융 정보',
  '경제 다큐멘터리',
  '산업 현장 소개',
  '기술직 소개',
  '산업안전 교육',
  '기계 작동 원리',
  '과학 기술 설명',
  '온라인 강의',
  '자격증 강의',
  '교양 지식',
  '역사 해설',
  '뉴스 해설',
  '유튜브 일반',
  '유튜브 전문 해설',
  '유튜브 순위 소개',
  '유튜브 쇼츠',
  '제품 리뷰',
  '감성 다큐멘터리',
  '긴장감 있는 스토리',
  '영화 예고편 스타일',
  '미래 기술 다큐멘터리',
  'BARA Premium Narration'
]
export const english = [
  'Standard Korean',
  'Calm explanation',
  'Bright explanation',
  'Articulation',
  'Soft narration',
  'Economic news',
  'Stock analysis',
  'Company analysis',
  'Financial information',
  'Economic documentary',
  'Industrial sites',
  'Technical careers',
  'Safety education',
  'Mechanics',
  'Science and technology',
  'Online course',
  'Exam preparation',
  'General knowledge',
  'History',
  'News commentary',
  'YouTube general',
  'YouTube commentary',
  'YouTube rankings',
  'YouTube Shorts',
  'Product review',
  'Emotional documentary',
  'Suspense',
  'Film trailer',
  'Future technology',
  'BARA Premium Narration'
]
const rates = [
  1, 0.93, 1.04, 0.97, 0.94, 1.03, 1.01, 0.98, 0.99, 0.95, 0.99, 1.01, 0.92, 0.94, 0.96, 0.95, 0.91, 1, 0.93,
  1.04, 1, 1.03, 1.02, 1.12, 1.05, 0.95, 0.92, 0.9, 0.95, 0.98
]
export function koreanProfile(i: number) {
  const doc = [9, 25, 28].includes(i),
    group = Math.floor(i / 5)
  const pause =
    i === 5 ? 300 : i === 12 ? 450 : i === 22 ? 350 : i === 23 ? 180 : doc ? 500 : 400 + 10 * (i % 5)
  return {
    rate: rates[i],
    pause,
    paragraph: i === 5 ? 650 : i === 23 ? 350 : pause * 2,
    comma: i === 23 ? 100 : 250,
    chapter: 1200,
    style: 'KR ' + (i + 1),
    profile: doc
      ? ('Documentary' as const)
      : group === 1
        ? ('Broadcast' as const)
        : group === 4
          ? ('YouTube' as const)
          : ('Natural' as const)
  }
}
export { g2p } from './phonetic'
export function classify(s: string) {
  return /\?$/.test(s)
    ? 'question'
    : /!$/.test(s)
      ? 'exclamation'
      : /\d+위/.test(s)
        ? 'ranking'
        : /[“”"]/.test(s)
          ? 'quote'
          : /보다|비교/.test(s)
            ? 'comparison'
            : /,/.test(s)
              ? 'list'
              : 'statement'
}
