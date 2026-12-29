import { type Request } from './model'
const en = [
  'TOP 5 Quick Ranking',
  'TOP 10 Professional',
  'Career Ranking',
  'Salary Ranking',
  'Company Ranking',
  'Country Ranking',
  'Technology Ranking',
  'Historical Ranking',
  'Dynamic Ranking',
  'Premium Countdown',
  'Professional Documentary',
  'Economic Documentary',
  'Industrial Documentary',
  'Technology Documentary',
  'Science Documentary',
  'Historical Documentary',
  'Future Industry',
  'Business Analysis',
  'Financial Explanation',
  'World Statistics',
  'Online Lecture',
  'Qualification Study',
  'Technical Explanation',
  'Safety Education',
  'Step by Step Guide',
  'Computer Education',
  'Programming Tutorial',
  'Data Explanation',
  'Document Summary',
  'Presentation Video',
  'Emotional Essay',
  'Motivational Story',
  'Life Advice',
  'Inspirational Quote',
  'Warm Illustration',
  'Oil Painting Story',
  'Personal Story',
  'Short Documentary',
  'YouTube Shorts',
  'Custom Production'
]
const ko =
  '빠른 TOP 5|전문 TOP 10|직업 순위|연봉 순위|기업 순위|국가 순위|기술 순위|역사 순위|동적 순위|프리미엄 카운트다운|전문 다큐|경제 다큐|산업 다큐|기술 다큐|과학 다큐|역사 다큐|미래 산업|기업 분석|금융 해설|세계 통계|온라인 강의|자격증 공부|기술 해설|안전 교육|단계별 가이드|컴퓨터 교육|프로그래밍 강좌|데이터 해설|문서 요약|발표 영상|감성 에세이|동기부여 이야기|인생 조언|영감 문구|따뜻한 삽화|유화 이야기|개인 이야기|짧은 다큐|유튜브 쇼츠|사용자 지정'.split(
    '|'
  )
type Recipe = [Request['inputType'], number, number, number, number, number, number]
const rows: Recipe[] = [
  ['Ranking', 180, 1, 9, 15, 2, 9],
  ['Ranking', 900, 1, 0, 16, 1, 0],
  ['Ranking', 900, 3, 2, 2, 1, 4],
  ['Ranking', 600, 3, 1, 1, 2, 2],
  ['Ranking', 1200, 2, 9, 16, 4, 2],
  ['Ranking', 900, 1, 3, 0, 5, 3],
  ['Ranking', 600, 4, 3, 3, 3, 3],
  ['Ranking', 900, 1, 4, 9, 1, 5],
  ['Ranking', 300, 9, 9, 15, 4, 9],
  ['Ranking', 480, 1, 4, 16, 5, 8],
  ['Script', 900, 0, 0, 0, 0, 0],
  ['Document', 1200, 2, 1, 1, 1, 2],
  ['Mixed', 1200, 4, 0, 3, 3, 4],
  ['Script', 900, 4, 3, 3, 4, 3],
  ['Script', 900, 5, 4, 5, 3, 0],
  ['Article', 1200, 5, 7, 9, 1, 5],
  ['Mixed', 600, 4, 3, 0, 4, 8],
  ['Document', 600, 2, 1, 1, 2, 0],
  ['Data', 480, 2, 1, 4, 1, 2],
  ['Data', 300, 9, 9, 17, 0, 3],
  ['Script', 1800, 8, 7, 6, 1, 6],
  ['Document', 1200, 8, 9, 6, 2, 6],
  ['Script', 480, 4, 3, 5, 4, 3],
  ['Document', 600, 8, 2, 6, 1, 4],
  ['Image', 300, 8, 7, 6, 3, 6],
  ['Mixed', 900, 8, 3, 6, 0, 0],
  ['Script', 600, 8, 7, 6, 1, 3],
  ['Data', 300, 9, 9, 17, 3, 6],
  ['Document', 180, 8, 7, 6, 0, 5],
  ['Presentation', 600, 8, 0, 6, 1, 6],
  ['Story', 540, 7, 5, 8, 0, 7],
  ['Story', 562, 6, 6, 7, 1, 7],
  ['Script', 480, 6, 7, 7, 2, 5],
  ['Script', 60, 6, 7, 8, 0, 8],
  ['Image', 300, 7, 5, 12, 3, 7],
  ['Story', 562, 7, 6, 8, 2, 7],
  ['Audio', 600, 7, 5, 8, 1, 5],
  ['Mixed', 180, 5, 4, 12, 3, 8],
  ['Script', 60, 11, 8, 18, 3, 9],
  ['Mixed', 900, 12, 10, 19, 1, 0]
]
export const templates = rows.map(
  ([inputType, targetDuration, contentType, visualStyle, editingStyle, cameraStyle, graphicStyle], i) => ({
    id: i + 1,
    version: 1,
    en: en[i],
    ko: ko[i],
    settings: {
      template: i + 1,
      inputType,
      targetDuration,
      contentType,
      visualStyle,
      editingStyle,
      cameraStyle,
      graphicStyle,
      mediaStrategy: (inputType === 'Data'
        ? 'Charts'
        : inputType === 'Image'
          ? 'Images'
          : inputType === 'Document'
            ? 'Graphics'
            : 'Mixed') as Request['mediaStrategy'],
      width: i === 38 ? 1080 : 1920,
      height: i === 38 ? 1920 : 1080,
      quality: i === 38 ? 20 : 18,
      speed: editingStyle === 8 ? 0.93 : editingStyle === 15 ? 1.1 : 1,
      auto:
        inputType === 'Data'
          ? (['Graphics', 'Subtitles', 'Mix', 'Editing'] as Request['auto'])
          : (['Camera', 'Graphics', 'Editing', 'Subtitles', 'Mix', 'Match', 'Prompts'] as Request['auto'])
    }
  })
)
export function settingsOnly(r: Request): Request {
  return {
    ...r,
    id: crypto.randomUUID(),
    projectId: crypto.randomUUID(),
    sourceId: '',
    title: '',
    topic: 'BARA',
    description: '',
    original: '',
    script: '',
    translation: '',
    data: '',
    source: '',
    overrides: [],
    assets: [],
    approved: false,
    rights: false,
    copyMedia: false,
    recording: '',
    music: '',
    sound: '',
    ambience: '',
    sample: false
  }
}
