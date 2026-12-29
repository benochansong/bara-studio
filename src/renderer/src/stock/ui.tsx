import {
  type Candidate,
  type Provider,
  kinds,
  statuses,
  roles,
  rights,
  modes
} from '../../../shared/stock/model'
import { isExternal } from '../../../shared/stock/search'
import { assetUrl } from '../../../shared/media'
import { scopes } from '../../../shared/stock/plan'
import { t, tabs, safe, ask, ui } from './state'
const words: Record<string, string> = {}
function add(keys: string | readonly string[], translations: string) {
  const names = translations.split('|')
  ;(typeof keys === 'string' ? keys.split(' ') : keys).forEach((k, i) => {
    words[k] = names[i]
  })
}
add(tabs, '검색|장면 추천|컬렉션|다운로드|검색 기록|확보 현황|출처|서비스')
add(kinds, '전체|영상|사진|일러스트|벡터|애니메이션|AI 생성')
add(statuses, '검토 필요|사용 목적 확인 완료|출처 표시 필요|허가 필요|제한됨|미확인')
add(
  roles,
  '직접 촬영|실제 사건|실제 장소|원본 인터뷰|일반 참고 영상|설명용 스톡|AI 생성 설명 이미지|재구성|시뮬레이션|그래픽 설명'
)
add(rights, '상업적 사용|수정|재배포|로컬 저장|초상권|시설·재산권|오디오 사용')
add(modes, '음소거|원음 유지|환경음|오디오만|음량 지정')
add(scopes, '현재 샷|현재 장면|선택 샷|현재 장|전체|누락|실사 필수|이미지|교체')
add(
  [
    'Not applicable',
    'New Sequence',
    'Add Selection',
    'Replace Range',
    'Update Linked',
    'B-Roll',
    'Real Footage Focus',
    'Balanced Information',
    'AI Illustration Focus',
    'Documentary',
    'Custom'
  ],
  '해당 없음|새 시퀀스|선택 추가|구간 교체|연결 갱신|보조 영상|실사 중심|균형|AI 일러스트 중심|다큐멘터리|직접 지정'
)
add(
  'Local Catalog Allowed Any Landscape Portrait Square Relevant Latest Compact Standard Large List Compare Subject Visual Duration Resolution Framing Variety Favorites Waiting Checking Downloading Paused Validating Importing Completed Cancelled Failed Real Image Graphic',
  '로컬|사용자 자료|허용|모든 방향|가로|세로|정사각형|관련순|최신순|작게|보통|크게|목록|비교|주제|화면 내용|길이|해상도|구도|다양성|즐겨찾기|대기|확인|다운로드 중|일시정지|파일 검사|등록 중|완료|취소됨|실패|실사|이미지|그래픽'
)
add(
  'query auth rate network expired original short stale repeat offline license privacy disk address range audio model saveFirst board duplicate unsupported invalid locked replace empty overlap illustration busy size storage ratio response corrupt restricted cancelled ffmpeg',
  '검색어와 서비스를 선택하세요|서비스 탭에서 키를 등록하거나 다시 확인하세요|요청 한도 초과, 잠시 뒤 다시 시도하세요|서비스 연결을 확인하세요|링크가 만료되었습니다. 다시 검색하세요|실사 원본과 확인 근거가 필요합니다|구간이 너무 짧습니다. 다른 구간이나 자료를 선택하세요|프로젝트가 바뀌었습니다. 다시 확인하세요|이미 사용한 구간입니다|미디어를 다시 연결하세요|사용 조건, 검토일 및 저장 허가를 확인하세요|로컬 전용 설정에서는 외부 요청이 차단됩니다|디스크 공간을 확보하세요|허용하지 않은 주소입니다|서버 이어받기 불가|원음과 이용 허가를 확인하세요|로컬 언어 모델을 확인하세요|먼저 프로젝트를 저장하세요|스토리보드를 먼저 만드세요|중복 요청을 확인하세요|지원하지 않는 기능입니다|입력 및 파일 형식을 확인하세요|잠금 상태를 확인하세요|기존 선택과 잠금을 확인하세요|사용 가능한 자료가 없습니다|기존 클립과 겹칩니다|생성 이미지 승인과 자료 역할을 확인하세요|진행 중인 작업이 있습니다|크기 제한 초과|보안 저장소가 없습니다|목표 비율의 합은 100입니다|응답 파일을 확인하세요|손상된 파일입니다|제한된 자료입니다|취소했습니다|FFmpeg 경로를 확인하세요'
)
export const word = (k: string) => t(k, words[k] ?? k)
const errors: Record<string, string> = {
  query: 'Enter keywords and select providers',
  auth: 'Check the API key in Services',
  license: 'Review license and local storage permission',
  short: 'Choose a longer source range',
  expired: 'Search again for a fresh link',
  privacy: 'External requests are disabled in Local Only',
  original: 'Original footage and evidence required',
  repeat: 'Review the repeated range',
  stale: 'Review the updated project',
  offline: 'Relink offline media',
  saveFirst: 'Save the project first',
  illustration: 'Check approval and illustration role',
  replace: 'Check existing selection and locks',
  audio: 'Check audio permission and audio track',
  board: 'Create a storyboard first',
  disk: 'Free disk space',
  range: 'Server did not resume this version',
  rate: 'Wait for the request limit to reset',
  model: 'Check the local language model'
}
export const errorText = (s: string) =>
  s
    .split(' ')
    .map((k) => t(errors[k] ?? k, words[k] ?? k))
    .join(' ')
export const size = (n?: number) => (n ? (n / 1048576).toFixed(1) + ' MiB' : 'N/A')
export function Pick<T extends string>({
  items,
  on,
  value,
  label
}: {
  items: readonly T[]
  on: (k: T) => void
  value: T
  label?: string
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => on(e.target.value as T)}>
        {items.map((k) => (
          <option value={k} key={k}>
            {word(k)}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Num({
  label,
  n,
  on,
  min = 0,
  max = 20000,
  step = 1
}: {
  label: string
  n: number
  on: (n: number) => void
  min?: number
  max?: number
  step?: number
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        step={step}
        min={min}
        max={max}
        value={n}
        onChange={(e) => on(Math.min(max, Math.max(min, +e.target.value)))}
      />
    </label>
  )
}
export function Page({ url, provider, label }: { url: string; provider: Provider; label: string }) {
  return isExternal(provider) && url ? (
    <button onClick={() => safe(() => ask({ action: 'open', provider, url }))}>{label}</button>
  ) : (
    <span>{label}</span>
  )
}
export function Credit({ x }: { x: Candidate }) {
  return (
    <div className="st-source">
      <Page provider={x.provider} url={x.author || x.page} label={x.creator || '—'} /> ·{' '}
      <Page provider={x.provider} url={x.page} label={word(x.provider)} />
    </div>
  )
}
export function preview(x: Candidate, thumb = false) {
  if (x.offline) return ''
  if (x.media) return assetUrl(x.media, null, thumb && x.duration ? 'thumb' : 'asset')
  return thumb ? x.thumbnail : x.video || x.preview || x.thumbnail
}
export function Tabs() {
  const u = ui()
  return (
    <div className="st-row">
      {tabs.map((k) => (
        <button
          key={k}
          data-testid={'st-' + k}
          aria-pressed={u.tab === k}
          onClick={() => ui.setState({ tab: k })}
        >
          {word(k)}
          {k === 'Downloads' ? ' ' + u.tasks.length : ''}
        </button>
      ))}
    </div>
  )
}
