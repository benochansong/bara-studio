import { ui55 } from '../i18n/labels'
import { useLabel } from '../components/engine/state'
import {
  type Pair,
  duo,
  fields,
  detailKeys,
  groups,
  scopes,
  lengths,
  variations,
  modes
} from '../../../shared/visualPrompt/model'
import { views, tabs, label, safe } from './state'
import type { Source } from '../../../shared/visualPrompt/direction'
import type { Doc, Book } from '../../../shared/visualPrompt/model'
import type { Issue } from '../../../shared/visualPrompt/validate'
export type Item = { v: Source; d: Doc; data: Book }
export type Context = Item & { issues: Issue[]; rows: Source[] }
const names: Record<string, string> = {}
function map(keys: readonly string[], ko: string) {
  const list = ko.split('|')
  keys.forEach((k, i) => (names[k] = list[i]))
}
map(
  fields,
  '주제|인물|행동|표정|소품|환경|배경|시간대|날씨|조명|각도|샷 크기|렌즈|구도|팔레트|화풍|분위기|재질|화면 비율|제외 조건|위치|안전 여백|계절|효과|시대|기술 조건'
)
map(
  detailKeys,
  '붓질|캔버스|물감 두께|조화|경계|표면|그림자|대비|세부|분위기|방향|광량|색온도|경도|주변광|하이라이트|확산|안개|조리개|심도|초점|원근|흐림|높이|기울기|거리|프레이밍|기본색|보조색|강조색|배경색|밝은 색|그늘|채도|감정|장비|구조|안전|구성 요소|비율'
)
map(
  groups.Character,
  '역할|나이|외모|얼굴|피부|머리 모양|머리색|눈|눈썹|수염|체형|키|특징|장신구|성격|표정|메모'
)
map(groups.Costume, '상의|하의|겉옷|신발|장신구|색상|소재|계절|메모')
map(groups.Location, '유형|국가|지역|시대|건축|실내|배치|가구|소재|색상|조명|날씨|출처|메모')
map(scopes, 'AI 이미지|전체|현재 장|선택|현재 장면|현재 샷|미작성|변경됨|인물|장소|검토 대상|실패|즐겨찾기')
map(lengths, '최소|짧게|표준|상세|영화적 묘사|직접 지정')
map(modes, '엄격|균형|유연|사용자 지정')
map(variations, '카메라|조명|구도|분위기|배경|창의적 변형|화풍')
map(views, '목록|카드|표|분할|편집기|전체 화면')
map(tabs, '편집|세부 조건|프로필|스타일|참조|검사|비교|일괄 작업|내보내기|이미지 계획')
map(
  'Object Costume Face Color name outfit refs geometry dimensions facing interaction occlusion negative seed steps guidance width count quality format low medium high auto cast references params converted approved originals Both Generic Local Custom Blocked Conflict Warning Suggestion'.split(
    ' '
  ),
  '사물|의상|얼굴|색상|이름|기본 의상|참조|형태|치수|시선|상호 작용|가림|제외 조건|시드|단계|지침 강도|너비|수량|품질|형식|낮음|중간|높음|자동|프로필|참조|설정|변환 결과|승인만|원본 파일|모두|일반|로컬|사용자 지정|차단|충돌|경고|제안'
)
map(
  ['Ready', 'Needs Review', 'Missing Reference', 'Unsupported Model', 'Approved For Generation', 'Draft'],
  '준비|검토 필요|참조 누락|미지원 모델|생성 승인|초안'
)
export const word = (k: string) =>
  label(
    k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^[a-z]/, (x) => x.toUpperCase()),
    names[k] ?? k
  )
const reasons: Record<string, Pair> = {
  empty: ['No eligible shots', '대상 샷 없음'],
  stale: ['Source changed. Review and rebuild.', '입력이 변경되었습니다. 검토 후 다시 작성하세요.'],
  invalid: ['Check input or failed rows', '입력 또는 실패한 항목을 확인하세요'],
  size: ['Project exceeds size limit', '프로젝트 용량 초과'],
  model: ['Select an available language model', '사용할 수 있는 언어 모델을 선택하세요'],
  linked: ['In use, locked or duplicate', '사용 중, 잠김 또는 중복'],
  locked: ['Unlock before changing', '변경하려면 잠금을 해제하세요'],
  privacy: ['Local only', '로컬 전용'],
  missing: ['Write the prompt first', '먼저 작성하세요'],
  changed: ['Source changed. Regenerate and review.', '원본 변경, 다시 작성 후 검토'],
  sync: ['Check both languages', '한영 대조 필요'],
  details: ['Complete this field', '필수 항목 확인'],
  language: ['Compare EN and KO', '한영 차이 확인'],
  reference: ['Relink missing media', '누락된 미디어 다시 연결'],
  link: ['Missing profile', '프로필 누락'],
  cast: ['Check subject count', '인원 확인'],
  position: ['Separate people', '인물 위치 겹침'],
  appearance: ['Restore appearance', '인물 외형 복구'],
  costume: ['Check outfit and elapsed time', '의상 및 시간 경과 확인'],
  place: ['Restore place or object', '장소 또는 사물 복구'],
  continuity: ['Check continuity', '연속성 확인'],
  light: ['Light conflicts with time', '조명과 시간 충돌'],
  weather: ['Conflicting weather', '날씨 충돌'],
  framing: ['Check framing', '화각 확인'],
  lens: ['Review focal length', '초점 거리 확인'],
  margin: ['Leave room for subtitles', '자막 여백 확인'],
  ratio: ['Check resolution and ratio', '해상도와 비율 확인'],
  style: ['Check style', '화풍 확인'],
  missingField: ['Restore missing detail', '누락 조건 복원'],
  negative: ['Conflicting exclusions', '제외 조건 충돌'],
  long: ['Exceeds length target', '목표 길이 초과'],
  technical: ['Check technical sources', '기술 자료 검토 필요'],
  alternative: ['Alternative only', '대안 전용'],
  original: ['Original required', '실제 자료 필요'],
  unsupported: ['Unverified model', '모델 미검증'],
  limit: ['Limit exceeded', '한도 초과'],
  seed: ['Seed omitted', '시드 제외'],
  textOnly: ['No reference input', '참조 입력 미지원'],
  resolution: ['Choose multiples of 16', '16의 배수 사용'],
  guidance: ['Guidance too low', '지침 강도 낮음'],
  repeat: ['Similar composition. Vary the action.', '유사 구도, 행동 변경 제안']
}
export const reason = (k: string) =>
  reasons[k] ? label(...reasons[k]) : label('Please check', '확인 필요') + ' · ' + k
export function Pick<T extends string>({
  items,
  value,
  on,
  format = word,
  name
}: {
  items: readonly T[]
  value: T
  on: (k: T) => void
  format?: (a: T) => string
  name?: string
}) {
  return (
    <select
      aria-label={name}
      value={value}
      onChange={(e) => {
        const val = e.target.value as T
        safe(() => on(val))
      }}
    >
      {items.map((k) => (
        <option key={k} value={k}>
          {format(k)}
        </option>
      ))}
    </select>
  )
}
export function Dual({
  title,
  value = duo(''),
  on,
  presets = [],
  disabled,
  lock
}: {
  title: string
  value?: Pair
  on: (p: Pair) => void
  presets?: Pair[]
  disabled?: boolean
  lock?: () => void
}) {
  const l = useLabel()
  return (
    <div className="vp-pair">
      <span>
        {title}{' '}
        {lock && (
          <button aria-pressed={disabled} onClick={() => safe(lock)}>
            {disabled ? l(...ui55.visualPrompt.uiUnlock) : l(...ui55.common.uiLock)}
          </button>
        )}
      </span>
      {(['EN', 'KO'] as const).map((k, i) => (
        <input
          key={i}
          disabled={disabled}
          aria-label={title + ' ' + k}
          placeholder={k}
          value={value[i]}
          maxLength={4000}
          onChange={(e) => safe(() => on(i ? [value[0], e.target.value] : [e.target.value, value[1]]))}
        />
      ))}
      {!!presets.length && !disabled && (
        <select
          value=""
          aria-label={title + ' ' + l(...ui55.common.uiPreset)}
          onChange={(e) => safe(() => on(presets[+e.target.value]))}
        >
          <option value="" disabled>
            {l(...ui55.common.uiPreset)}
          </option>
          {presets.map((p, i) => (
            <option value={i} key={i}>
              {l(...p)}
            </option>
          ))}
        </select>
      )}
    </div>
  )
}
export function NumberBox({
  value,
  on,
  min = 1,
  max = 100,
  title
}: {
  value: number
  on: (n: number) => void
  min?: number
  max?: number
  title: string
}) {
  return (
    <label>
      {title}{' '}
      <input
        key={value}
        type="number"
        defaultValue={value}
        min={min}
        max={max}
        step="any"
        onBlur={(e) => {
          const el = e.currentTarget
          if (el.value && el.validity.valid && +el.value !== value) safe(() => on(+el.value))
          el.value = String(value)
        }}
      />
    </label>
  )
}
export async function copyText(t: string) {
  await navigator.clipboard.writeText(t)
}
