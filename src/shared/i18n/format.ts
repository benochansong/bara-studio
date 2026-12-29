import type { Region } from './model'
const cache = new Map<string, ReturnType<typeof build>>()
function build(region: Region) {
  const { date, time, regionalFormat: tag, number } = region
  const d = new Intl.DateTimeFormat(tag, {
    dateStyle: date === 'long' ? 'long' : 'short',
    ...(date === 'short' ? { dateStyle: undefined, year: 'numeric', month: 'numeric', day: 'numeric' } : {})
  })
  const t = new Intl.DateTimeFormat(tag, {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: time === 'auto' ? undefined : time === '12'
  })
  const numeric = new Map<string, Intl.NumberFormat>()
  const format = (value: number, opts: Intl.NumberFormatOptions = {}) => {
    if (!Number.isFinite(value)) return '—'
    const key = JSON.stringify(opts)
    let n = numeric.get(key)
    if (!n) {
      n = new Intl.NumberFormat(tag, { useGrouping: number === 'group', maximumFractionDigits: 10, ...opts })
      numeric.set(key, n)
    }
    return n.format(value)
  }
  const dateTime = (input: number | string | Date, mode: 'date' | 'time' | 'both' = 'both') => {
    const v = new Date(input)
    if (!Number.isFinite(v.getTime())) return '—'
    const day =
      date === 'iso'
        ? [
            v.getFullYear(),
            String(v.getMonth() + 1).padStart(2, '0'),
            String(v.getDate()).padStart(2, '0')
          ].join('-')
        : d.format(v)
    return mode === 'date' ? day : mode === 'time' ? t.format(v) : day + ' ' + t.format(v)
  }
  return {
    dateTime,
    number: format,
    currency: (n: number, currency: 'USD' | 'KRW', precision = currency === 'USD' ? 2 : 0) =>
      format(n, {
        style: 'currency',
        currency,
        minimumFractionDigits: precision,
        maximumFractionDigits: precision
      }),
    percent: (ratio: number) => format(ratio, { style: 'percent', maximumFractionDigits: 1 }),
    bytes: (n: number) => {
      const i = n < 1024 ? 0 : Math.min(4, Math.floor(Math.log(n) / Math.log(1024)))
      return format(n / 1024 ** i, { maximumFractionDigits: 2 }) + ' ' + ['B', 'KiB', 'MiB', 'GiB', 'TiB'][i]
    }
  }
}
export function formatter(region: Region) {
  const key = [region.regionalFormat, region.date, region.time, region.number].join('/')
  if (!cache.has(key)) cache.set(key, build(region))
  return cache.get(key)!
}
