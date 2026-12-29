import { shapes, fx, units, categories, properties } from '../../../shared/graphics/model'
import { icons } from '../../../shared/graphics/vector'
import { syncModes } from '../../../shared/graphics/director'
const names: Record<string, string> = {}
function pair(keys: readonly string[], labels: string) {
  labels.split('|').forEach((label, i) => {
    names[keys[i]] = label
  })
}
pair(
  shapes,
  '사각형|둥근 사각형|원|타원|삼각형|다각형|별|선|화살표|양쪽 화살표|호|고리|부채꼴|마름모|말풍선|사용자 경로|괄호|모서리|표적|초점 상자|강조 상자|리본|배지|배너|라벨|진행 막대|구분선|연결선|포인터|설명선|점선|파선'
)
pair(
  fx,
  '없음|페이드 인|위로|아래로|왼쪽으로|오른쪽으로|팝업|바운스|탄성|타자기|단어 등장|글자 등장|마스크 공개|확대|축소|회전 등장|흐림 등장|자간 확대|윤곽 등장|색상 이동|강조 이동|낙하|임팩트|단어 시차|파동|초점 문자|경로 그리기|선 후 채우기|형태 전환|경로 따라가기|윤곽 맥동|탄성 확장|흐르는 띠|색상 전환'
)
pair(units, '문자|글자 묶음|단어|구절|문장|줄|문단')
pair(categories, '하단 정보|정보 카드|설명선|제목|강조|비교|절차|인용|방송|유튜브')
pair(
  properties,
  '가로 위치|세로 위치|너비|높이|배율|회전|불투명도|선 두께|모서리|흐림|그림자|색상 위치|경로 진행|점선 이동|채우기|선 색상'
)
pair(
  icons,
  '비즈니스|경제|금융|기술|인공지능|컴퓨터|네트워크|산업|건설|전기|기계|안전|교육|직업|자격|환경|교통|과학|사람|일반'
)
pair(syncModes, '장면 시작|장면 끝|문장 시작|문장 끝|단어 시작|단어 끝|자막 시작|오디오 마커|직접 지정')
Object.assign(names, {
  verifyPoint: '부위와 명칭 확인',
  morph: '경로 불일치 · 확대 대체',
  wrap: '텍스트 넘침',
  channel: '채널',
  title: '제목',
  detail: '설명',
  panel: '배경판',
  accent: '강조',
  target: '표적',
  connector: '연결선',
  line: '선',
  text: '텍스트',
  shape: '도형',
  group: '그룹',
  lens: '확대경',
  icon: '아이콘',
  image: '이미지',
  logo: '로고',
  quote: '인용',
  spotlight: '집중 조명',
  tracking: '추적',
  subtitle: '자막',
  subject: '피사체',
  face: '얼굴',
  safe: '안전 영역',
  timing: '길이',
  source: '출처',
  reading: '읽기 속도',
  coverage: '화면 점유율',
  data: '데이터',
  asset: '미디어',
  graphic: '그래픽',
  screen: '화면',
  Hold: '유지',
  Fade: '사라짐',
  Hide: '숨김',
  Reacquire: '재탐색',
  Straight: '직선',
  Elbow: '꺾은선',
  Curve: '곡선',
  Double: '이중선',
  Manual: '수동',
  Suggestion: '추천',
  Assisted: '선택 장면',
  'Semi Automatic': '반자동',
  'Full Automatic': '완전 자동',
  Custom: '사용자 설정',
  Minimal: '최소',
  Low: '낮음',
  Balanced: '균형',
  High: '높음',
  Maximum: '최대',
  All: '전체',
  Pending: '대기',
  Rejected: '거절',
  Approved: '승인',
  Locked: '잠금',
  Review: '검토',
  Verified: '검증됨',
  Script: '대본',
  Subtitle: '자막',
  left: '왼쪽',
  right: '오른쪽',
  center: '가운데',
  Top: '위',
  Left: '왼쪽',
  Center: '가운데',
  Inside: '안쪽',
  Outside: '바깥쪽',
  round: '원형',
  square: '사각',
  butt: '평면',
  bevel: '사선',
  miter: '각짐',
  linear: '선형',
  hold: '유지',
  'ease-in': '느린 시작',
  'ease-out': '느린 종료',
  'ease-in-out': '느린 시작과 종료',
  'cubic-bezier': '베지어',
  'source-over': '일반',
  multiply: '곱하기',
  overlay: '오버레이',
  lighter: '더하기',
  difference: '차이',
  mask: '마스크',
  index: '순번',
  link: '연결',
  Draft: '초안',
  Full: '원본',
  Animated: '모션',
  Original: '원본',
  Transparent: '투명',
  Count: '계수',
  Dash: '대시',
  Reveal: '공개'
})
export const tr = (ko: boolean, v: string) => (ko ? (names[v] ?? v) : v)
