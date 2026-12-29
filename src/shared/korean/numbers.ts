import { Quantity, Unit } from './bank'
import type { Match, Options } from './model'
const days = '영일이삼사오육칠팔구'
export function digits(x: string, zero = '영') {
  return [...x].map((c) => (c === '0' ? zero : (days[+c] ?? c))).join('')
}
export function sino(raw: string) {
  const x = raw.replaceAll(',', '').replace(/^0+(?=\d)/, '')
  if (x.length > 20) return digits(x)
  const groups: string[] = []
  for (let end = x.length; end > 0; end -= 4) {
    const i = (x.length - end) / 4,
      block = x.slice(Math.max(0, end - 4), end)
    const s = [...block]
      .map((d, j) => {
        const k = block.length - j - 1
        return d === '0' ? '' : (k && d === '1' ? '' : days[+d]) + ['', '십', '백', '천'][k]
      })
      .join('')
    if (s) groups.unshift((s === '일' && i === 1 ? '' : s) + ['', '만', '억', '조', '경'][i])
  }
  return groups.join(' ') || '영'
}
export function native(x: string, modifier = true) {
  const n = Number(x)
  if (!Number.isInteger(n) || n < 1 || n >= 100) return sino(x)
  if (n === 20 && modifier) return '스무'
  return (
    ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'][Math.floor(n / 10)] +
    ((modifier ? ['', '한', '두', '세', '네'] : ['', '하나', '둘', '셋', '넷'])[n % 10] ??
      ['', '', '', '', '', '다섯', '여섯', '일곱', '여덟', '아홉'][n % 10])
  )
}
function decimal(x: string) {
  const [i, f] = x.split('.')
  return sino(i) + (f ? ' 점 ' + digits(f) : '')
}
const units = new Map(Unit.map((x) => x.split('=') as [string, string]))
const sort = (a: string, b: string) => b.length - a.length
const list = [...units.keys()].sort(sort),
  counters = Quantity.slice().sort(sort)
const standard = new Set(
  '개월 년 월 일 분 초 위 층 세 회 차 호 반 학년 학기 학점 과목 강 과 페이지 쪽 절 편 부 막 장면 문항 문제 구역 구간 동 구 길 차선 단계 등 급 조 점 주 주년 배'.split(
    ' '
  )
)
const cash: Record<string, string> = {
  '₩': '원',
  $: '달러',
  '¥': '엔',
  '€': '유로',
  '£': '파운드',
  KRW: '원',
  USD: '달러',
  JPY: '엔',
  EUR: '유로',
  CNY: '위안',
  GBP: '파운드'
}
const unit = (n: string, u: string, neg = false) => {
  if (['°C', '℃', '°F'].includes(u))
    return (neg ? (u === '°F' ? '화씨 영하' : '영하') : units.get(u)) + ' ' + n + ' 도'
  if (u === 'km/h' || u === 'm/s')
    return (neg ? '마이너스 ' : '') + units.get(u) + ' ' + n + (u === 'km/h' ? ' 킬로미터' : ' 미터')
  return (neg ? '마이너스 ' : '') + n + (u ? ' ' + (units.get(u) ?? u) : '')
}
const value = (m: RegExpMatchArray, say: string, type: string, extra: Partial<Match> = {}): Match => ({
  n: m[0].length,
  say,
  type,
  value: m[0],
  ...extra
})
const month = (m: string) => (+m === 6 ? '유월' : +m === 10 ? '시월' : sino(m) + ' 월')
export function numberAt(x: string, o: Options): Match | undefined {
  if (!/^[\d₩$¥€£+−-]|^(?:USD|KRW|JPY|EUR|CNY|GBP)\s*\d/.test(x)) return
  let m = x.match(/^(\d{4})([-.])(\d{1,2})\2(\d{1,2})(?![\d.])/)
  if (m) {
    const date = new Date(Date.UTC(+m[1], +m[3] - 1, +m[4]))
    if (date.getUTCFullYear() !== +m[1] || date.getUTCMonth() + 1 !== +m[3] || date.getUTCDate() !== +m[4])
      return value(m, m[0], 'InvalidDate', { review: true })
    return value(m, sino(m[1]) + ' 년 ' + month(m[3]) + ' ' + sino(m[4]) + ' 일', 'Date')
  }
  m = x.match(/^\d+(?:\.\d+){2,}/)
  if (m)
    return value(m, m[0].split('.').map(sino).join(' 점 '), m[0].split('.').length === 4 ? 'IP' : 'Version', {
      review: true
    })
  m = x.match(/^(\d+):(\d\d)(?::(\d\d))?(?::(\d\d))?/)
  if (m) {
    if (+m[2] > 59 || +m[3] > 59 || +m[1] > 23 || m[4]) return value(m, m[0], 'Timecode', { review: true })
    return value(
      m,
      (+m[1] > 12 ? sino(m[1]) : native(m[1])) +
        ' 시 ' +
        sino(m[2]) +
        ' 분' +
        (m[3] ? ' ' + sino(m[3]) + ' 초' : ''),
      'Time'
    )
  }
  m = x.match(/^(\d+)\s*([/:x×~])\s*(\d+)(명|개|시간)?/)
  if (m) {
    const [, a, k, b, u] = m
    const say =
      k === '/'
        ? sino(b) + '분의 ' + sino(a)
        : k === ':'
          ? sino(a) + ' 대 ' + sino(b)
          : k === '~'
            ? u
              ? native(a) + ' ' + u + '에서 ' + native(b) + ' ' + u
              : sino(a) + '에서 ' + sino(b)
            : sino(a) + ' 곱하기 ' + sino(b)
    return value(m, say, k === '~' ? 'Range' : 'Formula', { review: k === '/' && +b === 0 })
  }
  m = x.match(/^(\d+)\s*([+÷×-])\s*(\d+)\s*=\s*(\d+)/)
  if (m) {
    const b = sino(m[3]),
      c = sino(m[4]),
      final = (v: string) => (v.charCodeAt(v.length - 1) - 44032) % 28 !== 0
    return value(
      m,
      sino(m[1]) +
        ' ' +
        { '+': '더하기', '-': '빼기', '×': '곱하기', '÷': '나누기' }[m[2]] +
        ' ' +
        b +
        (final(b) ? '은 ' : '는 ') +
        c +
        (final(c) ? '과' : '와') +
        ' 같다',
      'Formula'
    )
  }
  m = x.match(/^([+−-]?)(?:(₩|\$|¥|€|£|KRW|USD|JPY|EUR|CNY|GBP)\s*)?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)/)
  if (!m) return
  const [, sign, prefix, raw] = m,
    num = raw.replaceAll(',', ''),
    rest = x.slice(m[0].length),
    neg = sign === '-' || sign === '−',
    pre = neg ? '마이너스 ' : sign ? '플러스 ' : ''
  if (raw.length > 80 || /^,\d/.test(rest)) return value(m, m[0], 'Number', { review: true })
  const offset = rest.match(/^\s*/)?.[0].length ?? 0,
    tail = rest.slice(offset)
  const postfix = tail.match(/^(원|달러|엔(?!진)|유로|위안|파운드|KRW|USD|JPY|EUR|CNY|GBP)/)?.[0]
  const money = cash[prefix] ?? (postfix && (cash[postfix] ?? postfix))
  if (money) {
    let end = m[0].length + (prefix ? 0 : offset + postfix!.length)
    let total = num,
      say = decimal(num) + ' ' + money
    const [int, frac = ''] = num.split('.')
    if (money === '달러' && prefix && /^million\b/i.test(tail) && frac.length <= 6) {
      total = (int + frac.padEnd(6, '0')).replace(/^0+(?=\d)/, '')
      say = sino(total) + ' 달러'
      end += offset + 7
    } else if (money === '달러' && frac.length === 2) say = sino(int) + ' 달러 ' + sino(frac) + ' 센트'
    return {
      n: end,
      say: pre + say,
      type: 'Currency',
      value: sign + total + ' ' + money,
      review: prefix === '¥',
      alternatives: prefix === '¥' ? [pre + decimal(num) + ' 위안'] : undefined
    }
  }
  const large = x.match(/^([+−-]?)((?:\d+(?:,\d{3})*[경조억만]\s*)+)(원|달러|엔|유로|위안|파운드)?/)
  if (large && !num.includes('.')) {
    let total = 0n,
      last = 21,
      invalid = false
    for (const match of large[2].matchAll(/([\d,]+)([경조억만])/g)) {
      const k = '만억조경'.indexOf(match[2]) * 4 + 4
      if (k >= last) invalid = true
      last = k
      total += BigInt(match[1].replaceAll(',', '')) * 10n ** BigInt(k)
    }
    const label = large[3] ?? ''
    return {
      n: large[0].trimEnd().length,
      say: invalid ? large[0].trimEnd() : pre + sino(String(total)) + (label ? ' ' + label : ''),
      type: label ? 'Currency' : 'Number',
      value: sign + total.toString() + (label ? ' ' + label : ''),
      review: invalid
    }
  }
  const u = list.find((a) => tail.startsWith(a) && !/[A-Za-z]/.test(tail[a.length] ?? ''))
  if (u) {
    const type = u.startsWith('%') ? 'Percentage' : 'Unit'
    return {
      n: m[0].length + offset + u.length,
      type,
      say: o.units
        ? (sign === '+' ? '플러스 ' : '') + unit(decimal(num), u, neg)
        : x.slice(0, m[0].length + offset + u.length),
      value: sign + num + ' ' + u
    }
  }
  const suffix = counters.find((c) => tail.startsWith(c)) ?? ''
  const n = m[0].length + (suffix ? offset + suffix.length : 0)
  const number = /^(버스|장비|문제|출구|노선|국도|좌석|후보|열차|트랙|항목)/.test(tail.slice(1).trimStart())
  const ambiguous = suffix === '번' && !number && !/반복|씩|더/.test(tail)
  const count =
    !!suffix &&
    !standard.has(suffix) &&
    !(suffix === '시간' && +num >= 24) &&
    !(suffix === '시' && +num > 12) &&
    !(suffix === '대' && +num >= 10 && +num % 10 === 0) &&
    !(suffix === '번' && number)
  let read = decimal(num)
  if (!num.includes('.')) {
    if (o.numbers === 'native' || (o.numbers === 'auto' && count)) read = native(num, !!suffix)
    else if (o.numbers === 'digits' || (o.numbers === 'auto' && !suffix && /^0\d/.test(num)))
      read = digits(num)
  }
  const label = suffix ? ' ' + suffix : ''
  const say =
    o.numbers === 'keep'
      ? x.slice(0, n)
      : pre + (suffix === '월' ? month(num) : suffix === '번째' && num === '1' ? '첫 번째' : read + label)
  const alternatives = !num.includes('.')
    ? [
        ...new Set(
          [sino(num), native(num, !!suffix), digits(num, '공'), digits(num)].map((a) => pre + a + label)
        )
      ].filter((a) => a !== say)
    : []
  return {
    n,
    say,
    type: suffix ? 'Counter' : 'Number',
    rule: suffix || o.numbers,
    value: sign + num + label,
    review: ambiguous || num.length > 20 || (/^[a-zA-Z]/.test(tail) && !suffix),
    alternatives
  }
}
