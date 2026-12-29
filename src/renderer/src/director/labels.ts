import {
  gates,
  knobs,
  styles,
  moods,
  kinds,
  priorities,
  purposes,
  tempos,
  modes
} from '../../../shared/director/model'
import { roles } from '../../../shared/director/analysis'
import { qualityKeys } from '../../../shared/director/review'
import { useLabel } from '../components/engine/state'
const map: Record<string, [string, string]> = {}
function labels(keys: readonly string[], ko: string, en?: string) {
  keys.forEach(
    (k, i) =>
      (map[k] = [
        en?.split('|')[i] ?? k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()),
        ko.split('|')[i]
      ])
  )
}
labels(
  styles,
  '유튜브 전문|시네마틱 다큐멘터리|경제 분석|산업 기술|직업 비교·순위|감성 이야기|자기계발|과학 해설|뉴스·논평|고에너지 쇼츠|간결한 교육|사용자 지정'
)
labels(gates, '길이|미디어|카메라|전환|그래픽|자막|음악|효과음|색감|화면 교체')
labels(
  knobs,
  '전체 강도|편집 속도|화면 다양성|카메라 움직임|전환 강도|그래픽 밀도|자막 강조|극적 표현|감정 강도|정보량|효과음 밀도|음악 강도|영화적 분위기|창의성'
)
labels(moods, '호기심|평온|희망|걱정|긴장|놀라움|확신|결심|안도|성찰|영감|설렘|중립')
labels(
  kinds,
  '유지|길이 조정|화면 교체|보조 화면|카메라 조정|전환 변경|제목 추가|정보 카드|키워드 강조|자막 강조|음악 조절|휴식 추가|자료 요청|검토 요청|효과음 추가'
)
labels(priorities, '필수|높음|보통|창의적 제안')
labels(
  [
    'Supporting',
    'Optional',
    'Approved',
    'Rejected',
    'Pending',
    'Applied',
    'Blocked',
    'Suggestion',
    'Warning',
    'Error',
    'Review Required',
    'Passed'
  ],
  '보조|선택|승인|거절|대기|적용됨|차단|제안|경고|오류|검토 필요|통과'
)
labels(
  purposes,
  '자동|해설|교육|비교|순위|분석|다큐멘터리|뉴스|진로|홍보|설득|리뷰|동기부여|오락|이야기|강좌|쇼츠|정보|기술 소개|역사 해설|제품 소개|자기계발|직접 설정'
)
labels(tempos, '매우 느림|차분함|다큐멘터리|표준|역동적|빠른 쇼츠|직접 설정|빠르게|쇼츠')
labels(modes, '조언|개별 선택|반자동|자동|직접 설정')
labels(
  roles,
  '관심 유도|도입|소개|배경|문제|설명|전개|사례|비교|갈등|전환점|해결|핵심 메시지|요약|결론|행동 유도|마무리'
)
labels(
  qualityKeys,
  '도입 길이|주제 전달|이야기 흐름|장면 연결|편집 리듬|구도 다양성|화면 반복|자막 읽기 속도|정보 과밀|그래픽 겹침|캐릭터 참조|모션 반복|전환 반복|음성 동기화|오디오 명료도|수치 출처|현장 자료|안전 영역|마무리|출력 자료',
  'Opening length|Topic|Narrative|Continuity|Pacing|Framing|Repeated shots|Caption speed|High density|Overlay collision|Character reference|Repeated motion|Repeated transition|Narration sync|Audio clarity|Unverified figures|Actual footage|Crop risk|Ending|Render inputs'
)
labels(
  [
    'range',
    'locked',
    'script',
    'changed',
    'repeatText',
    'pause',
    'missing',
    'look',
    'character',
    'repeatVideo',
    'match',
    'handles',
    'chapter',
    'flow',
    'evidence',
    'key',
    'words',
    'accent',
    'keep',
    'motionPlan'
  ],
  '시간 범위 오류|잠금·수동 편집 보호|대본 없음|대본 변경 확인|중복 설명|문단 뒤 여백|화면 자료 필요|화풍 변화|참조 불일치|영상 반복|지정 자료 후보|전환 여유 부족|챕터 구분|리듬 변화|출처 연결|핵심어 제시|발화 시점 강조|챕터 시작 강조|원본 유지|정지 화면에 움직임',
  'Time range|Protected|No script|Script changed|Repeated script|Breathing room|Missing visuals|Style change|Reference mismatch|Repeated video|Selected match|Short handles|Chapter boundary|Vary cadence|Linked source|Signal the subject|Timed speech|Chapter accent|Keep edit|Animate still'
)
labels(
  [
    'All',
    'Scene',
    'Chapter',
    'Changed',
    'Original',
    'Directed',
    'Side by side',
    'Split screen',
    'Emotional arc',
    'Rhythm',
    'Duration',
    'Visual intensity',
    'Audio intensity',
    'Information density',
    'Minimal',
    'Subtle',
    'Balanced',
    'Strong',
    'Dynamic',
    'Question',
    'Cinematic',
    'General',
    'Beginner',
    'Expert',
    'Timeline',
    'Overview',
    'Automatic',
    'Cut',
    'Track',
    'Review',
    'Settings',
    'History',
    'Quality',
    'Scenes',
    'Advice',
    'Automatic direction',
    'User',
    'Draft'
  ],
  '전체|장면|챕터|변경됨|원본|연출본|나란히|화면 분할|감정 흐름|리듬|장면 길이|시각 강도|음악 레벨|정보 밀도|최소|은은하게|균형|강하게|역동적|질문|시네마틱|일반|초보|전문가|타임라인|개요|자동|컷|트랙|검토|설정|이력|품질|장면|제안|자동 연출|사용자|초안'
)
labels(
  [
    'Real Footage',
    'Chart',
    'Document Reference',
    'Technical Diagram',
    'Character Illustration',
    'Infographic',
    'User Video',
    'Warm light',
    'Low key',
    'Soft light',
    'Calm music',
    'Sparse texture',
    'Atmospheric',
    'Voice first',
    'Problem',
    'Strong Statement',
    'Data',
    'Story',
    'Countdown',
    'Visual Impact',
    'Real Video',
    'AI Image',
    'Stock Video',
    'Stock Image',
    'Motion Graphic',
    '3D Simulation',
    'normal',
    'minimal',
    'subtle',
    'dynamic'
  ],
  '실제 자료|도표|출처 자료|기술 설명도|인물 일러스트|인포그래픽|보유 영상|따뜻한 빛|어두운 조명|부드러운 빛|잔잔한 음악|절제된 음향|공간감|목소리 중심|문제|핵심 주장|자료|이야기|카운트다운|시각적 강조|실사 영상|AI 이미지|스톡 영상|스톡 이미지|모션그래픽|3D 시뮬레이션|보통|최소|은은하게|역동적'
)
export function useText() {
  const l = useLabel()
  return (k: string) => (map[k] ? l(...map[k]) : k)
}
