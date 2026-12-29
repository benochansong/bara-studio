import { settings, platforms, type Options } from './schema'
const en = [
  'TOP 3 Quick',
  'TOP 5 Dynamic',
  'TOP 10 Fast',
  'Individual Ranking',
  'Winner Reveal',
  'Career Ranking',
  'Salary Ranking',
  'Technology Ranking',
  'Country Ranking',
  'Premium Ranking',
  'One Minute Information',
  'Quick Facts',
  'Did You Know',
  'Useful Tip',
  'Three Key Points',
  'Professional Explanation',
  'Technical Detail',
  'Career Introduction',
  'Industry Overview',
  'Information Summary',
  'Big Number',
  'Salary Comparison',
  'Percentage Reveal',
  'Market Growth',
  'Company Comparison',
  'Mini Chart Race',
  'Data Timeline',
  'Country Statistics',
  'Financial Overview',
  'Data Summary',
  'Quiz Countdown',
  'Correct Answer',
  'One Minute Lesson',
  'Technical Concept',
  'Safety Knowledge',
  'Vocabulary',
  'Programming Tip',
  'Quick Calculation',
  'Memory Tip',
  'Study Summary',
  'Warm Quote',
  'Inspirational Message',
  'Life Advice',
  'Emotional Story',
  'Calm Reflection',
  'Motivational Speech',
  'Daily Wisdom',
  'Personal Growth',
  'Oil Painting Story',
  'Quiet Ending',
  'Fast Hook',
  'Jump Cut',
  'Beat Sync',
  'Split Screen',
  'Before After',
  'Product Highlight',
  'Visual Demonstration',
  'Cinematic Vertical',
  'Documentary Preview',
  'Custom Brand'
]
const ko =
  '빠른 TOP 3|역동적인 TOP 5|속도감 있는 TOP 10|개별 순위|1위 공개|직업 순위|연봉 순위|기술 순위|국가 순위|프리미엄 순위|1분 정보|빠른 사실|알고 계셨나요|생활 팁|핵심 세 가지|전문 설명|기술 상세|직업 소개|산업 개요|정보 요약|핵심 숫자|연봉 비교|비율 공개|시장 성장|기업 비교|미니 순위 변화|데이터 연표|국가 통계|금융 개요|데이터 요약|퀴즈 카운트다운|정답 공개|1분 수업|기술 개념|안전 지식|어휘|프로그래밍 팁|빠른 계산|암기 요령|학습 요약|따뜻한 문장|영감 주는 글|인생 조언|감성 이야기|차분한 성찰|동기 부여|오늘의 지혜|개인의 성장|유화 이야기|고요한 마무리|빠른 도입|점프 컷|박자 맞춤|분할 화면|전후 비교|제품 강조|시각적 시연|세로 영화|다큐 예고|브랜드 맞춤'.split(
    '|'
  )
const intents: Options['mode'][] = [
  'Top3',
  'Top5',
  'Top10',
  'Ranking',
  'Winner',
  'Ranking',
  'Ranking',
  'Ranking',
  'Ranking',
  'Ranking',
  'Highlights',
  'Sentence',
  'QA',
  'Learning',
  'Summary',
  'Chapter',
  'Learning',
  'Interview',
  'Chapter',
  'Summary',
  'Data',
  'Data',
  'Table',
  'Data',
  'Table',
  'Data',
  'Data',
  'Table',
  'Data',
  'Data',
  'Quiz',
  'Quiz',
  'Learning',
  'Learning',
  'Learning',
  'Script',
  'Learning',
  'Quiz',
  'Sentence',
  'Summary',
  'Quote',
  'Sentence',
  'Quote',
  'Story',
  'Story',
  'Highlights',
  'Quote',
  'Summary',
  'Images',
  'Story',
  'Highlights',
  'Manual',
  'Highlights',
  'Compare',
  'Compare',
  'Images',
  'Manual',
  'Highlights',
  'Trailer',
  'Custom'
]
const durations = [
  60, 60, 60, 45, 60, 45, 30, 45, 30, 90, 60, 20, 30, 20, 45, 90, 45, 60, 90, 30, 15, 45, 20, 60, 45, 30, 60,
  45, 90, 30, 60, 45, 60, 45, 60, 20, 30, 30, 30, 45, 40, 30, 45, 60, 45, 60, 20, 45, 60, 30, 15, 20, 30, 45,
  30, 20, 30, 60, 45, 60
]
const layouts: Options['layout'][] = [
  'Fit',
  'Subject',
  'Pan',
  'Auto',
  'Detail',
  'Fit',
  'Fit',
  'Graphic',
  'Split',
  'Inset'
]
const captions = [
  17, 4, 6, 8, 7, 17, 16, 10, 11, 12, 1, 7, 3, 4, 6, 14, 10, 11, 8, 13, 16, 8, 6, 14, 16, 1, 4, 10, 11, 12,
  15, 7, 15, 2, 8, 3, 6, 7, 4, 1, 18, 2, 18, 14, 13, 4, 8, 18, 13, 1, 7, 6, 5, 2, 8, 4, 10, 14, 6, 20
]
export const templates = en.map((name, i) => {
  const category = Math.floor(i / 10),
    warm = category === 4,
    chart = category === 2,
    mode = intents[i]
  const patch: Partial<Options> = {
    template: i + 1,
    mode,
    style: [3, 1, 2, 5, 6, 8][category],
    duration: durations[i],
    hook: [
      4, 5, 14, 0, 4, 0, 6, 5, 3, 1, 14, 1, 0, 8, 3, 13, 12, 0, 6, 14, 5, 6, 5, 1, 6, 4, 9, 3, 13, 14, 0, 8,
      14, 13, 7, 3, 8, 0, 10, 14, 10, 10, 0, 9, 10, 2, 3, 0, 10, 11, 11, 3, 2, 6, 9, 3, 12, 10, 14, 2
    ][i],
    end: category === 0 ? 3 : warm ? [2, 4, 1, 2, 0][i % 5] : i % 10,
    layout: i === 53 ? 'Split' : i === 54 ? 'Inset' : warm ? 'Subject' : chart ? 'Graphic' : layouts[i % 10],
    caption: captions[i],
    pace: warm ? 0 : category === 5 ? 3 + (i % 2) : i % 3,
    camera: chart ? 13 : warm ? i % 2 : i % 14,
    gain: warm ? -3 : -1,
    accent: ['#50dfc9', '#67caff', '#eec257', '#ffd873', '#ffda9c', '#ff9866'][category],
    count: i === 3 || i === 5 ? 10 : 3,
    captionY: category === 0 ? 0.7 : 0.735,
    graphicY: category === 0 ? 0.4 : 0.39
  }
  const preview = {
    layout: patch.layout,
    caption: patch.caption,
    camera: patch.camera,
    opening: patch.hook,
    ending: patch.end,
    seconds: patch.duration
  }
  const description = [
    name + ' · ' + patch.duration + ' s · ' + patch.layout + ' · Caption ' + patch.caption,
    ko[i] + ' · ' + patch.duration + '초 · 자막 ' + patch.caption + ' · 카메라 ' + patch.camera
  ]
  return {
    id: i + 1,
    version: 1,
    name,
    ko: ko[i],
    category,
    description,
    preview,
    patch,
    required:
      mode === 'Quiz'
        ? 'Quiz'
        : category === 0
          ? 'Ranking'
          : chart
            ? 'Data'
            : mode === 'Images'
              ? 'Images'
              : 'Source'
  }
})
export const profile = (platform: Options['platform']) => {
  const i = platforms.indexOf(platform)
  return settings.parse({
    platform,
    width: i === 4 ? 2160 : 1080,
    height: i === 4 ? 3840 : i === 5 ? 1080 : i === 6 ? 1350 : 1920,
    safe:
      i === 1
        ? [0.08, 0.11, 0.15, 0.2]
        : i === 2
          ? [0.08, 0.12, 0.18, 0.22]
          : i >= 3
            ? [0.07, 0.07, 0.07, 0.1]
            : [0.075, 0.09, 0.145, 0.18]
  })
}
export function preset(o: Options) {
  return settings.parse({
    ...o,
    title: '',
    asset: '',
    from: 0,
    to: 0,
    script: '',
    source: '',
    data: '',
    regions: [],
    voice: '',
    music: '',
    rights: false,
    sample: false,
    quiz: undefined
  })
}
