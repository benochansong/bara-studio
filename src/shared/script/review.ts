import type { Doc, Sentence } from './model'
import { duration } from './timing'
import { body, complete, prose } from './chapters'
export const patterns = {
  money: /연봉|급여|소득|임금|원화|달러|천원|만원|\d[\d,.]*\s*(만|억|조)?\s*원|\$|salary|wages/i,
  date: /\d+\s*(년|월|일|개월|시간|분기|주일|주간|days?|months?|years?)|\d{4}[-/.]\d+/i,
  statistic: /%|퍼센트|통계|증가율|확률|평균|평균치|statistics|percent/i,
  number: /\d/,
  law: /법률|법령|법적|조항|규정|의무|법상|legislation/i,
  qualification: /응시|자격|면허|취득|시험|certificate|eligibility/i,
  quote: /말했|밝혔|따르면|발표|[“”"]|said|according to/i,
  business: /실적|매출|영업이익|계약|수주|earnings|contract/i,
  performance: /성능|처리량|속도|효율|정확도|performance/i,
  study: /연구|실험|보고서|논문|조사 결과|research/i,
  ranking: /순위|\d위|최초|최고|가장|ranking|top \d/i,
  forecast: /시장|전망|예측|예상|미래|성장률|forecast/i,
  technical:
    /전기|전압|냉매|용접|항공|비행|양자|반도체|수소|자동화|기계|점검|가스|화재|안전|electrical|aircraft|quantum|welding|safety/i,
  link: /https?:\/\//i
}
export const claims = (text: string) =>
  Object.entries(patterns)
    .filter(([, r]) => r.test(text))
    .map(([k]) => k)
export const exaggerated = (s: string) => /무조건|보장|100%|반드시 성공|충격|guarantee/i.test(s)
const tokenize = (text: string) => text.toLowerCase().match(/[\p{L}\d]{2,}/gu) ?? []
export function keywords(text: string) {
  const map = new Map<string, number>()
  for (const v of tokenize(text)) map.set(v, (map.get(v) ?? 0) + 1)
  return [...map].sort((a, b) => b[1] - a[1])
}
export function facts(d: Doc) {
  const sources = new Set(d.settings.sources.map((x) => x.id))
  return d.chapters.flatMap((c) =>
    c.paragraphs.flatMap((p) =>
      p.sentences.flatMap((s) => {
        const claimType = claims(s.text)
        if (!claimType.length && !s.notes && !s.sources.length && s.review === 'unverified') return []
        const sourceIds = s.sources.filter((id) => sources.has(id))
        const reviewStatus =
          s.review === 'verified' || s.review === 'attached' || s.review === 'unverified'
            ? sourceIds.length
              ? 'attached'
              : 'needsSource'
            : s.review
        return [
          {
            id: d.id + '-' + s.id,
            projectId: d.projectId,
            scriptId: d.id,
            chapterId: c.id,
            sentenceId: s.id,
            originalClaim: s.text,
            claimType,
            sourceIds,
            referenceDate: d.settings.sources.filter((x) => sourceIds.includes(x.id)).map((x) => x.date),
            reviewStatus,
            reviewNotes: s.notes,
            createdAt: d.created,
            updatedAt: d.updated
          }
        ]
      })
    )
  )
}
type Finding = {
  level: 'warning' | 'review' | 'suggestion' | 'info'
  code: string
  first: string
  second?: string
}
export function review(d: Doc) {
  const readings = d.chapters.flatMap((c) => c.paragraphs.flatMap((p) => p.sentences))
  const findings: Finding[] = [],
    seen = new Map<string, Sentence>(),
    terms = new Map<string, Sentence>()
  const all = d.chapters.map(body).join('\n\n'),
    words = keywords(all)
  let longest = '',
    chars = 0,
    technical = 0
  const norm = (s: string) => s.replace(/[^\p{L}\d]/gu, '').toLowerCase()
  if (!complete(d)) findings.push({ code: 'missing', level: 'warning', first: '' })
  const first = (text: string) => readings.find((x) => x.text.includes(text))?.id ?? ''
  for (const term of [d.settings.keyword, ...d.settings.items.split(/[,|\n]/)]
    .map((x) => x.trim())
    .filter(Boolean))
    if (!norm(all).includes(norm(term)))
      findings.push({ code: 'omitted', level: 'review', first: readings[0]?.id ?? '' })
  for (const v of readings) {
    const key = norm(v.text),
      old = seen.get(key),
      first = v.id
    if (old && key) findings.push({ code: 'duplicate', level: 'warning', first, second: old.id })
    seen.set(key, v)
    if (v.text.length > longest.length) longest = v.text
    chars += v.text.length
    technical += v.text.match(/[A-Z]{2,}/g)?.length ?? 0
    if (v.text.length > 110) findings.push({ code: 'long', level: 'suggestion', first })
    if (exaggerated(v.text) || d.settings.avoid.split(',').some((x) => x.trim() && v.text.includes(x.trim())))
      findings.push({ code: 'exaggeration', level: 'review', first })
    if (v.stale) findings.push({ code: 'sync', level: 'info', first })
    for (const match of v.text.matchAll(
      /(\d[\d,.]*)\s*(개월|연도|년|월|일|만원|억 원|원|달러|명|개|배|%|시간|초|위|months?|years?|days?)?/gi
    )) {
      const topic =
        (v.text.slice(0, match.index).match(/[가-힣a-zA-Z]{2,}/g) ?? [])
          .at(-1)
          ?.replace(/[은는이가을를]$/, '') ?? ''
      const unit = match[2] ?? '',
        label = topic + ':' + unit
      const before = terms.get(label)
      if (before && before !== v && !before.text.match(/\d[\d,.]*/g)?.includes(match[1]) && (topic || unit))
        findings.push({
          code: patterns.money.test(v.text) ? 'money' : patterns.date.test(v.text) ? 'date' : 'number',
          level: 'review',
          first,
          second: before.id
        })
      terms.set(label, v)
    }
  }
  for (const alias of d.settings.dictionary.split(/[,\n]/)) {
    const [a, b] = alias.split('=').map((x) => x.trim())
    if (a && b && first(a) && first(b))
      findings.push({ code: 'terms', level: 'suggestion', first: first(a), second: first(b) })
  }
  const casual = readings.find((v) => /다[.!]$/.test(v.text) && !/(?:니다|습니다)[.!]$/.test(v.text))
  const formal = readings.find((v) => /(?:요|니다)[.!]$/.test(v.text))
  if (casual && formal)
    findings.push({ code: 'tone', level: 'suggestion', first: casual.id, second: formal.id })
  return {
    findings,
    stats: [
      all.length,
      all.replace(/\s/g, '').length,
      all.split(/\s+/).filter(Boolean).length,
      readings.length,
      d.chapters.flatMap((c) => c.paragraphs).length,
      d.chapters.length,
      Math.round(chars / (readings.length || 1)),
      technical
    ],
    longest,
    words
  }
}
export function scenePlan(d: Doc, clock = duration(d)) {
  const ranked = d.chapters.filter((c) => c.role === 'body').length
  let at = 0,
    rank = 0
  return d.chapters.flatMap((c) => {
    const ordered = !/무순위|unranked|분야별|by category/i.test(d.settings.ranking)
    const index = c.role === 'body' && d.settings.content === 'Ranking' ? ++rank : undefined
    const position =
      index && ordered ? (/마지막|last/i.test(d.settings.ranking) ? ranked - index + 1 : index) : undefined
    return c.paragraphs.map((p, i) => {
      const x = p.direction,
        start = at
      const estimatedDuration = p.sentences.reduce(
        (n, v) => n + (clock.rows.get(v.id)?.seconds ?? 0),
        i && clock.rows.get(p.sentences[0].id)?.actual === undefined ? d.settings.gap : 0
      )
      at += estimatedDuration
      return {
        chapterId: c.id,
        paragraphId: p.id,
        sentenceIds: p.sentences.map((v) => v.id),
        start,
        estimatedDuration,
        position,
        listIndex: index,
        rankingDraft: position !== undefined,
        title: c.title,
        narration: prose(p),
        visualType: x.type,
        description: x.visual || c.visual,
        keywords:
          x.search ||
          c.keywords ||
          keywords(prose(p))
            .slice(0, 4)
            .map((x) => x[0])
            .join(', '),
        englishKeywords: x.english,
        suggestedCameraMotion: x.camera,
        suggestedTransition: x.transition,
        sound: x.sound,
        requiresRealFootage: x.real,
        requiresSourceVerification: x.real || claims(prose(p)).length > 0,
        reconstruction: x.type === 'AI',
        caption: p.sentences.map((s) => s.text)
      }
    })
  })
}
