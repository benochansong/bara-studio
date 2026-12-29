const scale: Record<string, number> = {
  천: 1e3,
  백: 100,
  십: 10,
  만: 1e4,
  억: 1e8,
  조: 1e12,
  million: 1e6,
  billion: 1e9,
  trillion: 1e12
}
function amount(s: string) {
  let total = 0,
    part = 0,
    hasPart = false
  for (const m of s.toLowerCase().matchAll(/\d[\d,]*(?:\.\d+)?|million|billion|trillion|[조억만천백십]/g)) {
    const n = scale[m[0]]
    if (!n) {
      part += Number(m[0].replaceAll(',', ''))
      hasPart = true
    } else if (n < 10000) part = (hasPart ? part : 1) * n
    else {
      total += (hasPart ? part : 1) * n
      hasPart = false
      part = 0
    }
  }
  return (total + part) * (/[-−]/.test(s) ? -1 : 1)
}
export function numbers(text: string) {
  const arr = []
  const re =
    /(?:USD\s*|KRW\s*|[$₩]\s*)?[-−]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:\s*(?:[조억만천백십]+)(?:\s*(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)?)*(?:\s*(?:million|billion|trillion))?(?:\s*(?:퍼센트포인트|퍼센트|%p|%|USD|KRW|달러|원|년|개월|일|시간|명|kWh|km|mm|cm|kg|°C|V\b|m\b))?/gi
  const pattern = re
  for (const m of text.matchAll(pattern)) {
    const raw = m[0].trim(),
      unit = /%p|퍼센트포인트/i.test(raw)
        ? 'pp'
        : /%|퍼센트/.test(raw)
          ? '%'
          : /원|KRW|₩/i.test(raw)
            ? 'KRW'
            : /달러|USD|\$/i.test(raw)
              ? 'USD'
              : (raw.match(/년|개월|일|시간|명|kWh|km|mm|cm|kg|°C|V\b|m\b/i)?.[0] ?? '')
    const value = amount(raw)
    if (Number.isFinite(value))
      arr.push({ raw, value, unit, start: m.index, ratio: unit === '%' ? value / 100 : undefined })
  }
  return arr
}
export const year = (s: string) => s.match(/(?:^|[^\d])((?:19|20)\d{2})(?:년|\b)/)?.[1]
function dimensions(t: string) {
  return [
    /중앙값|중위|median/i.test(t) ? 'median' : /평균|mean|average/i.test(t) ? 'mean' : '',
    /월급|월평균|monthly/i.test(t) ? 'month' : /연봉|연간|annual/i.test(t) ? 'year' : '',
    /세전|pre.tax/i.test(t) ? 'gross' : /세후|after.tax/i.test(t) ? 'net' : '',
    /명목|nominal/i.test(t) ? 'nominal' : /실질|real terms/i.test(t) ? 'real' : '',
    /예상|전망|계획|예측|forecast|projected|plan to|aims? to/i.test(t)
      ? 'forecast'
      : /실적|확정|actual/i.test(t)
        ? 'actual'
        : '',
    t.match(/취업률|합격률|성장률|고용률|실업률|매출|순이익|영업이익/)?.[0] ?? ''
  ]
}
export type Issue =
  | 'period'
  | 'amount'
  | 'unit'
  | 'statistic'
  | 'basis'
  | 'missing'
  | 'forecast'
  | 'quote'
  | 'excess'
  | 'context'
  | 'unsupported'
  | 'scope'
export function compare(claim: string, excerpt: string, reference = ''): Issue[] {
  const issues = new Set<Issue>()
  const a = dimensions(claim),
    b = dimensions(excerpt)
  for (let i = 0; i < a.length; i++)
    if (a[i] && b[i] && a[i] !== b[i]) issues.add(i === 0 ? 'statistic' : i === 4 ? 'forecast' : 'basis')
  if (b[4] === 'forecast' && !a[4]) issues.add('forecast')
  const y = year(claim),
    ref = year(reference) || year(excerpt)
  if (y && ref && y !== ref) issues.add('period')
  if (y && !ref) issues.add('missing')
  const values = numbers(excerpt)
  for (const n of numbers(claim)) {
    if (n.unit === '년' && y && ref) continue
    const matches = values.filter((v) => v.unit === n.unit)
    if (!matches.length) issues.add(values.length ? 'unit' : 'missing')
    else if (!matches.some((v) => v.value === n.value)) issues.add('amount')
  }
  for (const m of claim.matchAll(/["“‘]([^”’"\n]+)["”’]/g)) if (!excerpt.includes(m[1])) issues.add('quote')
  if (/세계 최초|국내 최대|반드시|무조건|1위|always|everyone|인터뷰/i.test(claim)) issues.add('excess')
  if (!excerpt.trim()) issues.add('missing')
  return [...issues]
}
export function safety(text: string, support: string) {
  const w = compare(text, support)
  if (numbers(text).some((x) => !numbers(support).some((y) => x.unit === y.unit && x.value === y.value)))
    w.push('unsupported')
  return [...new Set(w)]
}
export const blocked = (s: string) =>
  /https?:\/\/|www\.|\b[0-9a-f]{8}-[0-9a-f]{4}-|\[(?:Ref|Source|E|S|근거|출처)?\s*\d+\]|(?:source|chunk|evidence)Id/i.test(
    s
  )
