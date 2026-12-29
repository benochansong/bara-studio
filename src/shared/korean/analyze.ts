import { checkMapping, validateNumbers } from './quality'
import { DictionaryIndex, builtin, spell } from './dictionary'
import { numberAt, sino } from './numbers'
import { type Options, type Reading, type Match, type Token, options } from './model'
import { classify, g2p } from './prosody'
import { digest } from '../duck/model'
const symbols: Record<string, string> = {
  '+': '더하기',
  '-': '빼기',
  '×': '곱하기',
  '÷': '나누기',
  '=': '이퀄',
  '%': '퍼센트',
  '&': '앤드',
  '@': '골뱅이',
  ':': '콜론',
  '~': '에서',
  '/': '슬래시'
}
function protect(x: string): Match | undefined {
  const m = x.match(
    /^(?:https?:\/\/[^\s]+|www\.[^\s]+|[\w.+-]+@[\w.-]+\.[A-Za-z]+|[A-Z]:\\[^\s]+|\[\[\d+ms\]\])/i
  )
  if (m) return { n: m[0].length, say: m[0], type: m[0].includes('@') ? 'Email' : 'Protected', review: true }
}
function phrase(x: string): Match | undefined {
  const v = x.match(/^(Windows|Python|USB|HDMI|iPhone)\s+(\d+(?:\.\d+)*)/)
  if (v) {
    const title = (
      {
        Windows: '윈도우',
        Python: '파이썬',
        USB: '유에스비',
        HDMI: '에이치디엠아이',
        iPhone: '아이폰'
      } as Record<string, string>
    )[v[1]]
    return {
      n: v[0].length,
      say: title + ' ' + v[2].split('.').map(sino).join(' 점 '),
      type: 'Version',
      value: v[2],
      alternatives: v[0] === 'Windows 11' ? ['윈도우 일레븐'] : []
    }
  }
  const prod = x.match(/^(?:RTX|RX)\s*\d+(?: XT)?/)
  if (prod) return { n: prod[0].length, say: prod[0], type: 'Product', review: true }
  if (x.startsWith('V = IR')) return { n: 6, say: '브이는 아이 곱하기 알', type: 'Formula' }
  if (x.startsWith('km/h')) return { n: 4, say: '시속', type: 'Unit', alternatives: ['킬로미터 매 시간'] }
}
function simple(x: string, o: Options): Match {
  const latin = x.match(/^[A-Za-z][A-Za-z0-9_]*(?:[.-][A-Za-z]+)*/)
  if (latin) {
    const str = latin[0],
      acronym = /^[A-Z]{2,}$/.test(str)
    return {
      n: str.length,
      say: acronym && o.english !== 'keep' ? spell(str) : str,
      type: 'English',
      review: true,
      alternatives: acronym ? [str] : undefined
    }
  }
  const sign = symbols[x[0]]
  if (sign) return { n: 1, say: sign, type: 'Symbol', review: true }
  const c = String.fromCodePoint(x.codePointAt(0)!)
  return { n: c.length, say: c, type: 'Text' }
}
function align(original: string) {
  const text = original.normalize()
  if (text === original) return { text, pos: (i: number) => i }
  const offsets: number[] = []
  for (const { segment, index } of new Intl.Segmenter('ko').segment(original))
    for (let i = 0; i < segment.normalize().length; i++) offsets.push(index)
  return { text, pos: (i: number) => offsets[i] ?? original.length }
}
const blank = new DictionaryIndex([])
export function analyze(
  original: string,
  opt: Options = options.parse({}),
  dict = blank,
  id = '',
  speaker = '',
  previous?: Reading
): Reading {
  const { text, pos } = align(original)
  const tokens: Token[] = [],
    flags = new Set<string>()
  let spoken = ''
  const prior = new Map(
    (previous?.original === original ? previous.tokens : [])
      .filter((t) => t.locked || t.before || t.after)
      .map((t) => [t.start, t])
  )
  for (let i = 0; i < text.length;) {
    const x = text.slice(i),
      start = pos(i),
      p = prior.get(start),
      user = dict.at(text, i, id, speaker)
    const m: Match =
      p?.locked && p.rule !== 'sentence'
        ? {
            n: p.original.normalize().length,
            say: p.spoken,
            rule: 'manual',
            type: 'Custom',
            locked: true,
            entry: p.entry,
            value: p.value,
            alternatives: p.alternatives
          }
        : (protect(x) ?? user ?? phrase(x) ?? builtin(text, i, opt) ?? numberAt(x, opt) ?? simple(x, opt))
    if (m.n < 1 || m.n > x.length) throw Error('mapping')
    const end = pos(i + m.n)
    const source = original.slice(start, end)
    const from = spoken.length
    spoken += m.say
    const numeric = m.type === 'Custom' ? numberAt(x, opt) : undefined
    if (
      numeric &&
      numeric.n === m.n &&
      numeric.say !== m.say &&
      source !== m.say &&
      !numeric.alternatives?.includes(m.say)
    )
      flags.add('error:value@' + start)
    if (m.type === 'Custom' && /\d/.test(source) && (!numeric || numeric.n !== m.n))
      for (const issue of validateNumbers(source, m.say, opt)) flags.add(issue)
    if (m.review) flags.add('review:' + m.type + '@' + start)
    if (m.type === 'Number' && /\d/.test(m.say)) flags.add('warning:number@' + start)
    const last = tokens.at(-1)
    if (
      m.type === 'Text' &&
      last?.type === 'Text' &&
      !p &&
      !last.after &&
      !last.before &&
      !/[\s,.?!]/.test(source + last.original.at(-1))
    ) {
      last.spoken += m.say
      last.original += source
      last.end = end
      last.to = spoken.length
    } else {
      tokens.push({
        original: source,
        start,
        end,
        from,
        to: spoken.length,
        spoken: m.say,
        rule: m.rule ?? m.type,
        type: m.type,
        value: m.value ?? numeric?.value,
        alternatives: m.alternatives?.length ? m.alternatives : undefined,
        review: m.review || undefined,
        entry: m.entry,
        locked: m.locked || undefined,
        emphasis: p?.emphasis,
        before: p?.before,
        after: p?.after
      })
    }
    i += m.n
  }
  if (!spoken.trim() || spoken.length > 2000 || !checkMapping(original, spoken, tokens))
    flags.add('error:mapping')
  if (spoken.length > 350) flags.add('warning:length')
  if (tokens.some((t) => (t.after ?? 0) + (t.before ?? 0) > 2500)) flags.add('warning:pause')
  if (!flags.size) flags.add('info:listen')
  return {
    schema: 1,
    original,
    spoken,
    display: previous?.original === original ? previous.display : original,
    tokens,
    revision: digest(['ko-1', original, spoken]),
    dictionaryVersion: digest(tokens.filter((t) => t.entry).map((t) => [t.entry, t.spoken])),
    flags: [...flags],
    prosody: classify(original),
    phonetic: opt.g2p ? g2p(spoken) : undefined
  }
}
export function directions(r: Reading, o: Options, breaks: boolean) {
  if (!breaks) return r.spoken
  const pause = (ms?: number) => (ms ? '[[' + ms + 'ms]]' : '')
  return r.tokens
    .map((t) => {
      const smart =
        o.smart && (t.type === 'Currency' || t.type === 'Percentage')
          ? o.amount
          : o.smart && t.original.endsWith('위')
            ? o.rank
            : undefined
      return pause(t.before ?? smart) + t.spoken + pause(t.after)
    })
    .join('')
}
