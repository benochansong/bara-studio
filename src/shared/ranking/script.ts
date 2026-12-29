import { digits, sino } from '../korean/numbers'
import { type RankingProject as R, type Ranked, type Scene, type Chapter, on } from './model'
import { digest } from '../duck/model'
import { timed, years } from './calculate'
export function speak(text: string, ko: boolean) {
  if (!ko) return text
  return text
    .replace(
      /TOP\s*(\d+)/gi,
      (_, n) =>
        '톱 ' +
        (['', '원', '투', '쓰리', '포', '파이브', '식스', '세븐', '에이트', '나인', '텐'][+n] || sino(n))
    )
    .replace(
      /(\d[\d,]*)(?:\.(\d+))?(위|%)?/g,
      (_, n, f, u) => sino(n) + (f ? ' 점 ' + digits(f) : '') + (u === '위' ? ' 위' : u ? ' 퍼센트' : '')
    )
}
export const fmt = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 6 })
export const value = (r: R, i: Ranked, k = r.criteria.find((x) => x.enabled)) => {
  if (!k) return ''
  const n = i.breakdown.find((x) => x.key === k.id)?.raw ?? i.values[k.id]
  return n == null ? '' : fmt(n) + k.unit
}
export function numberLabel(r: R, i: Ranked) {
  const n = i.rank,
    ending =
      n % 100 >= 11 && n % 100 <= 13
        ? 'th'
        : (({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th')
  return (
    (i.tie ? (r.language === 'ko' ? '공동 ' : 'Joint ') : '') +
    (r.format.includes('{n}') ? r.format : r.format + '{n}')
      .replaceAll('{n}', String(n))
      .replaceAll('{th}', ending)
  )
}
export const sourceLine = (r: R, i: R['items'][number]) =>
  [
    i.source.publisher || i.source.url || (r.language === 'ko' ? '출처 미입력' : 'Source missing'),
    i.source.period
  ]
    .filter(Boolean)
    .join(' · ')
export function disclosure(r: R, rows = r.snapshot) {
  const ko = r.language === 'ko'
  return [
    rows.some((i) => i.source.status === 'Sample') ? (ko ? '가상 테스트 자료' : 'SIMULATED DATA') : '',
    r.mode === 'Editorial' ? (ko ? '편집자 선정' : 'EDITORIAL') : '',
    rows.some((i) => i.forecast) ? (ko ? '예측 시나리오' : 'FORECAST') : '',
    rows.some((i) => !['Verified', 'Sample', 'User'].includes(i.source.status))
      ? ko
        ? '검증 필요'
        : 'REVIEW'
      : ''
  ]
    .filter(Boolean)
    .join('   /   ')
}
export function hooks(r: R) {
  const ko = r.language === 'ko',
    m = r.criteria.find((c) => c.enabled)?.name || (ko ? '선정 기준' : 'criteria')
  return (
    ko
      ? [
          '어떤 기준으로 비교하면 좋을까요?',
          m + '에 주목해 보세요.',
          '자료를 나란히 놓고 차이를 살펴봅니다.',
          '선택이 어렵다면 기준부터 확인해 보세요.',
          '오늘의 주제를 한 항목씩 짚어 봅니다.',
          '순위를 바꾸는 기준은 무엇일까요?',
          '한 가지 질문에서 시작합니다. 무엇을 비교할까요?',
          '지금부터 순위를 공개합니다.',
          '전망을 볼 때 어떤 가정을 확인해야 할까요?',
          '자료에 담긴 이야기를 따라가 봅니다.'
        ]
      : [
          'What makes a fair comparison?',
          'Watch the measure ' + m + '.',
          'Let’s compare these entries side by side.',
          'Choosing between options? Start with the criteria.',
          'Today we explore each entry in turn.',
          'What changes the order?',
          'First, what are we comparing?',
          'The countdown begins.',
          'Which assumptions shape this outlook?',
          'Follow the story in the data.'
        ]
  ).map((x) => r.title + '. ' + x)
}
export const revision = (r: R, i?: Ranked) =>
  digest([
    i,
    r.language,
    r.criteria,
    r.voice,
    r.mode,
    r.year,
    r.tone,
    r.media,
    r.camera,
    r.reveal,
    r.layout,
    r.top3,
    r.special,
    r.winner,
    r.format,
    r.style,
    r.auto,
    r.vertical,
    r.allowed
  ])
export function sceneFor(
  r: R,
  id: string,
  kind: Scene['kind'],
  heading: string,
  text: string,
  script: string,
  i?: Ranked,
  key?: string
): Scene {
  const ko = r.language === 'ko',
    body = on(r, 'Script') ? script.slice(0, 4000) : ''
  const reveal =
    i?.reveal ??
    (i?.rank === 1 && r.special ? 40 + r.winner : i && i.rank <= 3 && r.top3 ? 43 - i.rank : r.reveal)
  return {
    id,
    kind,
    heading: heading.slice(0, 4000),
    text: text.slice(0, 4000),
    script: body,
    spoken: speak(body, ko).slice(0, 4000),
    caption: body,
    translation: '',
    prompt: i
      ? (
          i.title +
          ' · ' +
          heading +
          (ko
            ? ' · 가로 여백이 있는 자료 삽화, 글자 없음'
            : ' · editorial illustration with negative space, no lettering')
        ).slice(0, 4000)
      : '',
    key,
    camera: on(r, 'Camera') ? r.camera : -1,
    transition: ['Fade', 'Slide', 'Cut', 'Scale'][r.style % 4] as Scene['transition'],
    sound: kind === 'Reveal' ? r.sound : undefined,
    reveal,
    locked: false,
    edited: [],
    start: 0,
    frames: 0,
    voiceFrames: 0,
    delay: 0,
    seconds: 0
  }
}
export function itemChapter(r: R, i: Ranked): Chapter {
  const ko = r.language === 'ko',
    n = numberLabel(r, i),
    scenes: Scene[] = [],
    compact = r.duration / r.snapshot.length <= 14,
    metrics = r.criteria.filter((c) => c.enabled && value(r, i, c))
  const put = (k: Scene['kind'], h: string, t: string, script: string, key?: string) => {
    if (k !== 'Reveal' && (r.skip.includes(k) || !on(r, 'Storyboard'))) return
    scenes.push(sceneFor(r, i.id + '/' + k + '/' + (key ?? ''), k, h, t, script, i, key))
  }
  const line = (i.tie ? (ko ? '공동 ' : 'Joint ') : '') + (ko ? i.rank + '위' : 'Number ' + i.rank)
  const intro = ko
    ? [
        line + '는 ' + i.title + '입니다.',
        line + ', ' + i.title + '입니다.',
        i.title + ', ' + line + '에 올랐습니다.'
      ]
    : [line + ' is ' + i.title + '.', line + ', ' + i.title + '.', i.title + ' takes ' + line + '.']
  const lead = (
    ko
      ? [
          '',
          '자료를 따라가 보죠. ',
          '함께 볼까요? ',
          '자, ',
          '기억할 점입니다. ',
          '자료를 보면, ',
          '이제 공개합니다. ',
          '천천히 살펴보죠. ',
          '주목해 보세요. ',
          '순위 소식입니다. '
        ]
      : [
          '',
          'Looking closer. ',
          'Let’s see. ',
          'Now, ',
          'Take note. ',
          'In the data, ',
          'Here it is. ',
          'Take a moment. ',
          'Watch closely. ',
          'In this report, '
        ]
  )[r.tone]
  const metric = metrics[0],
    detail = metric ? metric.name + '  ' + value(r, i, metric) : i.subtitle
  put(
    'Reveal',
    n,
    i.title,
    (compact ? '' : lead) + intro[i.displayOrder % 3] + (compact && detail ? ' ' + detail + '.' : '')
  )
  if (!compact) {
    put('Image', i.title, i.subtitle || detail, i.subtitle || '')
    for (const [key, t] of Object.entries(i.facts)) if (t.trim()) put('Card', key, t, key + '. ' + t, key)
    if (i.breakdown.length > 1)
      put(
        'Card',
        ko ? '종합 점수' : 'Composite score',
        fmt(i.score!) + ' / 100',
        (ko ? '평가 기준을 합산한 점수는 ' : 'The combined score is ') +
          fmt(i.score!) +
          (ko ? '점입니다.' : '.'),
        'total'
      )
    for (const c of metrics)
      put(
        'Metric',
        c.name,
        value(r, i, c),
        ko ? c.name + ' 수치는 ' + value(r, i, c) + '입니다.' : c.name + ' is ' + value(r, i, c) + '.',
        c.id
      )
    if (Object.keys(i.series).length >= 2)
      put(
        'Trend',
        ko ? '연도별 변화' : 'Annual change',
        i.title,
        ko ? '연도별 추이도 함께 살펴봅니다.' : 'Here is the change over time.'
      )
  }
  return {
    custom: false,
    id: i.id,
    item: i.id,
    rank: i.rank,
    revision: revision(r, i),
    start: 0,
    frames: 0,
    locked: i.locked,
    scenes
  }
}
export function story(r: R) {
  const ko = r.language === 'ko',
    out: Chapter[] = [],
    list = [...r.snapshot].sort((a, b) => a.displayOrder - b.displayOrder),
    long = r.duration > 90
  const block = (kind: Scene['kind'], heading: string, text: string, script = '', key = '') => {
    if (r.skip.includes(kind) || !on(r, 'Storyboard')) return
    const id = 'section/' + kind + key,
      s = sceneFor(r, id, kind, heading, text, script, undefined, key || undefined)
    out.push({ custom: false, id, revision: digest(s), start: 0, frames: 0, locked: false, scenes: [s] })
  }
  const labels = r.criteria
    .filter((c) => c.enabled)
    .map((c) => c.name + (r.mode === 'Weighted' ? ' ' + fmt(c.weight) + '%' : ''))
    .join('  ·  ')
  block('Intro', r.title, r.subtitle || disclosure(r), long ? hooks(r)[r.hook] : r.title)
  if (r.mode === 'Dynamic') {
    block('Race', r.title, years(r).join(' / '))
    return out
  }
  if (long) {
    const h = ko ? '선정 기준' : 'Criteria',
      t = ['Manual', 'Editorial', 'Imported'].includes(r.mode)
        ? r.description || disclosure(r) || r.title
        : labels
    block('Criteria', h, t, h + '. ' + t + (disclosure(r) ? '. ' + disclosure(r) : ''))
    block(
      'Countdown',
      'TOP ' + r.count,
      timed(r) ? r.year || years(r).at(-1)! : r.subtitle,
      ko ? '이제 순위를 살펴보겠습니다.' : 'Let’s see the ranking.'
    )
  }
  let top = false
  for (const [k, i] of list.entries()) {
    if (long && list.length >= 8 && k === Math.floor(list.length / 2))
      block(
        'Midpoint',
        ko ? '중간 점검' : 'Halfway',
        k + ' / ' + list.length,
        ko ? '이제 절반을 살펴봤습니다.' : 'We are halfway through.'
      )
    if (long && i.rank <= 3 && !top && r.top3 && list.length >= 3) {
      block('Podium', 'TOP 3', r.title, ko ? '상위 세 자리를 살펴봅니다.' : 'The top three.')
      top = true
    }
    out.push(itemChapter(r, i))
  }
  if (long)
    for (const c of r.criteria.filter((c) => c.enabled))
      if (list.some((i) => value(r, i, c)))
        block(
          'Compare',
          c.name,
          r.title,
          (ko ? '전체 항목 비교. ' : 'Comparing the entries. ') + c.name,
          c.id
        )
  const limit = Math.min(
    list.length,
    r.summary === 'Podium' ? 3 : r.summary === 'Top5' ? 5 : r.summary === 'Top10' ? 10 : list.length
  )
  for (let k = 0; k < limit; k += 10)
    block(
      'Summary',
      ko ? '전체 순위' : 'Final standings',
      r.title,
      k ? '' : ko ? '전체 순위를 다시 확인해 보세요.' : 'Here are the final standings.',
      String(k)
    )
  if (long) {
    const sources = [...new Set(list.map((i) => sourceLine(r, i)))]
    for (let k = 0; k < sources.length; k += 6)
      block(
        'Sources',
        ko ? '자료 출처' : 'Sources',
        sources.slice(k, k + 6).join('\n'),
        disclosure(r),
        String(k)
      )
    const closing = r.closing || (ko ? '시청해 주셔서 감사합니다.' : 'Thank you for watching.')
    block('Closing', closing, r.title, closing)
  }
  return out
}
