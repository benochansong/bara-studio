import { codes } from '../../../shared/sync/model'
export type L = (a: string, b: string) => string
export function issueName(l: L, k: (typeof codes)[number]) {
  return l(
    'Visual gap · frames|Check media|Relink offline asset|Speed adjusted|Frame held|Unlock or exclude|Manual edit · exclude scene|Overlap · check track|Duration difference · frames|Add narration or transcript|Check speech offset|Review subtitle speed or text|Short scene|Long still|Repeated media|Transition shortened or cut|Check graphic timing|Effect omitted|More music needed · frames|Existing automation protected|Check beat data|Estimated timing|Source changed · reanalyze|Review manually|Check framing|Muted narration|Check take|Review output level|Fixed marker crossed|Check peaks|Relink take|Check marker|Protected clip|Check range or selection',
    '영상 부족 · 프레임|미디어 확인|오프라인 파일 재연결|속도 조절|정지 화면 유지|잠금 해제 또는 제외|직접 편집됨 · 장면 제외|겹침 · 트랙 확인|길이 차이 · 프레임|음성이나 인식문 추가|발화 시차 확인|자막 속도 또는 문장 확인|짧은 장면|긴 정지 화면|반복 미디어|전환 단축 또는 컷|그래픽 시간 확인|효과음 생략|음악 부족 · 프레임|기존 자동화 보호|박자 정보 확인|추정 시간|소스 변경 · 다시 분석|직접 검토|화면 비율 확인|음소거된 음성|테이크 확인|출력 레벨 확인|고정 마커 통과|피크 확인|테이크 재연결|마커 확인|보호된 클립|범위 또는 선택 확인'
  ).split('|')[codes.indexOf(k)]
}
export const kindNames = (l: L) =>
  l(
    'Intro|Hook|Opening|Explanation|Detail|Comparison|Ranking|Statistics|Highlight|Summary|Outro|Call to action',
    '도입|관심 유도|오프닝|설명|세부|비교|순위|통계|강조|요약|엔딩|행동 유도'
  ).split('|')
const types = [
  'MoveClip',
  'TrimClip',
  'ExtendClip',
  'SplitClip',
  'AdjustSpeed',
  'InsertVisual',
  'AdjustImageDuration',
  'MoveSubtitle',
  'UpdateSubtitleTiming',
  'InsertSubtitle',
  'MoveAnimation',
  'AdjustTransition',
  'MoveSoundEffect',
  'UpdateMusicFade',
  'UpdateAudioAutomation',
  'CreateMarker',
  'RemoveGenerated',
  'Hold',
  'InsertVoice'
]
export const opName = (l: L, k: string) =>
  l(
    'Move clip|Trim|Extend|Split|Speed|Place visual|Image duration|Move subtitle|Subtitle timing|Insert subtitle|Motion|Transition|Effect|Music fade|Ducking|Marker|Remove generated|Hold|Place voice',
    '클립 이동|트림|확장|분할|속도|화면 삽입|이미지 길이|자막 이동|자막 시간|자막 추가|모션|전환|효과음|음악 페이드|덕킹|마커|자동 항목 제거|정지|나레이션 삽입'
  ).split('|')[types.indexOf(k)] ?? k
