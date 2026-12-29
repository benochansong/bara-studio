import { duo, type Pair, type Field } from './model'
import { cameras, angles } from '../storyboard/catalog'
export function pairs(en: string, ko: string): Pair[] {
  const b = ko.split('|')
  return en.split('|').map((v, i) => duo(v, b[i]))
}
export const lighting = pairs(
  'natural daylight|soft window light|golden hour|blue hour|early morning light|sunset glow|overcast light|moonlight|studio lighting|three point lighting|Rembrandt lighting|rim lighting|backlighting|side lighting|dramatic low key|high key lighting|volumetric light|neon lighting|industrial lighting|warm desk lamp',
  '자연광|부드러운 창가 빛|황금 시간대|푸른 시간대|이른 아침 빛|노을빛|흐린 날의 빛|달빛|스튜디오 조명|삼점 조명|렘브란트 조명|윤곽광|역광|측광|극적인 로키|하이키|입체 광선|네온 조명|산업 조명|따뜻한 책상 조명'
)
export const colors = pairs(
  'warm brown|warm beige|golden sunset|soft pastel|natural green|ocean blue|deep navy|teal and orange|monochrome|black and white|industrial gray|cyberpunk neon|vintage sepia|muted earth',
  '따뜻한 갈색|따뜻한 베이지|황금빛 노을|부드러운 파스텔|자연의 녹색|바다색|짙은 남색|청록과 주황|단색|흑백|산업 회색|사이버펑크 네온|빈티지 세피아|차분한 흙빛'
)
export const moods = pairs(
  'peaceful|dramatic|warm|emotional|mysterious|energetic|motivational|professional|serious|optimistic|reflective|futuristic',
  '평화로운|극적인|따뜻한|감성적인|신비로운|활기찬|동기 부여|전문적인|진지한|낙관적인|사색적인|미래적인'
)
export const emotions = pairs(
  'happy|sad|hopeful|anxious|concerned|confident|determined|lonely|relieved|curious|surprised|focused|calm|nostalgic|inspired',
  '행복|슬픔|희망|불안|걱정|자신감|결심|외로움|안도|호기심|놀람|집중|차분함|그리움|영감'
)
export const times = pairs(
  'dawn|sunrise|morning|noon|afternoon|sunset|evening|night|midnight',
  '여명|일출|아침|정오|오후|해질녘|저녁|밤|자정'
)
export const weather = pairs(
  'clear|cloudy|rain|heavy rain|snow|fog|mist|wind|storm',
  '맑음|흐림|비|폭우|눈|안개|옅은 안개|바람|폭풍'
)
export const seasons = pairs('spring|summer|autumn|winter', '봄|여름|가을|겨울')
export const compositions = pairs(
  'rule of thirds|centered composition|symmetrical composition|leading lines|golden ratio|negative space|foreground framing|layered composition|diagonal composition|minimal composition|split composition|dynamic composition',
  '삼분할|중앙 구도|대칭 구도|시선 유도선|황금비|여백|전경 프레임|다층 구도|대각선 구도|최소 구도|분할 구도|역동적 구도'
)
export const positions = pairs(
  'center|frame left|frame right|upper left|upper right|lower left|lower right|foreground|midground|background',
  '중앙|왼쪽|오른쪽|왼쪽 위|오른쪽 위|왼쪽 아래|오른쪽 아래|전경|중경|배경'
)
export const shotTypes = pairs(
  cameras.join('|'),
  '대원경|원경|전신|무릎 위|중경|가슴 위|근접|초근접|오버헤드|1인칭|어깨 너머|설정 샷|세부|삽입|항공|기술 단면'
)
export const angleTypes = pairs(
  angles.join('|'),
  '눈높이|하이 앵글|로우 앵글|수직 하향|사선|측면|정면|후면|등각'
)
export const ratios = ['16:9', '9:16', '1:1', '4:5', '3:2', '2:3', '4:3', '21:9'].map((v) => duo(v))
export const negatives = pairs(
  'added text|watermarks|logos|incorrect anatomy|extra limbs|duplicate subjects|distorted faces|cropped body|wrong object count|inconsistent clothing|irrelevant background|visual artifacts|incorrect perspective|borders|excessive blur',
  '문자|워터마크|로고|인체 왜곡|여분의 팔다리|인물 복제|얼굴 변형|신체 잘림|물체 수 오류|의상 불일치|불필요한 배경|시각 결함|잘못된 원근|테두리|과도한 흐림'
)
export const presets: Partial<Record<Field, Pair[]>> = {
  palette: colors,
  light: lighting,
  angle: angleTypes,
  shot: shotTypes,
  expression: emotions,
  time: times,
  weather,
  season: seasons,
  mood: moods,
  composition: compositions,
  position: positions,
  ratio: ratios,
  exclude: negatives,
  lens: '14|18|24|28|35|50|70|85|100|135|200'
    .split('|')
    .map((n) => duo(n === '100' ? '100mm Macro' : n + 'mm')),
  margin: pairs(
    'subtitle safe lower band|title safe area|space for a lower third|left text space|right text space|room for thumbnail copy',
    '하단 자막 안전 영역|제목 안전 영역|하단 제목 공간|왼쪽 글자 여백|오른쪽 글자 여백|썸네일 글자 공간'
  ),
  effects: pairs(
    'falling leaves|rain drops|snow particles|floating dust|volumetric fog|atmospheric perspective|light rays|reflections',
    '낙엽|빗방울|눈송이|떠다니는 먼지|입체 안개|공기 원근법|빛줄기|반사'
  )
}
export const outfits = pairs(
  'office attire|casual wear|work uniform|winter coat|home outfit|outdoor outfit|formal suit',
  '사무용 복장|평상복|작업복|겨울 코트|실내복|야외복|정장'
)
export const sheetViews = pairs(
  'front view|side view|back view|three quarter view|full body from head to toe|upper body|face close up|neutral expression',
  '정면|측면|후면|사선|머리부터 발끝까지 전신|상반신|얼굴 근접|무표정'
)
export const sheetEmotions = pairs(
  'neutral|happy|sad|concerned|surprised|confident|thoughtful|determined',
  '중립|행복|슬픔|걱정|놀람|자신감|사색|결심'
)
