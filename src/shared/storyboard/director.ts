import { uid } from '../script/model'
import { keywords } from '../script/review'
import { distinct, type Line, type Scene, type Settings, type Shot, narration } from './model'
import { cameras } from './catalog'
const dictionary: [RegExp, string, string][] = [
  [
    /전기|배전|electric/i,
    '전기설비 유지보수',
    'Industrial electrician, Electrical maintenance, Electrical control panel'
  ],
  [/안전|위험|safety/i, '산업 안전 점검', 'Industrial safety inspection, protective equipment'],
  [/공조|냉동|냉매/, '공조 냉동 설비', 'HVAC technician, refrigeration system'],
  [/에너지|보일러/, '에너지관리', 'Industrial boiler, energy efficiency'],
  [/배관|용접/, '배관 용접', 'Pipe fitting, industrial welding'],
  [/양자|큐비트|quantum/i, '양자컴퓨팅', 'Quantum computing, dilution refrigerator'],
  [/반도체|웨이퍼|chip/i, '반도체 공정', 'Semiconductor wafer, clean room'],
  [/인공지능|AI\b/, '인공지능', 'Artificial intelligence, server racks'],
  [/로봇|자동화|robot/i, '로봇 자동화', 'Robotic arm, industrial automation'],
  [/항공|비행|항로/, '미래 항공', 'Urban air mobility, electric aircraft'],
  [/퇴근|직장|회사|사무실/, '사무실 일상', 'Office worker, everyday life'],
  [/도시|산업단지|지역/, '도시 전경', 'City skyline, industrial district'],
  [/비교|임금|연봉|통계/, '데이터 비교', 'Statistics, comparative analysis']
]
const location = /산업단지|위치|전라|경기[도]|대한민국|서울|일본|미국|[가-힣]+시에서|location|district/i
const sim = /중력|작동|원리|구조|단면|시뮬레이션|내부|궤도|물리|큐비트|비행|gravity|mechanism/i
const tech = /공정|설비|기술|양자|기계|인공지능|로봇|반도체|항공|automation|technology/i
const stat =
  /연봉|임금|매출|시장 규모|성장률|인구|업률|생산량|투자|점유율|가격|평균|통계|%|퍼센트|만 ?원|salary|revenue/i
const rules: [Scene['roles'][number], RegExp][] = [
  ['Interview', /인터뷰|interview/i],
  ['Warning', /위험|사고|주의|warning/i],
  ['Ranking', /순위|\d위|ranking/i],
  ['Comparison', /비교|차이|반면|장단점|대비|compare/i],
  ['Map', location],
  ['Statistics', stat],
  ['Data Visualization', /그래프|차트|chart/i],
  ['Historical Context', /당시|과거|역사|histor/i],
  ['Timeline', /\d{4}년|이후|연대/],
  ['Company', /삼성|IBM|기업|회사|inc\b/i],
  ['Person', /인물|교수|대표자|씨는|박사|person/i],
  ['Product', /출시|제품|모델|product/i],
  ['Simulation', sim],
  ['Technology', tech],
  ['Problem', /제자리|문제|어려|고민|막막/],
  ['Solution', /해결|방법|대안/],
  ['Background', /배경|원인|이유|때문/],
  ['Example', /사례|예를|가령|example/i],
  ['Real Footage', /현장|실제 모습/],
  ['Hook', /[?？]/],
  ['Introduction', /소개|알아보|살펴보/],
  ['Highlight', /핵심|중요|기억/],
  ['Summary', /정리|요약/],
  ['Conclusion', /결론|마무리/],
  ['Call to Action', /구독|댓글|subscribe/i],
  ['Information', /자격|정보|면허/]
]
export function entities(text: string) {
  return distinct(
    text.match(
      /(?:\d+억\s*)?\d[\d,.]*\s*(?:만\s*원|년\s*\d+월|GHz|%|V|원|년|위|개)?|[A-Z]+(?:\s[A-Z0-9]+)*|[가-힣]+(?:교수|기사|시설|기술자|산업단지|산업|기업)|삼성전자|여수|전라남도|서울|대한민국|미국|로봇|인공지능|반도체|양자컴퓨팅|항공|따라서|때문|결과/g
    ) ?? []
  )
}
export function summary(lines: Line[]) {
  const group = (key: 'chapter' | 'paragraph') => {
    const groups = new Map<string, Line[]>()
    for (const x of lines) {
      const a = groups.get(x[key]) ?? []
      a.push(x)
      groups.set(x[key], a)
    }
    return Array.from(groups, ([id, a]) => ({
      id,
      message: a[0].hint?.title || a[0].text.slice(0, 120),
      topics: keywords(a.map((l) => l.text).join(' '))
        .slice(0, 5)
        .map((v) => v[0])
    }))
  }
  return {
    topics: keywords(lines.map((l) => l.text).join(' '))
      .slice(0, 10)
      .map((v) => v[0]),
    chapters: group('chapter'),
    paragraphs: group('paragraph'),
    sentences: lines.map((l) => ({
      id: l.id,
      entities: entities(l.text),
      claims: l.claims,
      keywords: l.keywords,
      method: l.model || 'Rules',
      mood: /힘들|문제|불안|걱정|어렵/.test(l.text)
        ? 'Tension'
        : /희망|시작|기회|미소/.test(l.text)
          ? 'Hope'
          : 'Neutral'
    }))
  }
}
export function directScene(
  map: Map<string, Line>,
  k: Settings,
  parts: Scene['parts'],
  start: number,
  end: number,
  reason: string,
  index: number,
  last: boolean,
  chapterStart: boolean,
  rate: number
): Scene {
  const ls = parts.map(([key]) => map.get(key)!),
    l = ls[0],
    raw = narration(map, { parts }),
    style = k.style,
    ko = k.lang === 'ko',
    growth = style === 'Growth',
    short = style === 'Shorts',
    doc = style === 'Documentary',
    hint = l.hint
  const found = rules.filter(([, r]) => r.test(raw)).map(([key]) => key)
  const roles: Scene['roles'] = distinct<Scene['roles'][number]>([
    ...(!index
      ? ['Opening' as const]
      : last
        ? ['Outro' as const]
        : chapterStart
          ? ['Chapter Title' as const]
          : []),
    ...found,
    'Explanation'
  ])
  const important =
    chapterStart ||
    found.some((x) =>
      ['Warning', 'Comparison', 'Ranking', 'Conclusion', 'Highlight', 'Statistics', 'Company'].includes(x)
    )
  const priority: Scene['priority'] =
    !index || last || found.includes('Warning')
      ? 'Critical'
      : important
        ? 'High'
        : found.includes('Background')
          ? 'Supporting'
          : !raw
            ? 'Optional'
            : 'Normal'
  const required =
    /인터뷰|실제.{0,16}(사고|현장|모습|실험|기록|생산)|사고 현장|사건 당시|기록 영상|성능 실험|interview|actual footage/i.test(
      raw
    )
  const graph = stat.test(raw),
    compare = found.includes('Comparison'),
    historical = style === 'History',
    diagram = tech.test(raw),
    physics = sim.test(raw),
    varied = k.variation > 0 && index % Math.round(2 / k.variation) === 1
  const visual: Shot['visual'] = required
    ? 'Real Video'
    : graph
      ? 'Chart'
      : location.test(raw)
        ? 'Map'
        : compare
          ? 'Comparison Table'
          : growth
            ? 'AI Image'
            : historical
              ? found.includes('Timeline')
                ? 'Timeline Graphic'
                : 'Still Image'
              : physics
                ? '3D Simulation'
                : /자격|면허/.test(raw)
                  ? 'Document Highlight'
                  : style === 'Economic'
                    ? 'Infographic'
                    : short
                      ? 'Text Animation'
                      : diagram && (style === 'Industrial' || style === 'Science' || varied)
                        ? 'Technical Diagram'
                        : found.includes('Ranking')
                          ? 'Motion Graphics'
                          : style === 'Science'
                            ? 'Infographic'
                            : style === 'Custom'
                              ? 'Mixed Composition'
                              : style === 'Career' && varied
                                ? 'Still Image'
                                : 'Stock Video'
  const flat = [
    'Comparison Table',
    'Chart',
    'Technical Diagram',
    'Infographic',
    'Text Animation',
    'Timeline Graphic',
    'Document Highlight'
  ].includes(visual)
  const footage: Scene['footage'] = required
    ? 'Required'
    : flat
      ? 'Graphics'
      : visual === '3D Simulation'
        ? 'Simulation'
        : growth
          ? 'Illustration'
          : historical
            ? 'Review'
            : doc || l.real
              ? 'Preferred'
              : 'Stock'
  const word = dictionary.find(([r]) => r.test(raw)),
    terms = distinct(
      [
        word?.[1] ?? '',
        ...entities(raw),
        ...keywords(raw)
          .slice(0, 4)
          .map((v) => v[0]),
        ...l.keywords
      ].filter(Boolean)
    ).slice(0, 10)
  const english = (
    hint?.english ||
    word?.[2] ||
    l.english ||
    [
      ...terms.filter((v) => /[A-Za-z]/.test(v)),
      growth
        ? 'Quiet reflection, daily routine'
        : diagram
          ? 'Industrial facility, equipment inspection'
          : 'Documentary detail, establishing shot'
    ].join(', ')
  ).slice(0, 4000)
  const label = terms[0] ?? l.text.slice(0, 28)
  const title = (hint?.title || raw.slice(0, 54) || label).slice(0, 300)
  const description = (
    hint?.visual ||
    l.visual ||
    (ko
      ? label +
        ' · ' +
        (required
          ? '실제 기록 확보'
          : flat
            ? '출처와 핵심 정보 강조'
            : growth
              ? '일상 속 표정과 손동작'
              : physics
                ? '구조와 작동 과정 재현'
                : '주변 환경에서 주요 동작으로')
      : label +
        ' · ' +
        (required
          ? 'Obtain original record'
          : flat
            ? 'Highlight evidence and key facts'
            : growth
              ? 'Expression and daily gestures'
              : physics
                ? 'Illustrate internal operation'
                : 'Establish setting and isolate the action'))
  ).slice(0, 4000)
  const frames = end - start,
    now = Date.now()
  const first: Shot = {
    id: uid(),
    frames,
    visual,
    description,
    asset: '',
    audio: '',
    camera:
      visual === 'Map'
        ? 'Aerial'
        : physics || visual === 'Technical Diagram'
          ? 'Technical Cutaway'
          : /공장|전경|시설/.test(raw)
            ? 'Wide'
            : /부품|세부/.test(raw)
              ? 'Close Up'
              : growth
                ? varied
                  ? 'Close Up'
                  : 'Medium'
                : chapterStart
                  ? 'Establishing'
                  : varied
                    ? 'Detail'
                    : 'Medium Wide',
    angle: visual === 'Map' ? 'Top Down' : physics ? 'Three Quarter' : 'Eye Level',
    motion:
      flat || required
        ? 'Static'
        : growth || doc
          ? 'Slow Zoom In'
          : varied
            ? 'Pan Left'
            : visual === 'Still Image'
              ? 'Ken Burns'
              : 'Static',
    intensity: flat ? 0 : growth || doc ? 0.2 : important ? 0.42 : 0.3,
    focus: [0.5, 0.46],
    transition:
      short || graph
        ? 'Cut'
        : chapterStart
          ? 'Fade In'
          : historical || (varied && doc)
            ? 'Cross Dissolve'
            : 'Cut',
    fade: Math.min(0.4, frames / rate / 3),
    graphic: !index
      ? 'Main Title'
      : chapterStart
        ? 'Chapter Title'
        : graph
          ? 'Data Panel'
          : compare
            ? 'Comparison Panel'
            : found.includes('Ranking')
              ? 'Ranking Number'
              : /자격|면허/.test(raw)
                ? 'Information Card'
                : found.some((x) => x === 'Person' || x === 'Company')
                  ? 'Lower Third'
                  : short || important || growth
                    ? 'Keyword Highlight'
                    : l.sources.length
                      ? 'Source Citation'
                      : 'None',
    sound: found.includes('Warning')
      ? 'Warning'
      : graph
        ? 'Number Reveal'
        : chapterStart
          ? 'Title Reveal'
          : important
            ? 'Highlight'
            : '',
    sources: distinct(ls.flatMap((x) => x.sources)),
    review: 'Draft',
    disclosure: required
      ? 'Original'
      : growth
        ? 'AI Generated'
        : visual === '3D Simulation'
          ? 'Simulation'
          : flat
            ? 'Illustration'
            : 'Reference',
    manual: false
  }
  const shots = [first]
  if (frames / rate > Math.max(10, k.max) && !flat && !required && k.variation > 0.1) {
    first.frames = Math.ceil(frames * 0.55)
    shots.push({
      ...first,
      id: uid(),
      frames: frames - first.frames,
      camera: cameras[6],
      transition: 'Cut',
      graphic: 'None',
      motion: 'Static'
    })
  }
  return {
    id: uid(),
    chapter: l.chapter,
    title,
    parts,
    start,
    end,
    reason,
    roles,
    priority,
    footage,
    keywords: terms,
    english,
    shots,
    notes: '',
    locked: false,
    manual: false,
    star: false,
    repeat: 'Auto',
    exception: '',
    updated: now,
    created: now
  }
}
