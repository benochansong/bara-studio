import { settings, type Settings } from './model'
export const rules: Record<Settings['content'], string> = {
  Information: '핵심 질문→개념→실생활 적용→요점',
  Economy: '배경→산업 구조와 원리→기회와 위험→조건별 시나리오. 기업 발표·과거 통계·해설·가정을 구분.',
  Industry: '현장 문제→기술 원리와 과정→관련 업종과 기업→기회→안전 위험과 한계',
  Future: '현재의 제약→기술 원리→응용→한계와 가정별 미래',
  Career:
    '각 직업의 주요 업무, 환경, 기술·교육과 자격, 준비 방법, 취업 경로, 장점·안전 위험. 임금·기간·응시조건 단정 금지.',
  Certification: '직무→학습 과제→취득 절차→확인할 응시 조건과 법적 기준→활용',
  Ranking:
    '항목별 특징·선정 이유·장점·주의·준비·관련 자격을 비교. 객관적 순위 단정 금지. 자료 없으면 무순위 추천.',
  Documentary: '시각적 도입→배경과 역사→핵심 원리→갈등과 전환점→현장→가능성→여운. 장면 지시는 visual에만.',
  Science: '관찰→질문→원리→검증 방법→응용과 한계',
  History: '시대 배경→원인→사건의 시간순 전개→영향. 사료와 해석 구분.',
  Education: '학습목표→기초→단계별 시범→연습과 확인 질문',
  Growth: '공감할 일상→어려움→다른 관점→실천 방법→가상의 적용 예→차분한 마무리. 훈계 금지.',
  Investing: '목표→기본 원리→가상의 비교→손실 위험과 점검. 종목 추천 금지.',
  News: '쟁점→확인된 배경→관점별 해설→추가 확인 사항. 속보나 실시간 수치 금지.',
  Comparison: '비교 기준→용도별 장단점→선택 조건. 미확인 사양 금지.',
  Biography: '배경→활동→전환점→영향. 출처 없는 일화·인용 금지.',
  Story: '장소와 등장 주체→문제→선택→결과. 허구임을 고지.',
  Case: '문제 정의→의사 결정→실행→결과 검토→교훈',
  Shorts: '빠른 질문→짧은 핵심 문장→한 가지 결론→처음과 이어지는 끝. 세로 강조 자막용 키워드.',
  Custom: '사용자가 정한 구조와 순서 준수'
}
export const flow: Record<Settings['story'], string> = {
  Solution: '문제 후 대안',
  Arc: '도입·전개·결말',
  Cause: '원인에서 결과로',
  Timeline: '과거·현재·미래 순',
  Answers: '질문 뒤 해설',
  Compare: '동일 기준으로 대조',
  Countdown: '역순 공개',
  Steps: '쉬운 단계부터',
  Case: '사례 먼저, 원리 나중',
  Documentary: '장면→갈등→전환점→여운',
  Growth: '어려움에서 작은 실천으로',
  Custom: '지정 구조'
}
export const presets: Partial<Settings>[] = [
  {},
  { content: 'Economy', style: 'Analytical', target: 900, story: 'Cause' },
  { content: 'Ranking', target: 900, count: 5, story: 'Compare', criterion: 'Career · pros and limitations' },
  { content: 'Documentary', target: 1200, story: 'Documentary', style: 'Professional', count: 5 },
  { content: 'Growth', style: 'Calm', story: 'Growth', target: 480 },
  { content: 'Education', story: 'Steps', style: 'Educational', level: 'Beginner' },
  { content: 'History', story: 'Timeline', style: 'Documentary', target: 1200 },
  { content: 'Science', story: 'Answers', target: 720 },
  { content: 'Shorts', hookSeconds: 3, target: 60, speed: 5.4, shorts: '9:16 · loop', count: 1 },
  { content: 'Custom', style: 'Custom', story: 'Custom' }
]
export const preset = (i: number) => settings.parse(presets[i])
export const sampleProfiles = [
  { ...preset(1), channel: '경제 및 산업 분석', tone: '차분한 설명체', purpose: '산업 사례와 수치 검토' },
  {
    ...preset(4),
    channel: '균형잡힌 성장',
    tone: '따뜻하고 차분한 나레이션',
    age: '30~50대',
    subjects: '직장생활, 커리어, 재정 관리, 인간관계, 번아웃',
    opening: '공감형',
    closing: '자연스럽게'
  },
  {
    ...preset(3),
    channel: '미래 기술 다큐멘터리',
    style: 'Cinematic' as const,
    subjects: '과학 기술, 로봇과 인공지능, 미래 산업'
  }
]
