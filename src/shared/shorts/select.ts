import {
  frameCount,
  uid,
  section,
  candidate,
  rate,
  type Candidate,
  type Segment,
  type Options
} from './schema'
import type { Context } from './context'
import { rankGroups } from './ranking'
import { table } from '../oneclick/plan'
const dependent =
  /^(그래서|그러나|앞에서|앞서|이것|그것|이러한|그런데|두 번째 이유|따라서|그는|그리고|또한|하지만|however\b|therefore\b|as mentioned)/i
const condition = /(?:라면|지만|면|해서|경우|\bif|unless|although|,|중)$/i
const important =
  /핵심|결론|방법|중요|이유|비교|주의|대신|결국|해야|기억|first|important|conclusion|because|\d+\s*(?:%|원|위|억)/i
const meaningful = /[%?？]|(?:기술|기사|자격|위험|안전|산업|성장|과정|기업|변화|왜|어떻게|수치|도움)/
export const risk = (text: string) => dependent.test(text.trim()) || condition.test(text.trim())
export function protect(text: string) {
  return [
    ...text.matchAll(
      /\d[\d,.]*(?:\s*(?:%|만 원|억 원|년|명|위|달러|개월|원|개|점))?|않|아닙|없|아닌|경우|대상|중에서|전망|조건|한해|보장|\b(?:not|if|unless|never|only)\b/gi
    )
  ].map((x) => x[0].trim())
}
export function tokens(text: string) {
  const words = text.match(/[\p{L}][\p{L}\d]{1,}|\d+(?:[.,]\d+)*(?:\s*(?:만 원|%|년|명|위|원|점))?/gu) ?? []
  return [...new Set(words.filter((x) => !/(?:니다|세요|에서|습니다|것은|있다|하는|그리고|입니다)$/.test(x)))]
    .sort(
      (a, b) =>
        Number(important.test(b) || meaningful.test(b)) - Number(important.test(a) || meaningful.test(a))
    )
    .slice(0, 8)
}
export function overlap(a: Segment[], b: Segment[]) {
  const duration = (v: Segment[]) => v.reduce((n, x) => n + x.to - x.from, 0)
  return Math.min(
    1,
    a.reduce(
      (n, x) => n + b.reduce((m, y) => m + Math.max(0, Math.min(x.to, y.to) - Math.max(x.from, y.from)), 0),
      0
    ) / Math.max(1, Math.min(duration(a), duration(b)))
  )
}
export function similarity(a: string, b: string) {
  const words = (x: string) => new Set(x.toLocaleLowerCase().match(/[\p{L}\d]+/gu) ?? [])
  const x = words(a),
    y = words(b)
  return [...x].filter((w) => y.has(w)).length / Math.max(1, new Set([...x, ...y]).size)
}
function quiz(o: Options) {
  const q = o.quiz
  if (
    !q?.verified ||
    !o.source.trim() ||
    q.answer >= q.options.length ||
    ![q.question, ...q.options, q.explanation].every((s) => s.trim()) ||
    new Set(q.options).size !== q.options.length
  )
    throw Error('quiz')
  const ko = o.language === 'ko',
    line = (title: string, text: string, span: number) => section({ title, text, span, reference: o.source })
  return [
    [
      line(ko ? '문제' : 'Question', q.question, 12),
      line(ko ? '선택지' : 'Choices', q.options.map((v, i) => String(i + 1) + '. ' + v).join('\n'), 10),
      ...[5, 4, 3, 2, 1].map((i) => line(ko ? '생각할 시간' : 'Think', String(i), 1)),
      line(ko ? '정답' : 'Answer', String(q.answer + 1) + '. ' + q.options[q.answer], 5),
      line(ko ? '해설' : 'Explanation', q.explanation, 18),
      line(ko ? '핵심 기억' : 'Remember', q.options[q.answer], 10)
    ]
  ]
}
function groups(a: Context): Segment[][] {
  const { p, r, spans, fps } = a,
    o = r.options,
    m = o.mode
  if (['Ranking', 'Top3', 'Top5', 'Top10', 'Winner', 'Versus'].includes(m)) return rankGroups(a)
  if (m === 'Quiz') return quiz(o)
  if (m === 'Table' || (m === 'Data' && (a.chartData.length || o.data))) {
    if (o.data) table(o.data)
    else if (!a.chartData.length) throw Error('data')
    return [
      [
        section({
          kind: 'Chart',
          from: 0,
          to: o.data ? 0 : r.sourceFrames,
          title: o.title || p.name,
          text: o.script.slice(0, 4000),
          reference: o.source || a.sourceReferences.join(' · ')
        })
      ]
    ]
  }
  if (m === 'Script' || m === 'Images') {
    const images = p.mediaAssets.filter((v) => v.type === 'image' && (!o.asset || v.id === o.asset))
    if (m === 'Images' && !images.length) throw Error('missing')
    const lines = o.script
      .split(/\n|(?<=[.!?])\s+/)
      .map((x) => x.trim())
      .filter(Boolean)
    if (!lines.length) throw Error('script')
    return [
      lines.map((text, i) =>
        section({
          title: o.title || tokens(text).slice(0, 2).join(' ') || p.name,
          text,
          visual: m === 'Images' ? images[i % images.length].id : '',
          reference: o.source
        })
      )
    ]
  }
  if (!r.sourceFrames || !spans.length || (o.asset && !a.media)) throw Error('missing')
  if (
    m === 'Chapter' &&
    !o.asset &&
    a.chapters.length &&
    a.chapters.every(
      (v) => v.durationFrames && v.durationFrames >= o.min * fps && v.durationFrames <= o.duration * fps
    ) &&
    !a.ctx
  ) {
    return a.chapters.map((v) => [
      section({
        kind: 'Source',
        from: v.frame,
        to: v.frame + v.durationFrames!,
        title: v.name,
        sourceId: v.id,
        chapter: v.id,
        visual: spans.find((x) => x.from >= v.frame && x.from < v.frame + v.durationFrames!)?.visual ?? '',
        reference: o.source
      })
    ])
  }
  if (m === 'Manual') {
    const end = o.to || o.from + Math.round(o.duration * fps)
    if (end > r.sourceFrames || end <= o.from) throw Error('duration')
    return [
      [
        section({
          kind: 'Source',
          from: o.from,
          to: end,
          title: o.title || a.media?.name || p.name,
          text: o.script.slice(0, 4000),
          visual: o.asset,
          reference: o.source
        })
      ]
    ]
  }
  const items = spans.filter(
    (x, i) => (o.intro || i > 0) && (o.ending || i < spans.length - 1) && x.to - x.from >= 1
  )
  if ((m === 'Summary' || m === 'Trailer' || m === 'Compare') && o.combine) {
    const result: Segment[] = []
    let left = o.duration * fps
    const num = Math.max(2, Math.min(items.length, Math.floor(o.duration / (m === 'Trailer' ? 4 : 7))))
    for (let i = 0; i < num; i++) {
      const x = items[Math.round((i * (items.length - 1)) / (num - 1))]
      if (x && !result.includes(x) && !risk(x.text) && x.to - x.from <= left) {
        result.push(x)
        left -= x.to - x.from
      }
    }
    return result.length ? [result] : []
  }
  const out: Segment[][] = []
  for (let i = 0; i < items.length && out.length < 2500; i++) {
    const first = items[i]
    if (m === 'Chapter' && first.chapter && first.chapter === items[i - 1]?.chapter) continue
    if ((m === 'QA' && !/[?？]/.test(first.text)) || (m === 'Data' && !/\d/.test(first.text))) continue
    const group: Segment[] = []
    let used = 0
    for (
      let j = i > 0 && dependent.test(first.text) ? i - 1 : i;
      j < items.length && group.length < 150;
      j++
    ) {
      const x = items[j]
      if (m === 'Chapter' && x.chapter && x.chapter !== first.chapter && group.length) break
      if (used + x.to - x.from > fps * o.duration && group.length) break
      if (x.to - x.from > fps * o.duration && !x.text) {
        group.push({ ...x, to: x.from + Math.round(fps * o.duration) })
        break
      }
      if (x.to - x.from > fps * o.max) break
      group.push(x)
      used += x.to - x.from
    }
    if (group.length && (used >= fps * o.min || group[0].to - group[0].from >= fps * o.min)) out.push(group)
  }
  return out
}
export function hook(title: string, o: Options) {
  const ko = o.language === 'ko'
  const l = (
    ko
      ? [
          '무엇을 살펴볼까요?',
          '눈여겨볼 정보',
          '핵심 내용',
          '중심 단어',
          '순위 공개',
          '숫자로 읽기',
          '비교 포인트',
          '어떤 문제일까요?',
          '방법 살펴보기',
          '변화의 과정',
          '기억할 한마디',
          '왜 그럴까요?',
          '장면으로 확인하기',
          '개념 해설',
          '빠른 요약'
        ]
      : [
          'What matters?',
          'Worth noting',
          'Key point',
          'In focus',
          'The ranking',
          'In numbers',
          'Compare',
          'The problem',
          'A way forward',
          'What changed',
          'A thought',
          'Why?',
          'Watch closely',
          'Explained',
          'At a glance'
        ]
  )[o.hook]
  return (l + '   /   ' + title).slice(0, 190)
}
export function ending(o: Options) {
  return (
    o.language === 'ko'
      ? [
          '마무리',
          '핵심 정리',
          '기억할 문장',
          '순위 요약',
          '어떻게 생각하시나요?',
          '채널 이야기',
          '구독으로 함께해 주세요',
          '자세한 내용은 본편에서',
          '다음 이야기',
          '처음으로'
        ]
      : [
          'Closing',
          'Takeaway',
          'Remember',
          'Ranking recap',
          'What do you think?',
          'Channel',
          'Subscribe',
          'Watch the full story',
          'Next episode',
          'Back to the start'
        ]
  )[o.end]
}
export function find(a: Context) {
  const { r, p, fps } = a,
    o = r.options,
    ko = o.language === 'ko'
  if (o.min > o.duration || o.max < o.duration || !o.weights.some(Boolean)) throw Error('duration')
  const raw = groups(a).map((segments, i) => {
    const first = segments[0],
      last = segments.at(-1)!,
      multiple = segments.some((x) => x.rank !== first.rank),
      txt = segments.map((x) => x.text).join(' '),
      key = tokens(txt)
    const rawTitle = first.rank
      ? multiple
        ? 'TOP ' +
          new Set(segments.map((x) => x.item)).size +
          '  ·  ' +
          (a.rankingData?.subtitle || (ko ? '순위 요약' : 'Ranking'))
        : (ko ? first.rank + '위  ' : '#' + first.rank + '  ') + first.topic
      : o.title ||
        (first.kind === 'Chart'
          ? first.title
          : first.text && first.title.match(/\.(?:png|jpg|mp4)$/i)
            ? key.slice(0, 3).join('  ')
            : first.title) ||
        p.name
    const title = rawTitle.replace(/\.(?:mov|mp4|avi|mkv|webm|wav|mp3)$/i, '')
    const bad =
      dependent.test(first.text) || condition.test(last.text) || (/[?？]$/.test(last.text) && o.mode === 'QA')
    const visual = segments.some((x) => x.visual || x.rank || x.kind === 'Chart'),
      voice = segments.some((x) => x.voice) || a.media?.metadata.hasAudio
    const energy = a.audioEnergy.slice(Math.floor((first.from / fps) * 4), Math.ceil((last.to / fps) * 4))
    const insight = !!first.rank || important.test(txt) || meaningful.test(txt),
      visualChange = a.scan?.boundaries.some((t) => t >= first.from && t < last.to)
    const scores = [
      insight ? 95 : txt ? 68 : 35,
      bad ? 30 : txt ? 90 : 45,
      /[?？]/.test(txt) || first.rank ? 94 : 68,
      visualChange ? 98 : visual ? 86 : 60,
      energy.length ? Math.round((100 * energy.reduce((s, t) => s + t, 0)) / energy.length) : voice ? 78 : 50,
      txt ? 80 : 40,
      100,
      first.kind === 'Source' ? 65 : 90
    ]
    const hasCues = a.subs.some((c) => c.startFrame >= first.from && c.endFrame <= last.to)
    const warnings = [
      ...(bad ? ['context'] : []),
      ...(!txt && !a.chartData.length && !hasCues ? ['noText'] : []),
      ...(!voice && !a.voices.length && o.audio === 'Original' ? ['silent'] : []),
      ...(a.media?.type === 'video' ? ['baked'] : []),
      ...(a.scan?.transcript?.some(
        (x) => x.end > first.from && x.start < last.to && (x.confidence ?? 1) < 0.6
      )
        ? ['confidence']
        : [])
    ]
    const reasons = [
      first.rank ? 'ranking' : insight ? 'information' : visualChange ? 'change' : txt ? 'sentence' : 'range',
      ...(!bad && txt ? ['complete'] : [])
    ]
    return candidate.parse({
      id: uid(),
      title: title.slice(0, 300),
      mode: o.mode,
      description: txt.slice(0, 4000),
      keywords: key,
      hook: hook(title, o),
      closing: ending(o),
      segments,
      duration: frameCount(o),
      scores,
      score: total(scores, o),
      warnings,
      reasons,
      status: 'Pending',
      selected: false,
      locked: false,
      created: r.createdAt + i
    })
  })
  if (!['Chapter', 'Ranking', 'Winner'].includes(o.mode)) raw.sort((a, b) => b.score - a.score)
  const picked: Candidate[] = []
  for (const c of raw) {
    if (picked.length >= (o.count || 10)) break
    const dup = picked.some(
      (x) => overlap(c.segments, x.segments) > o.overlap || similarity(c.description, x.description) > 0.86
    )
    if (dup) continue
    if (picked.some((x) => x.segments[0].visual && x.segments[0].visual === c.segments[0].visual)) {
      c.warnings.push('repeat')
      c.scores[6] = 45
      c.score = total(c.scores, o)
    }
    if (c.score >= o.threshold) picked.push(c)
  }
  return picked
}
function total(scores: number[], o: Options) {
  return Math.round(
    scores.reduce((n, v, i) => n + v * o.weights[i], 0) / o.weights.reduce((n, v) => n + v, 0)
  )
}
export function rankingSeries(a: Context) {
  if (a.rankingData?.snapshot.length !== 10) throw Error('ranking')
  const select = (mode: Options['mode'], duration: number) => {
    const options = { ...a.r.options, mode, duration, min: 15, max: 180, count: 10 }
    return find({ ...a, r: { ...a.r, options } }).map((x) => ({ ...x, options }))
  }
  const single = select('Ranking', 45),
    winner = select('Winner', 60)[0]
  return [
    ...single.map((x) => (x.segments[0].rank === 1 && winner ? winner : x)),
    ...select('Top3', 60),
    ...select('Top10', 60)
  ]
}
export function allocate(a: Context, c: Candidate) {
  const o = c.options ?? a.r.options,
    f = rate(o),
    n = frameCount(o)
  const rows = structuredClone(c.segments)
  const min = rows.map((x) => {
    const audio = a.p.mediaAssets.find((v) => v.id === x.voice)
    const source = x.kind === 'Source' ? Math.max(1, Math.round(((x.to - x.from) * f) / a.fps)) : 0
    return Math.max(1, source, Math.ceil((audio?.metadata.duration ?? 0) * f), x.minimum)
  })
  const spare = n - min.reduce((s, v) => s + v, 0)
  if (spare < 0) throw Error('duration')
  const weights = rows.map((x, i) =>
    x.kind === 'Source'
      ? i === rows.length - 1
        ? 1
        : 0
      : o.mode === 'Quiz'
        ? x.span
        : o.pace === 0
          ? Math.max(2, x.text.length)
          : Math.max(10, Math.sqrt(x.text.length) * 5)
  )
  const sum = weights.reduce((n, v) => n + v, 0)
  let at = 0,
    carry = 0
  rows.forEach((x, i) => {
    x.offset = at
    const prev = carry
    carry += weights[i]
    x.span = min[i] + Math.round((carry * spare) / sum) - Math.round((prev * spare) / sum)
    at += x.span
  })
  return rows
}
