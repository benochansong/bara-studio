// Opt in for a single utterance. Never change the caption or an existing take.
const small =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' '
  )
const tens = 'zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
const levels = ['', 'thousand', 'million', 'billion', 'trillion']
function chunk(n: number, british: boolean): string {
  if (n < 20) return small[n]
  if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? '-' + small[n % 10] : '')
  return (
    small[Math.floor(n / 100)] +
    ' hundred' +
    (n % 100 ? (british ? ' and ' : ' ') + chunk(n % 100, british) : '')
  )
}
function words(text: string, british: boolean) {
  const digits = text.replaceAll(',', '')
  if (digits.length > 15 || /^0\d/.test(digits)) return [...digits].map((d) => small[Number(d)]).join(' ')
  const groups: string[] = []
  let n = Number(digits)
  for (let i = 0; n; i++, n = Math.floor(n / 1000)) {
    if (n % 1000) groups.unshift(chunk(n % 1000, british) + (i ? ' ' + levels[i] : ''))
  }
  return groups.join(' ') || 'zero'
}
const months = 'January February March April May June July August September October November December'.split(
  ' '
)
const ordinal =
  '- first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth twenty-first twenty-second twenty-third twenty-fourth twenty-fifth twenty-sixth twenty-seventh twenty-eighth twenty-ninth thirtieth thirty-first'.split(
    ' '
  )
export type Term = { source: string; spoken: string }
export function englishSpeech(source: string, tag: string, terms: Term[] = []) {
  const british = /^en-GB/i.test(tag)
  const read = (n: string) => words(n, british)
  const rule = new Map(terms.map((t) => [t.source, t.spoken]))
  const expanded = source.replace(
    /\[\[\d+ms\]\]|\b\d{4}-\d\d-\d\d\b|(?<![\w.])[$£₩]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?%?(?!\w)|\b[A-Za-z][A-Za-z'-]*\b/g,
    (v) => {
      if (v.startsWith('[[')) return v
      if (rule.has(v)) return rule.get(v)!
      if (/^[a-z]/i.test(v))
        return /^(AI|API|GPU|CPU|TTS|STT|USB|UK|USA|USD|KRW)$/.test(v) ? [...v].join(' ') : v
      if (v.includes('-')) {
        const [y, m, d] = v.split('-')
        const date = new Date(v + 'T00:00:00Z')
        if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== v) return v
        const day = ordinal[+d],
          month = months[+m - 1]
        return (british ? 'the ' + day + ' of ' + month : month + ' ' + day) + ', ' + read(y)
      }
      const [, mark, n, f, pct] = v.match(/^([$£₩]?)([\d,]+)(?:\.(\d+))?(%?)$/)!
      const dollars = mark === '$',
        pounds = mark === '£',
        one = n === '1'
      const unit = dollars
        ? one
          ? ' dollar'
          : ' dollars'
        : pounds
          ? one
            ? ' pound'
            : ' pounds'
          : mark === '₩'
            ? ' won'
            : ''
      let out = read(n)
      if ((dollars || pounds) && f && f.length <= 2) {
        const cents = f.padEnd(2, '0')
        return (
          out +
          unit +
          (+cents
            ? ' and ' +
              read(String(+cents)) +
              (pounds ? (+cents === 1 ? ' penny' : ' pence') : +cents === 1 ? ' cent' : ' cents')
            : '')
        )
      }
      if (f) out += ' point ' + [...f].map((d) => small[+d]).join(' ')
      return out + unit + (pct ? ' percent' : '')
    }
  )
  return expanded
}
