import { indexLines, narration, type Board, type Scene, type Shot } from '../storyboard/model'
import { production, spans } from '../storyboard/requirements'
import { stable } from '../sync/model'
import { type Pair, type Field, type Intent, type Doc, type Book, type Variation, duo, both } from './model'
import { people, describe, references } from './profiles'
import { styles } from './styles'
import { lighting, angleTypes, shotTypes, positions, emotions, moods, times, compositions } from './presets'
export type Source = {
  s: Scene
  h: Shot
  index: number
  shotIndex: number
  name: string
  body: string
  plan: ReturnType<typeof production>
  digest: string
  technical: boolean
  eligible: boolean
}
const cache = new WeakMap<Board, Source[]>()
export function sources(b: Board) {
  if (cache.has(b)) return cache.get(b)!
  const m = indexLines(b),
    names = new Map(b.chapters.map((c) => [c.id, c.title]))
  const list = b.scenes.flatMap((s, index) => {
    const body = narration(m, s),
      name = names.get(s.chapter) ?? ''
    return spans(s).map(({ h, i, start }) => {
      const plan = production(b, s, h, start, m)
      return {
        s,
        h,
        index,
        shotIndex: i,
        name,
        body,
        plan,
        technical:
          /전기|산업|장비|압력|배관|냉동|용접|반도체|공장|로봇|기계|설비|기술|robot|industrial/i.test(
            name + ' ' + body
          ) || b.settings.style === 'Industrial',
        eligible: h.visual === 'AI Image' && s.footage !== 'Required',
        digest: stable(
          b.id,
          b.profile,
          s.id,
          s.title,
          s.keywords,
          s.english,
          s.footage,
          s.parts,
          body,
          name,
          h,
          plan.sourceIds,
          plan.evidence
        )
      }
    })
  })
  cache.set(b, list)
  return list
}
const industrial: [RegExp, Pair, Pair][] = [
  [
    /배전|전기|전압|electri/i,
    duo('electrical maintenance area', '전기설비 점검 구역'),
    duo('closed distribution cabinet and inspection record', '닫힌 배전반과 점검 기록')
  ],
  [
    /냉동|공조|냉매/,
    duo('HVAC plant room', '공조냉동 기계실'),
    duo('insulated ducts and cooling units', '단열 덕트와 냉각 장치')
  ],
  [
    /에너지|보일러|발전/,
    duo('energy management facility', '에너지 관리 시설'),
    duo('a row of heat exchangers', '열교환기 열')
  ],
  [
    /배관|용접/,
    duo('pipe fabrication workshop', '배관 가공 작업장'),
    duo('steel pipe sections on a rack', '거치대의 강관')
  ],
  [
    /안전|위험|보호/,
    duo('industrial training area', '산업 안전 교육장'),
    duo('protective equipment lockers', '보호구 보관함')
  ],
  [
    /로봇|자동화/,
    duo('automated factory', '자동화 공장'),
    duo('industrial robot inside a guarded cell', '구획된 공간 안의 산업용 로봇')
  ],
  [/반도체/, duo('semiconductor clean room', '반도체 클린룸'), duo('wafer pod', '웨이퍼 보관함')],
  [
    /항공|비행|교통/,
    duo('mobility research hangar', '교통 연구 격납고'),
    duo('concept aircraft', '개념 항공기')
  ],
  [/인공지능|서버/, duo('data center', '데이터센터'), duo('server cabinets', '서버 랙')]
]
const gestures: [RegExp, Pair][] = [
  [
    /책상.*앉|앉.*책상/,
    duo(
      'settling into a chair at a wooden desk, resting both hands on its surface',
      '나무 책상 앞 의자에 앉아 두 손을 책상에 올린 모습'
    )
  ],
  [
    /책을 펼|공부|교재|읽기/,
    duo(
      'carefully opening a study book on a small wooden desk',
      '작은 나무 책상에서 조심스럽게 교재를 펼치는 모습'
    )
  ],
  [
    /버스|정류장/,
    duo(
      'waiting beside a bus shelter, watching traffic pass',
      '버스 정류장 옆에서 지나가는 차들을 바라보는 모습'
    )
  ],
  [/산책|걸어|공원/, duo('walking slowly under the trees', '나무 아래를 천천히 걷는 모습')],
  [/기록|메모|적어|노트/, duo('making a short note by hand', '손으로 짧게 메모하는 모습')],
  [
    /퇴근|집에 돌아/,
    duo('putting down a work bag and pausing at the door', '가방을 내려놓고 문가에 잠시 멈춘 모습')
  ],
  [/휴식|잠들|쉼/, duo('resting the hands and breathing quietly', '두 손을 쉬며 조용히 숨을 고르는 모습')],
  [/시간|하루|일정/, duo('reviewing the day in a paper planner', '수첩으로 하루를 돌아보는 모습')],
  [/직장|업무|회사/, duo('closing a laptop at the end of the shift', '일과를 마치며 노트북을 닫는 모습')],
  [
    /점검|확인|안전/,
    duo('reviewing a checklist from a safe observation area', '관찰 구역에서 점검표를 검토하는 모습')
  ],
  [
    /비교|다른 사람/,
    duo('looking from one page to another, then pausing', '두 페이지를 번갈아 보다 멈추는 모습')
  ]
]
export function ratio(w: number, h: number) {
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
  const d = gcd(w, h)
  return w / d + ':' + h / d
}
export function framing(value: string, shot: string) {
  const [x, y] = value.split(':').map(Number),
    portrait = x < y
  return {
    position: portrait ? positions[0] : positions[1],
    margin: both([
      portrait
        ? duo(
            'vertical framing, keep the lower quarter and right edge clear for subtitles and controls',
            '세로 구도, 자막과 조작 버튼을 위해 아래 25%와 오른쪽 여백 유지'
          )
        : duo(
            (x === y ? 'square' : 'landscape') + ' framing, keep the lower fifth clear for subtitles',
            (x === y ? '정사각' : '가로') + ' 구도, 하단 20%는 자막용으로 비워 두기'
          ),
      shot === 'Full'
        ? duo(
            'include the whole body from head to toe, with space above and below',
            '머리부터 발끝까지 보이게 위아래 공간 확보'
          )
        : duo('')
    ])
  }
}
const protect = (d: Doc, k: Field) => d.locks.includes(k) || d.manual.includes(k)
export function direction(b: Board, book: Book, d: Doc, v: Source, variation: Variation = 'Camera', n = 0) {
  const { s, h, index: i, body } = v,
    c = book.config,
    cast = people(book, d),
    person = d.link.cast.length > 0,
    context = body + ' ' + h.description + ' ' + v.name,
    industrialScene =
      industrial.find(([pattern]) => pattern.test(v.name)) ??
      industrial.find(([pattern]) => pattern.test(context))
  const thought = /불안|고민|막막|제자리|힘들|걱정/.test(body)
    ? 4
    : /작은|결심|시작/.test(body)
      ? 6
      : /희망|내일|기대/.test(body)
        ? 2
        : /잠|휴식/.test(body)
          ? 12
          : i < b.scenes.length * 0.25
            ? 3
            : i > b.scenes.length * 0.8
              ? 8
              : 11
  const feeling = emotions[thought],
    light = /밤|저녁|잠들|퇴근/.test(context) ? 19 : v.technical ? 18 : 1
  const fallback = v.technical
    ? duo('industrial observation area', '산업 현장 관찰 구역')
    : duo('quiet everyday setting', '조용한 일상 공간')
  const choice = (key: Variation, x: Pair, options: Pair[]) =>
    n && variation === key ? options[(n + Math.max(0, options.indexOf(x))) % options.length] : x
  const style = styles[variation === 'Style' && n && !c.styleLock ? (c.style + n) % styles.length : c.style],
    loc = book.profiles.find((p) => p.id === d.link.location),
    objs = book.profiles.filter((p) => d.link.objects.includes(p.id))
  const camera = choice('Camera', shotTypes.find((v) => v[0] === h.camera) ?? shotTypes[4], shotTypes),
    sceneAction = (gestures.find(([r]) => r.test(body)) ?? gestures.find(([r]) => r.test(context)))?.[1]
  const environment = loc
    ? describe(loc)
    : (industrialScene?.[1] ??
      (/사무|회사/.test(context)
        ? duo('a quiet office', '조용한 사무실')
        : /집|아파트|책상/.test(context)
          ? duo('a small apartment with a window', '창문이 있는 작은 아파트')
          : fallback))
  const actualShot = (protect(d, 'shot') && d.intent.shot) || c.global.shot || camera
  const lens = ['Close Up', 'Extreme Close Up', 'Detail'].includes(actualShot[0])
    ? '85mm'
    : ['Wide', 'Extreme Wide', 'Aerial'].includes(actualShot[0])
      ? '24mm'
      : '50mm'
  const a: Intent = {
    subject: person
      ? duo(
          d.link.cast.length + ' featured ' + (d.link.cast.length === 1 ? 'person' : 'people'),
          '주요 인물 ' + d.link.cast.length + '명'
        )
      : (industrialScene?.[2] ??
        duo(v.plan.stock.englishKeywords[0] || 'environmental detail', s.keywords[0] || s.title)),
    character: cast,
    action: person
      ? (sceneAction ??
        [
          duo('pausing by a window', '창가에 잠시 멈춤'),
          duo('folding a letter', '편지를 접음'),
          duo('looking up from a notebook', '노트에서 시선을 들어 올림'),
          duo('straightening the objects on a desk', '책상 위를 정돈함')
        ][i % 4])
      : duo(
          'show the subject in context through a clear visual detail',
          '주요 세부를 중심으로 주변 맥락을 보여 주는 장면'
        ),
    expression: person ? both([duo('subtle expression', '절제된 표정'), feeling]) : duo(''),
    objects: both([
      ...objs.map((x) => describe(x)),
      ...(person && industrialScene ? [industrialScene[2]] : [])
    ]),
    environment,
    background: choice('Background', duo('quiet depth behind the subject', '피사체 뒤 차분한 공간감'), [
      duo('soft reflections', '은은한 반사'),
      duo('distant lights', '멀리 보이는 불빛'),
      duo('blurred architecture', '흐린 건축물')
    ]),
    time: light === 19 ? times[6] : times[4],
    light: choice('Lighting', lighting[light], lighting),
    angle: angleTypes.find((v) => v[0] === h.angle),
    shot: camera,
    lens: duo(lens),
    composition: choice('Composition', compositions[0], compositions),
    palette: c.palette,
    style: style.description,
    mood: choice(
      'Mood',
      v.technical ? moods[7] : thought === 4 ? moods[10] : thought === 2 ? moods[9] : moods[2],
      moods
    ),
    material: style.material,
    ratio: duo(b.settings.style === 'Shorts' ? '9:16' : ratio(b.width, b.height)),
    exclude: both([c.global.exclude ?? duo(''), style.avoid]),
    technical: v.technical
      ? duo(
          'conceptual illustration only, protective equipment where applicable, no wiring diagrams or technical labels',
          '설명용 개념 이미지, 해당 작업에 맞는 보호구 표현, 배선도와 기술 표기 제외'
        )
      : duo(''),
    ...c.global
  }
  if (variation === 'Creative' && n) {
    a.angle = angleTypes[n % angleTypes.length]
    a.composition = compositions[n % compositions.length]
  }
  for (const [key, pair] of Object.entries(d.intent))
    if (pair && protect(d, key as Field)) a[key as Field] = pair
  const framingPlan = framing(a.ratio![0], a.shot![0])
  a.position ??= framingPlan.position
  a.margin ??= framingPlan.margin
  if (c.styleLock) a.style = c.global.style ?? style.description
  return a
}
export function sourceKey(book: Book, d: Doc, v: Source) {
  return stable(
    v.digest,
    references(book, d).versions,
    d.link,
    book.config,
    Object.fromEntries(Object.entries(d.intent).filter(([k]) => d.manual.includes(k) || d.locks.includes(k)))
  )
}
