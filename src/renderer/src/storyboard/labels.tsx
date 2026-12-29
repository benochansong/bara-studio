import * as c from '../../../shared/storyboard/catalog'
import { useLabel } from '../components/engine/state'
const dict: Record<string, string> = {}
function words(keys: readonly string[], values: string) {
  values.split('|').forEach((v, i) => (dict[keys[i]] = v))
}
words(c.inputs, '대본|직접 입력|자막|Whisper|합성 음성|타임라인|마커')
words(c.modes, '하이브리드|의미|문장|문단|나레이션|무음|고정 간격|키워드|챕터|마커')
words(
  c.styles,
  '유튜브 정보|경제 분석|직업 소개|산업 기술|다큐멘터리|과학 해설|자기계발|역사|쇼츠|사용자 지정'
)
words(Object.keys(c.pace), '매우 빠르게|빠르게|역동적|보통|다큐멘터리|상세 설명|사용자 지정')
words(
  c.roles,
  '오프닝|흥미 유도|소개|챕터 제목|본론|배경|시대 배경|정보|사례|비교|순위|통계|데이터 시각화|지도|연대표|기술 설명|제품 소개|인물 소개|기업 소개|인터뷰|실제 현장|시뮬레이션|문제|해결|경고|강조|요약|결론|참여 유도|마무리'
)
words(c.priorities, '핵심|높음|보통|보조|선택')
words(
  c.visuals,
  '실제 영상|스톡 영상|정지 이미지|AI 이미지|AI 영상|모션그래픽|인포그래픽|그래프|지도|연대표 그래픽|글자 애니메이션|숫자 카운터|3D 시뮬레이션|기술 설명도|비교표|화면 캡처|아이콘 애니메이션|문서 강조|복합 화면|기존 자료'
)
words(c.footage, '필수|선호|스톡|일러스트|시뮬레이션|그래픽|검토')
words(c.disclosures, '원본|일러스트|AI 생성|시뮬레이션|재현|참고 자료')
words(
  c.paintings,
  '사실적|영화풍|다큐 삽화|유화|수채화|디지털 삽화|3D 렌더|기술 삽화|등각|미니멀 정보 그래픽|사용자 지정'
)
words(
  c.cameras,
  '초원경|원경|전신|무릎 위|중경|가슴 위|근접|초근접|머리 위|1인칭|어깨 너머|설정 샷|세부|삽입|항공|기술 단면'
)
words(c.angles, '눈높이|높게|낮게|수직 하향|사선|측면|정면|후면|등각')
words(
  c.motions,
  '고정|느린 확대|느린 축소|왼쪽 팬|오른쪽 팬|위로|아래로|전진|후진|추적|공전|이동|켄 번즈|시차|초점 전환|공개'
)
words(c.transitions, '컷|교차 디졸브|페이드 인|페이드 아웃|검정 경유|슬라이드|밀기|줌|흐림|닦기|매치 컷')
words(
  c.graphics,
  '없음|메인 타이틀|챕터 제목|하단 제목|키워드 강조|숫자 카운터|순위 번호|비교 패널|정보 카드|설명선|화살표|라벨|아이콘 애니메이션|연대표|데이터 패널|출처 표시'
)
words(c.states, '미확보|계획|검색 필요|생성 필요|후보 있음|선택됨|승인됨|연결됨|오프라인|교체 필요')
words(c.scopes, '장면|샷|문단|챕터|변경 문장|미확보|전체')
words(c.routes, '새 시퀀스|선택 추가|생성 항목 교체|선택 구간 교체|연결된 장면 갱신|마커만')
words(c.views, '작은 카드|큰 카드|목록|표|대본과 장면|챕터|타임라인|발표')
words(c.lists, '스토리보드|챕터|제작 지시|촬영 목록|스톡|이미지|카메라|그래픽|음향|출처|미확보|검토')
words(c.edits, '추가|삭제|복제|분할|병합|이동|길이 조정|샷 추가|샷 삭제')
words(c.reorder, '화면만|대본과 화면|시간 유지|재동기화')
words(
  [
    'Draft',
    'Auto',
    'Intentional',
    'Start',
    'Number',
    'Duration',
    'Topic',
    'Entity',
    'estimated',
    'tts',
    'caption',
    'word',
    'transcript',
    'approved',
    'manual',
    'clip',
    'Information',
    'Suggestion',
    'Passed',
    'Favorites',
    'Locked',
    'Rules',
    'Unique',
    'Repeated Asset',
    'Excessive Similarity',
    'Possible Duplicate'
  ],
  '초안|자동|의도한 반복|시작|수치|길이 제한|주제 전환|대상 전환|추정|실측 음성|자막|단어 인식|음성 인식|검증된 정렬|사용자 지정|클립|정보|제안|통과|즐겨찾기|잠김|규칙|고유|자료 반복|과도한 유사성|유사 장면'
)
const issues: Record<string, [string, string]> = {
  empty: ['Check input or selection', '입력 또는 선택을 확인하세요'],
  invalid: ['Invalid data', '데이터 형식 오류'],
  locked: ['Locked, edited or approved item', '잠금, 편집 또는 승인 항목'],
  duplicate: ['Already linked or repeated narration', '이미 연결되었거나 중복된 나레이션'],
  stale: ['Source changed. Reanalyze', '원본이 변경되었습니다. 다시 분석하세요'],
  timing: ['Invalid frame range', '잘못된 시간 범위'],
  limit: ['Reduce scene count or batch size', '장면 수 또는 분석 단위를 줄이세요'],
  mismatch: ['Voice differs or is out of date', '음성이 다르거나 갱신 필요'],
  hold: ['Hold final shot to target', '목표까지 마지막 화면 유지'],
  overrun: ['Speech exceeds target', '음성이 목표 시간보다 깁니다'],
  count: ['Count differs from target', '장면 수가 목표와 다릅니다'],
  noSpeech: ['No measured speech', '실측 음성 없음'],
  overlap: ['Overlap', '시간 겹침'],
  gap: ['Gap', '시간 공백'],
  shots: ['Shot length mismatch', '샷 길이 불일치'],
  length: ['Duration differs from target', '목표 시간 차이'],
  short: ['Short scene', '짧은 장면'],
  continuity: ['Style exception', '스타일 예외'],
  numbers: ['Unverified number or ranking', '미검증 수치 또는 순위'],
  offline: ['Offline', '오프라인'],
  missing: ['Media needed', '자료 필요'],
  license: ['Check rights', '이용 조건 확인'],
  original: ['Original footage required', '실제 영상 필요'],
  label: ['Label reconstruction', '재현 표시 필요'],
  data: ['Missing data', '데이터 부족'],
  sources: ['Review sources', '출처 확인'],
  still: ['Long still', '긴 정지 화면'],
  motion: ['Strong movement', '과도한 움직임'],
  captions: ['Check subtitle clearance', '자막 간격 확인'],
  transition: ['Insufficient handles', '전환 길이 부족'],
  repeat: ['Similar metadata', '메타데이터 유사'],
  unassigned: ['Unassigned text', '미배정 대본'],
  pass: ['Passed', '통과'],
  cancel: ['Cancelled', '취소됨'],
  structure: ['Structure changed. Generate a new draft', '구조 변경. 새 초안을 만드세요'],
  resync: ['Resync narration', '나레이션 재동기화 필요'],
  order: ['Board script order changed', '보드의 대본 순서 변경'],
  unlinked: ['No linked markers', '연결된 마커 없음'],
  model: ['Check local model or use rules', '로컬 모델 확인 또는 규칙 사용'],
  size: ['Size limit', '크기 제한']
}
export function useWord() {
  const l = useLabel()
  return (v: string) => (issues[v] ? l(...issues[v]) : l(v, dict[v] ?? v))
}
export function Pick<T extends string>({
  label,
  items,
  value,
  set,
  id
}: {
  label?: string
  items: readonly T[]
  value: T
  set: (v: T) => void
  id?: string
}) {
  const w = useWord(),
    el = (
      <select
        aria-label={label || id}
        data-testid={id ? 'sb-' + id : undefined}
        value={value}
        onChange={(e) => set(e.target.value as T)}
      >
        {items.map((k) => (
          <option key={k} value={k}>
            {w(k)}
          </option>
        ))}
      </select>
    )
  return label ? (
    <label>
      {label}
      {el}
    </label>
  ) : (
    el
  )
}
