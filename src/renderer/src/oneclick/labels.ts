export const errors: Record<string, string[]> = {
  topic: ['Enter a topic first', '먼저 주제를 입력하세요'],
  media: ['Select visual assets or use motion graphics', '이미지·영상을 선택하거나 그래픽을 이용하세요'],
  missing: ['Check missing files and selection', '파일 누락과 선택을 확인하세요'],
  voice: ['Select an installed voice or disable narration', '설치된 음성을 선택하거나 내레이션을 끄세요'],
  review: ['Resolve quality issues and review the draft', '품질 오류를 해결하고 초안을 검토하세요'],
  document: [
    'No readable text. OCR may be needed',
    '읽을 수 있는 텍스트가 없습니다. OCR이 필요할 수 있습니다'
  ],
  data: ['Check column headers and numeric data', '열 제목과 숫자 데이터를 확인하세요'],
  source: ['Add a source or mark the data as fictional', '출처를 입력하거나 가상 자료로 표시하세요'],
  ranking: ['Open a ranking project or add a scored table', '순위 프로젝트를 열거나 점수 표를 추가하세요'],
  recording: ['Choose an audio recording', '녹음 파일을 선택하세요'],
  script: ['Add your script or generate a plan to edit', '대본을 추가하거나 기획안을 만들어 편집하세요'],
  translation: ['Add one translated line per scene', '장면마다 번역 한 줄을 넣어 주세요'],
  rights: ['Confirm your permission to use the media', '자료 사용 권한을 확인하세요'],
  duplicate: ['Already queued. Review the existing job.', '이미 등록된 요청입니다. 대기열을 확인하세요'],
  limit: ['Check size and queue limits', '자료 크기와 대기열 한도를 확인하세요'],
  stale: [
    'Source changed. Open the original project or create a new version.',
    '원본이 바뀌었습니다. 원래 프로젝트를 열거나 새 버전을 만드세요'
  ],
  access: ['Check folder permission and source availability', '폴더 권한과 원본 자료를 확인하세요'],
  disk: ['Insufficient storage for this export', '예상 저장 공간이 부족합니다'],
  duration: ['Extend duration or select longer media', '시간을 조정하거나 긴 자료를 선택하세요'],
  render: ['Export failed. Check the encoder and media.', '출력 실패. 인코더와 원본을 확인하세요'],
  model: [
    'Check local-only Ollama, the language model and its response. No fallback request was sent.',
    '로컬 전용 설정, Ollama 모델 연결과 응답을 확인하세요. 대체 요청은 보내지 않았습니다.'
  ],
  incompleteDraft: [
    'Incomplete local response. Shorten the prompt or use your own script.',
    '로컬 응답이 중간에 끝났습니다. 입력을 줄이거나 직접 작성한 대본을 사용하세요.'
  ],
  cancelled: ['Cancelled', '취소됨'],
  busy: ['Another task is running', '다른 작업이 실행 중입니다'],
  verify: ['Output verification failed', '결과 검증 실패'],
  empty: ['Open a sequence containing video or graphics', '영상이나 그래픽이 있는 시퀀스를 여세요'],
  invalid: ['Check the inputs and project settings', '입력값과 프로젝트 설정을 확인하세요']
}
const statuses: Record<string, string> = {
  Queued: '대기',
  Running: '실행 중',
  Paused: '일시정지',
  Review: '검토',
  Rendering: '렌더링 중',
  Completed: '완료',
  Cancelled: '취소',
  Failed: '실패',
  plan: '기획',
  board: '장면 구성',
  voice: '음성 생성',
  quality: '품질 검사',
  save: '저장',
  render: '영상 출력',
  done: '검증 완료',
  preview: '미리보기',
  recovered: '복구 대기',
  Blocked: '차단',
  Draft: '초안',
  Ready: '준비',
  Skipped: '건너뜀',
  'Waiting for Dependency': '선행 단계 대기',
  'Waiting for Approval': '승인 대기',
  'Needs Rebuild': '재생성 필요',
  'Partially Completed': '일부 완료'
}
export const label = (l: (a: string, b: string) => string, s: string) =>
  errors[s] ? l(errors[s][0], errors[s][1]) : l(s, statuses[s] ?? s)
export const steps = [
  'Video type',
  'Topic',
  'Duration',
  'Video format',
  'Visual style',
  'Media strategy',
  'Narration',
  'Subtitles',
  'Sound',
  'Review'
]
export const stepsKo = [
  '영상 유형',
  '주제',
  '길이',
  '영상 형식',
  '디자인',
  '자료 구성',
  '내레이션',
  '자막',
  '오디오',
  '검토'
]
export const types =
  'YouTube|TOP ranking|Finance|Career|Industry|Science|Motivational|Essay|Education|Data|News|Shorts|Custom'
export const typesKo =
  '유튜브|순위|경제·금융|직업|산업 기술|과학|자기계발|감성 에세이|교육|데이터|뉴스|쇼츠|사용자 지정'
export const styles =
  'Documentary|Economic report|Career|Technology|Cinematic|Warm illustration|Oil painting|Minimal|Modern news|Infographic|Custom brand'
export const stylesKo =
  '다큐멘터리|경제 리포트|직업 정보|기술|시네마틱|따뜻한 삽화|유화|미니멀|모던 뉴스|인포그래픽|사용자 브랜드'
