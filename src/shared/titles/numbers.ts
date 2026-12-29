import { solve, timings } from '../animation/curves'
import { clamp } from '../transitions/range'
import type { Counter } from './model'
export const ease = (e: Counter['easing'], v: number) =>
  e === 'linear' ? v : e === 'smooth' ? v * v * (3 - 2 * v) : solve(v, timings[e])
const mul = 10n ** 12n
function exact(v: string) {
  const [whole, frac = ''] = v.replace(/^[-+]/, '').split('.')
  return (v[0] === '-' ? -1n : 1n) * (BigInt(whole) * mul + BigInt(frac.padEnd(12, '0')))
}
function round(value: bigint, by: bigint, rule: Counter['rounding']) {
  const q = value / by,
    r = value % by
  if (!r || rule === 'truncate') return q
  if (rule === 'round') return q + ((r < 0n ? -r : r) * 2n >= by ? (value < 0n ? -1n : 1n) : 0n)
  return q + (rule === 'floor' && r < 0n ? -1n : rule === 'ceil' && r > 0n ? 1n : 0n)
}
const grouped = (v: string) => v.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
function korean(v: bigint) {
  const list: string[] = []
  for (const [amt, unit] of [
    [1000000000000n, '조'],
    [100000000n, '억'],
    [10000n, '만'],
    [1n, '']
  ] as const) {
    const chunk = v / amt
    if (chunk) list.push(grouped(String(chunk)) + unit)
    v %= amt
  }
  return list.length ? list.join(' ') + ' 원' : '0원'
}
function dateDay(value: string) {
  if (!/^\d{8}$/.test(value)) return
  const iso = value.slice(0, 4) + '-' + value.slice(4, 6) + '-' + value.slice(-2)
  const ms = Date.parse(iso + 'T00:00:00Z')
  if (Number.isFinite(ms) && new Date(ms).toISOString().startsWith(iso)) return ms / 86400000
}
export function count(c: Counter, n: number, override?: number) {
  const t = ease(c.easing, clamp(c.duration < 2 ? 1 : n / (c.duration - 1)))
  const start = exact(c.from),
    end = exact(c.to)
  const at =
    override !== undefined
      ? exact(override.toFixed(12))
      : t === 1
        ? end
        : start + ((end - start) * BigInt(Math.round(t * 1e9))) / 1000000000n
  const [div, tag] = (
    {
      won: [1n, '원'],
      thousand: [1000n, '천 원'],
      man: [10000n, '만 원'],
      eok: [100000000n, '억 원'],
      jo: [1000000000000n, '조 원'],
      year: [1n, '년'],
      plain: [1n, ''],
      korean: [1n, '']
    } as const
  )[c.format]
  const places = c.format === 'korean' ? 0 : c.places
  const v = round(at, div * 10n ** BigInt(12 - places), c.rounding)
  const abs = v < 0n ? -v : v
  const raw = String(abs).padStart(places + 1, '0')
  const head = raw.slice(0, raw.length - places)
  let number =
    (c.group && c.format !== 'year' ? grouped(head) : head) + (places ? '.' + raw.slice(-places) : '') + tag
  if (c.format === 'korean') number = korean(abs)
  if (c.mode === 'date') {
    const a = dateDay(c.from),
      b = dateDay(c.to)
    if (override === undefined && a !== undefined && b !== undefined)
      number = new Date(Math.round(a + (b - a) * t) * 86400000).toISOString().slice(0, 10)
    else if (dateDay(raw) !== undefined)
      number = raw.slice(0, 4) + '-' + raw.slice(4, 6) + '-' + raw.slice(-2)
  }
  const sign = v < 0n ? '-' : v > 0n && c.plus ? '+' : ''
  const symbol = c.symbol || (c.mode === 'currency' && c.format === 'plain' ? '₩' : '')
  const suffix = c.suffix || (['percent', 'progress'].includes(c.mode) ? '%' : '')
  return {
    value: c.prefix + sign + symbol + number + suffix,
    t,
    ratio: clamp(Number(at) / Number(mul) / 100)
  }
}
