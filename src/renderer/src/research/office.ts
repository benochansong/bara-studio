import { unzipSync, strFromU8 } from 'fflate'
import { type Parsed, parsed, type Asset } from '../../../shared/research/model'
import { sheet } from '../../../shared/research/documents'
export function office(a: Asset, data: Uint8Array) {
  let size = 0
  const matches =
    a.format === 'docx'
      ? /^word\/document.xml$/
      : a.format === 'hwpx'
        ? /^Contents\/section\d+\.xml$/
        : /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/
  const files = unzipSync(data, {
    filter: (z) => {
      if (/vbaProject|macros/i.test(z.name)) throw Error('unsupported')
      if (!matches.test(z.name)) return false
      size += z.originalSize
      if (size > 9000000 || z.originalSize > 500 * z.size) throw Error('size')
      return true
    }
  })
  const xml = (k: string) => {
    const text = strFromU8(files[k])
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw Error('invalid')
    const doc = new DOMParser().parseFromString(text, 'application/xml')
    if (doc.querySelector('parsererror')) throw Error('invalid')
    return doc
  }
  const nodes = (d: Document | Element, k: string) => Array.from(d.getElementsByTagNameNS('*', k))
  const texts = (d: Document | Element) =>
    nodes(d, 't')
      .map((x) => x.textContent)
      .join('')
  const strings = files['xl/sharedStrings.xml'] ? nodes(xml('xl/sharedStrings.xml'), 'si').map(texts) : []
  const tables: Parsed['tables'] = []
  const pages = Object.keys(files)
    .filter((k) => !k.includes('sharedStrings'))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    .map((k, i) => {
      const d = xml(k)
      let text = ''
      if (a.format === 'xlsx') {
        let width = 0,
          total = 0
        const rows = nodes(d, 'row').map((r) => {
          const row: string[] = []
          for (const c of nodes(r, 'c')) {
            const col = (c.getAttribute('r') || '').match(/^[A-Z]+/)?.[0]
            if (!col) throw Error('invalid')
            const j = [...col].reduce((a, c) => 26 * a + c.charCodeAt(0) - 64, 0) - 1
            if (j >= 512 || ++total > 300000) throw Error('size')
            const v = nodes(c, 'v')[0]?.textContent ?? '',
              t = c.getAttribute('t')
            row[j] = t === 's' ? (strings[+v] ?? '') : t === 'inlineStr' ? texts(c) : v
            width = Math.max(width, j + 1)
          }
          return row
        })
        if (rows.length * width > 600000) throw Error('size')
        const full = rows.map((r) => Array.from({ length: width }, (_, x) => r[x] ?? ''))
        if (rows.length) tables.push(sheet(k, full, i))
        text = full.map((r) => r.join('\t')).join('\n')
      } else {
        text = nodes(d, 'p').map(texts).join('\n')
        for (const table of nodes(d, 'tbl'))
          tables.push(
            sheet(
              a.name,
              nodes(table, 'tr').map((r) => nodes(r, 'tc').map(texts)),
              i
            )
          )
      }
      return { title: k, text }
    })
  if (!pages.some((x) => x.text.trim())) throw Error('invalid')
  return parsed.parse({ pages, meta: { title: a.name, extraction: 'partial' }, tables, links: [], toc: [] })
}
