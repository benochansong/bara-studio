import { ui55 } from '../i18n/labels'
import { useLabel } from '../components/engine/state'
import { tabs, t, safe, settings } from './state'
import { phases, brushes, presets, modes, tools, fits } from '../../../shared/imageGen/model'
import { scopes } from '../../../shared/imageGen/plan'
const ko: Record<string, string> = {}
function map(keys: readonly string[], names: string) {
  const list = names.split('|')
  keys.forEach((k, i) => (ko[k] = list[i]))
}
map(tabs, '생성|일괄 생성|캐릭터|부분 편집|갤러리|비교|대기열|모델|설정')
map(
  phases,
  '대기|준비|참조 전송|생성 중|처리 중|결과 수신|저장 중|검토 대기|실패|서버 상태 미확인|취소됨|누락'
)
map(brushes, '브러시|사각형|자유 영역|지우개')
map(presets, '빠른 초안|균형|고품질|최고 품질|저메모리|사용자 지정')
map(modes, '로컬 우선|로컬 전용|외부 허용|직접 선택|사용자 워크플로')
map(tools, '생성|변형|부분 수정|영역 확장|AI 확대|일반 크기 조정|캐릭터')
map(fits, '맞춤|채우기|자르기|캔버스 확장|원본')
map(scopes, '샷|장면|선택 샷|현재 장|승인된 계획|전체|승인 문안|미생성|변경됨|재검토|실패')
map(
  'Beginner Standard Advanced Expert Approved Rejected Regenerate Grid List Large Compare Slider Overlay Prior Reference Front Left Right Back Three-quarter Full Upper Face Neutral Happy Sad Angry Surprised Concerned Confident Thoughtful Determined'.split(
    ' '
  ),
  '초급|표준|고급|전문가|승인됨|거절됨|재생성|격자|목록|크게|비교|슬라이더|겹침|이전|참조|정면|왼쪽|오른쪽|후면|사선|전신|상반신|얼굴|중립|행복|슬픔|분노|놀람|걱정|자신감|사색|결심'
)
map(
  'low medium high auto soft duplicate similar aspect transparent black white flat Hair Age Face Glasses Outfit Build Props Style Color Light Hands Framing Text'.split(
    ' '
  ),
  '낮음|중간|높음|자동|흐림 가능성|중복|유사|비율|투명|검정|흰색|단색|머리|나이|얼굴|안경|의상|체형|소품|화풍|색상|조명|손|구도|문자'
)
map(
  [
    'Add Selection',
    'New Sequence',
    'Replace Generated',
    'Update Linked',
    'Replace Range',
    'fit',
    'fill',
    'Unused',
    'Static',
    'Slow Zoom In',
    'Slow Zoom Out',
    'Pan Left',
    'Pan Right',
    'Tilt Up',
    'Tilt Down',
    'Ken Burns',
    'Focus Change'
  ],
  '선택 추가|새 시퀀스|생성 클립 교체|연결 갱신|구간 교체|맞춤|채우기|미사용|정지|천천히 확대|천천히 축소|왼쪽 이동|오른쪽 이동|위로 이동|아래로 이동|켄 번스|초점 전환'
)
const errors: Record<string, [string, string]> = {
  offline: ['Start ComfyUI and reconnect', 'ComfyUI를 실행한 뒤 다시 연결하세요'],
  model: ['Choose an installed model', '설치된 모델을 선택하세요'],
  node: ['Missing node', '노드 누락'],
  reference: ['Check the source image', '입력 이미지를 확인하세요'],
  mask: ['Check mask and source dimensions', '마스크와 원본 크기를 확인하세요'],
  expand: ['Use a larger canvas', '원본보다 큰 캔버스를 선택하세요'],
  saveFirst: ['Save the project first', '먼저 프로젝트를 저장하세요'],
  original: ['Real footage required', '실제 영상 필수'],
  empty: ['No targets or more than 600 outputs', '대상이 없거나 600장 초과'],
  resolution: ['Check dimensions and pixel limit', '해상도와 픽셀 한도를 확인하세요'],
  batch: ['Use Generate for prompt batches', '문안 일괄 처리에는 생성을 사용하세요'],
  workflow: ['Review API graph inputs and installed nodes', 'API 입력과 설치된 노드를 확인하세요'],
  uiWorkflow: ['Use API format, not editor JSON', '편집기 JSON은 API 형식으로 다시 저장하세요'],
  mapping: ['Check workflow bindings', '워크플로 입력 연결을 확인하세요'],
  untrusted: ['Unsupported or untrusted nodes', '미지원 또는 미검증 노드'],
  sampler: ['Check sampler and scheduler', '샘플러와 스케줄러를 확인하세요'],
  control: ['Check control image and range', '조건 이미지와 적용 구간을 확인하세요'],
  lora: ['Check LoRA family', 'LoRA 계열을 확인하세요'],
  privacy: ['Blocked by provider or privacy settings', '공급자 또는 개인정보 설정으로 차단됨'],
  budget: ['Check the verified price and spending limits', '확인된 단가와 비용 한도를 점검하세요'],
  auth: ['Check credentials in Cloud', '외부 AI 탭에서 인증을 확인하세요'],
  oom: [
    'GPU memory low. Reduce resolution or concurrency.',
    'GPU 메모리가 부족합니다. 해상도나 동시 작업 수를 낮추세요.'
  ],
  unknown: [
    'Remote state unknown. Recover before resubmitting.',
    '서버 처리 여부가 불확실합니다. 재요청 전 복구하세요.'
  ],
  disk: ['Free more disk space', '디스크 여유 공간을 확인하세요'],
  stale: ['Source changed. Review the latest version.', '원본이 변경되었습니다. 최신 버전을 검토하세요.'],
  locked: ['Check scene locks', '장면 잠금을 확인하세요'],
  replace: ['Check the locked or existing choice', '기존 선택과 잠금을 확인하세요'],
  invalid: ['Check inputs and output format', '입력 조건과 결과 형식을 확인하세요'],
  execution: ['Check the local workflow and model compatibility', '로컬 워크플로와 모델 호환성을 확인하세요'],
  prompt: ['Enter a prompt', '문안을 입력하세요'],
  cancelled: ['Cancelled', '취소됨'],
  size: ['File or project size limit exceeded', '파일 또는 프로젝트 크기 초과'],
  corrupt: ['Cannot decode the image', '손상된 이미지를 확인하세요'],
  duplicate: ['Check saved results first', '기존 결과를 먼저 확인하세요'],
  approval: ['Review and confirm the plan again', '계획을 다시 검토하고 확인하세요']
}
export const msg = (s: string) => {
  const [k, ...args] = s.split(' ')
  return errors[k] ? [t(...errors[k]), ...args].join(' ') : t('Check job', '작업 확인') + ' · ' + s
}
export const word = (key: string) => t(key, ko[key] ?? key)
export function Pick<T extends string>({
  items,
  value,
  on,
  title,
  disabled
}: {
  items: readonly T[]
  value: T
  on: (v: T) => void
  title?: string
  disabled?: boolean
}) {
  return (
    <label>
      {title}
      <select
        disabled={disabled}
        value={value}
        onChange={(e) => {
          const v = e.target.value as T
          safe(() => on(v))
        }}
      >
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
  title,
  n,
  on,
  min = 0,
  max = 8192,
  step = 1
}: {
  title: string
  n: number
  on: (v: number) => void
  min?: number
  max?: number
  step?: number
}) {
  return (
    <label>
      {title}
      <input
        type="number"
        key={n}
        defaultValue={n}
        min={min}
        max={max}
        step={step}
        onBlur={(e) => {
          const input = e.target
          if (input.value && input.validity.valid && +input.value !== n) safe(() => on(+input.value))
          else input.value = String(n)
        }}
      />
    </label>
  )
}
export function Dims({ width, height }: { width: number; height: number }) {
  const l = useLabel()
  return (
    <>
      <Num title={l(...ui55.common.uiWidth)} n={width} min={64} on={(width) => settings({ width })} />
      <Num title={l(...ui55.common.uiHeight)} n={height} min={64} on={(height) => settings({ height })} />
    </>
  )
}
export const size = (n: number) => Math.round(n / 1048576) + ' MiB'
