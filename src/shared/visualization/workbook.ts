import { unzipSync, strFromU8 } from 'fflate'
const attr = (s: string, key: string) => s.match(new RegExp('(?:^|\\s)' + key + '="([^"]*)"'))?.[1] ?? ''
const decode = (s: string) =>
  s.replace(/&(#\d+|#x[\da-f]+|lt|gt|quot|apos|amp);/gi, (_, a: string) =>
    a.startsWith('#')
      ? String.fromCodePoint(a[1] === 'x' ? parseInt(a.slice(2), 16) : +a.slice(1))
      : ({ lt: '<', gt: '>', apos: "'", quot: '"', amp: '&' } as Record<string, string>)[a]
  )
export const colNum = (s: string) => [...s].reduce((a, c) => 26 * a + c.charCodeAt(0) - 64, 0) - 1
const content = (s: string) =>
  [...s.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((m) => decode(m[1])).join('')
export function workbook(bytes: Uint8Array) {
  let size = 0,
    count = 0
  const files = unzipSync(bytes, {
    filter: (f) => {
      if (++count > 3000 || /vbaProject|macros/i.test(f.name)) throw Error('invalid')
      if (
        !/^xl\/(?:_rels\/workbook\.xml\.rels|styles\.xml|workbook\.xml|sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(
          f.name
        )
      )
        return false
      size += f.originalSize
      if (size > 20000000 || f.originalSize > 350 * f.size) throw Error('limit')
      return true
    }
  })
  const xml = (name: string) => {
    const file = files['xl/' + name]
    if (!file) return ''
    const s = strFromU8(file)
    if (/<!DOCTYPE|<!ENTITY/i.test(s)) throw Error('invalid')
    return s
  }
  const book = xml('workbook.xml'),
    rels = xml('_rels/workbook.xml.rels')
  const targets = new Map(
    [...rels.matchAll(/<Relationship\b[^>]+>/g)].map(([s]) => [
      attr(s, 'Id'),
      attr(s, 'Target').replace(/^\/?xl\//, '')
    ])
  )
  const strings = [...xml('sharedStrings.xml').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) =>
    content(m[1])
  )
  const styles = xml('styles.xml'),
    codes = new Map(
      [...styles.matchAll(/<numFmt\b[^>]+>/g)].map(([s]) => [+attr(s, 'numFmtId'), attr(s, 'formatCode')])
    )
  const formats = [
    ...(styles.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/)?.[1] ?? '').matchAll(/<xf\b[^>]+>/g)
  ].map(([s]) => +attr(s, 'numFmtId'))
  let cells = 0
  const sheets = [...book.matchAll(/<sheet\b[^>]+>/g)].map(([tag]) => {
    const name = decode(attr(tag, 'name')),
      file = targets.get(attr(tag, 'r:id')) ?? ''
    if (!/^worksheets\/sheet\d+\.xml$/.test(file)) throw Error('invalid')
    const source = xml(file)
    if (!source.includes('</worksheet>')) throw Error('invalid')
    const rows: string[][] = []
    let width = 0,
      uncached = 0
    for (const m of source.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attr(m[1], 'r').match(/^([A-Z]+)(\d+)$/)
      if (!ref) throw Error('invalid')
      const j = colNum(ref[1]),
        i = +ref[2] - 1
      width = Math.max(j + 1, width)
      if (
        i < 0 ||
        j >= 128 ||
        i > 100000 ||
        width * Math.max(rows.length, i + 1) > 510000 ||
        ++cells > 510000
      )
        throw Error('limit')
      const body = m[2] ?? '',
        v = decode(body.match(/<v\b[^>]*>([^<]*)<\/v>/)?.[1] ?? ''),
        type = attr(m[1], 't')
      const fmt = formats[+attr(m[1], 's')] ?? 0,
        code = codes.get(fmt) ?? ''
      let value = v
      if (!v && /<f\b/.test(body)) {
        value = '#NO_CACHE'
        uncached++
      } else if (type === 's') value = strings[+v] ?? ''
      else if (type === 'inlineStr') value = content(body)
      else if (type === 'b') value = v === '1' ? 'true' : 'false'
      else if ((!type || type === 'n') && v && Number.isFinite(+v)) {
        if (fmt === 9 || fmt === 10 || code.includes('%')) value = String(Number(v + 'e2') || +v * 100) + '%'
        else if ((fmt >= 14 && fmt <= 22) || /yy|dd/i.test(code)) {
          const ms = (+v - (/date1904="(?:1|true)"/.test(book) ? 24107 : 25569)) * 86400000
          value = new Date(Math.round(ms)).toISOString().slice(0, +v % 1 ? 19 : 10)
        } else if ((fmt >= 5 && fmt <= 8) || /[$₩€]/.test(code)) value = (code.match(/[₩€]/)?.[0] ?? '$') + v
      }
      ;(rows[i] ??= [])[j] = value
    }
    return {
      name,
      uncached,
      rows: Array.from({ length: rows.length }, (_, i) =>
        Array.from({ length: width }, (_, j) => rows[i]?.[j] ?? '')
      )
    }
  })
  if (!sheets.length) throw Error('invalid')
  return sheets
}
