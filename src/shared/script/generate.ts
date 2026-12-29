import type { AIRequest } from '../ai/tasks'
import { type Settings, type Doc, type Chapter } from './model'
import { writerFormats } from './outputs'
import { count, names, outline, paragraph, prose } from './chapters'
import { voiceClock } from './timing'
import { rules, flow } from './templates'

export type Request = Pick<AIRequest, 'task' | 'format' | 'prompt' | 'system' | 'context'>
export type Ask = (r: Request) => Promise<string>
export const promptVersion = 'writer-1'
export function prompt(
  s: Settings,
  task: Request['task'],
  format: Request['format'],
  instruction: string
): Request {
  if (!s.topic.trim() && task !== 'TOPIC_GENERATION') throw Error('topic')
  const context = [
    { label: 'Reference', text: s.references, important: true },
    ...(s.citations
      ? s.sources.map((x) => ({
          label: 'Source',
          text: JSON.stringify([x.title, x.location, x.date, x.note]),
          important: true
        }))
      : [])
  ].filter((x) => x.text.trim())
  const input = {
    topic: s.topic,
    keywords: [s.keyword, s.keywords].join(' ').trim(),
    channel: [s.channel, s.description, s.identity, s.subjects].filter(Boolean).join('/'),
    audience: [s.audience, s.age, s.level].filter(Boolean).join('/'),
    style: s.style,
    tone: s.tone,
    purpose: s.purpose,
    depth: s.depth || (s.target > 600 ? 'deep' : s.target <= 90 ? 'brief' : 'standard'),
    avoid: s.avoid,
    terms: s.dictionary,
    visual: s.look,
    structure: s.content,
    order: flow[s.story],
    detail: s.detail.join('/'),
    rank: s.content === 'Ranking' ? [s.ranking, s.criterion].join(' ') : '',
    shorts: s.content === 'Shorts' ? s.shorts : '',
    instructions: s.instructions
  }
  return {
    task,
    format,
    context,
    system:
      'Write original YouTube narration in ' +
      (s.language === 'ko' ? 'natural Korean only (존댓말, 한국어)' : 'English only') +
      '. No fabricated figures, URLs, rankings, wages, eligibility, quotations, interviews, statistics or current events. Label hypothetical examples and forecasts. No stereotypes. ' +
      (s.unique ? 'Avoid repetition. ' : '') +
      'Adapt jargon, pace and examples to audience. Detail 0–5: sentence length/expertise/emotion/warmth/density/metaphors/examples/questions/emphasis/English terms.',
    prompt:
      JSON.stringify(input, (_, v) => (v === '' ? undefined : v)) +
      '\n' +
      rules[s.content] +
      '\n' +
      instruction
  }
}
export async function choices(s: Settings, what: 'ideas' | 'titles' | 'hooks', n: number, ask: Ask) {
  const common = '서로 다른 ' + n + '개만 생성. 클릭·조회수 보장, 과장, 근거 없는 공포와 허구 수치 금지. '
  if (what === 'ideas') {
    const r = prompt(
      s,
      'TOPIC_GENERATION',
      'scriptIdeas',
      common +
        '관련 영상 주제, 제목, 이유, 시청자, 요점, 분량(분), 유형, 자료, 검색어, 검토사항. 각 필드는 아주 짧게. 제외: ' +
        s.excluded +
        ' / ' +
        s.previous
    )
    return writerFormats.scriptIdeas.parse(JSON.parse(await ask(r))).ideas
  }
  const r = prompt(
    { ...s, content: 'Information', instructions: '', story: 'Arc' },
    'TITLE_GENERATION',
    n === 3 ? 'scriptThree' : n === 5 ? 'scriptFive' : 'scriptChoices',
    common +
      (what === 'titles'
        ? '간결한 영상 제목 후보. 유형 ' + s.titleType
        : '시작하는 ' + s.hookSeconds + '초 분량의 도입 나레이션 후보만. ' + s.hookType + ' ' + s.opening) +
      ' values 배열. 번호나 설명 금지.'
  )
  r.system =
    s.language === 'ko'
      ? '당신은 한국어 유튜브 카피라이터입니다. 작품 전체를 위한 후보 문구만 만드세요. 한 항목에 한 줄. 설명, 번호, 수치, 과장 금지.'
      : 'Write concise YouTube copy only. No claims or numbering.'
  r.prompt =
    JSON.stringify({
      topic: s.topic,
      subjects: s.items,
      style: s.style,
      audience: s.audience,
      excluded: s.excluded
    }) +
    '\n' +
    common +
    (what === 'titles'
      ? '동일한 전체 영상을 위한 짧은 제목을 다양하게 제안하세요. 제목만, 각 35자 이내. ' + s.titleType
      : '같은 영상의 첫 문장을 제안하세요. 시청자에게 던지는 완전한 질문 한 문장씩. ' +
        s.hookType +
        ' ' +
        s.hookSeconds +
        '초.') +
    ' 반드시 요청한 개수를 values 배열에 채우세요.'
  return [...new Set(writerFormats.scriptChoices.parse(JSON.parse(await ask(r))).values)].slice(0, n)
}
export async function alternatives(s: Settings, what: 'titles' | 'hooks', n: number, ask: Ask) {
  const all: string[] = []
  for (let i = 0; i < Math.ceil(n / 5) + 2 && all.length < n; i++) {
    const v = await choices({ ...s, excluded: all.join(', ') }, what, Math.min(5, n - all.length), ask)
    for (const x of v)
      if (
        typeof x === 'string' &&
        x.length <= (what === 'titles' ? 85 : 200) &&
        !all.includes(x) &&
        !unsupported(x, s) &&
        !/(조회수|수익|취업).{0,8}(보장|100%)|https?:\/\//i.test(x)
      )
        all.push(x)
  }
  if (all.length < n) throw Error('incomplete')
  return all
}
type ChapterPlan = import('./outputs').Plan['chapters'][number]
export async function plan(d: Doc, ask: Ask) {
  const s = d.settings,
    n = count(s)
  if (n > 30) throw Error('outline')
  const chapters: ChapterPlan[] = []
  let message = ''
  for (let i = 0; i < n; i += 5) {
    const size = Math.min(5, n - i)
    const r = prompt(
      s,
      'CHAPTER_GENERATION',
      size === 1 ? 'scriptPlanOne' : size === 5 ? 'scriptPlanFive' : 'scriptPlan',
      '영상 핵심 메시지와 본문 구성안. 도입과 요약 제외. 총 ' +
        n +
        '개 중 ' +
        (i + 1) +
        '번째부터 정확히 ' +
        size +
        '개 챕터. 순서와 주제를 지켜라. ' +
        JSON.stringify(names(s).slice(i, i + size)) +
        ' 이전 주제 제외 ' +
        JSON.stringify(chapters.map((x) => x.title.slice(0, 30))) +
        ' 각 제목, 목적, 핵심 메시지, 키워드, 화면, 조사할 사실을 한 구절씩만. 임금·응시조건은 조사 대상으로만 표기.'
    )
    const part = writerFormats.scriptPlan.parse(JSON.parse(await ask(r)))
    if (part.chapters.length !== size) throw Error('outline')
    message ||= part.message
    chapters.push(...part.chapters)
  }
  return outline(d, { message, chapters })
}
function direction(s: Settings, c: Chapter) {
  switch (c.role) {
    case 'hook':
      return '관심을 끄는 첫 질문만. ' + s.hookType
    case 'intro':
      return '영상에서 알아볼 것 소개. ' + s.opening
    case 'summary':
      return '짧게 핵심을 모아 결론 도출.'
    case 'outro':
      return '마무리 인사. ' + s.closing + (s.cta ? ' 행동 요청 포함.' : '')
    default:
      return '구체적으로 설명. 이전 내용과 자연스럽게 연결.'
  }
}
export function passage(d: Doc, i: number): Request {
  const c = d.chapters[i],
    s = d.settings,
    done = c.paragraphs.length,
    measure = voiceClock(s)
  const spent = c.paragraphs.flatMap((p) => p.sentences).reduce((a, x) => a + measure(x).seconds, 0)
  const sec = Math.max((c.target / c.parts) * 0.45, Math.min(90, (c.target - spent) / (c.parts - done)))
  const target = Math.max(8, Math.round(sec * s.speed * (s.language === 'ko' ? 1.72 : 0.57)))
  const focus = [
    '주요 업무 또는 핵심 원리',
    '과정과 배경, 쉬운 용어 풀이',
    '가상의 일상 적용 예시',
    '한계와 주의점, 실천 방법'
  ]

  const brief = {
    order: d.chapters.map((v) => v.title.slice(0, 42)),
    message: d.message,
    now: c.title,
    purpose: c.purpose,
    point: c.message,
    keywords: c.keywords,
    prior: d.chapters[i - 1]?.message,
    next: d.chapters[i + 1]?.title,
    used: d.chapters
      .slice(0, i + 1)
      .flatMap((v) => v.paragraphs.map((p) => p.direction.search.slice(0, 32)))
      .slice(-8)
  }
  const section = focus[Math.floor((done * focus.length) / c.parts)]
  const goal =
    c.role === 'body'
      ? '오직 「' +
        c.title +
        '」에 집중해 ' +
        section +
        ' 부분을 깊이 있게 설명하세요. 다른 챕터를 요약하지 마세요.'
      : direction(s, c)
  const instruction = [
    JSON.stringify(brief),
    goal,
    '이 챕터의 ' +
      (done + 1) +
      '/' +
      c.parts +
      ' 부분만. ' +
      (c.parts > 1 ? focus[Math.floor((done * focus.length) / c.parts)] : ''),
    '약 ' +
      Math.round(sec) +
      '초. ' +
      (s.language === 'ko' ? '공백 포함 ' + target + '자' : 'about ' + target + ' English words') +
      ', 약 ' +
      Math.max(1, Math.round(sec / 7)) +
      '문장.',
    'narration에는 읽을 말만. 소제목, 지시문, 괄호, 인용, 수치, 중국어 금지. ' +
      (c.role === 'body' ? '인사와 영상 맺음말 금지. ' : ''),
    'visual은 화면 한 구절, search는 자료 검색어, english는 영어 검색어.'
  ].join('\n')
  const q = prompt(s, 'SCRIPT_GENERATION', 'scriptPassage', instruction)
  q.prompt +=
    '\n' +
    goal +
    ' ' +
    (s.language === 'ko' ? '반드시 매끄러운 한국어 존댓말.' : 'In English.') +
    ' 한 문단으로 구체적인 내용만 작성. 도입 질문과 연령을 반복하지 마세요. 전기나 설비 등 위험 작업을 직접 따라 하는 사례를 배제하고 직무 이해에 집중하세요. 추정 수치와 출처 없는 통계 금지.'
  return q
}
export function nextChapter(d: Doc) {
  return d.chapters.findIndex((c) => !c.locked && c.paragraphs.length < c.parts)
}
export async function fill(d: Doc, ask: Ask, save: (d: Doc) => void, only?: string) {
  for (;;) {
    const i = d.chapters.findIndex(
      (c) => (!only || c.id === only) && !c.locked && c.paragraphs.length < c.parts
    )
    if (i < 0) return d
    const result = writerFormats.scriptPassage.parse(JSON.parse(await ask(passage(d, i))))
    const s = d.settings,
      text = result.narration.trim()
    if (
      (s.language === 'ko' && !/[가-힣]/.test(text)) ||
      /https?:\/\/|<\/?think>|(?:연봉|취업률).{0,18}\d+/.test(text) ||
      d.chapters.some((c) => c.paragraphs.some((p) => prose(p) === text))
    )
      throw Error('invalid')
    if (unsupported(text, s)) throw Error('unsourced')
    const p = paragraph(text, s, s.visuals ? result : undefined)
    d = {
      ...d,
      chapters: d.chapters.map((c, k) => (k === i ? { ...c, paragraphs: [...c.paragraphs, p] } : c))
    }
    save(d)
  }
}

export function unsupported(text: string, s: Settings) {
  const data = [s.topic, s.references, ...(s.citations ? s.sources.map((x) => x.note) : [])].join(' ')
  return [
    ...text.matchAll(
      /(?:[$₩]\s*)?\d[\d,.]*\s*(?:%|퍼센트|배\b|만원|억|달러|년대|년생|million|percent|billion)/gi
    )
  ].some((v) => !data.includes(v[0]))
}
