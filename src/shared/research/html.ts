import { parse, type DefaultTreeAdapterMap as Tree } from 'parse5'
import { type Parsed, dataMeta } from './model'
type Node = Tree['node']
const attr = (n: Node, k: string) => ('attrs' in n ? (n.attrs.find((a) => a.name === k)?.value ?? '') : '')
const skip =
  /^(script|style|nav|header|footer|aside|input|textarea|select|button|iframe|noscript|object|svg|canvas|template)$/i
function text(n: Node): string {
  if ('value' in n) return n.value
  if (!('childNodes' in n) || skip.test(n.nodeName)) return ''
  return n.childNodes.map(text).join(' ').replace(/\s+/g, ' ').trim()
}
function children(n: Node, pattern: RegExp): Node[] {
  const out: Node[] = [],
    pending = [n]
  while (pending.length) {
    const v = pending.pop()!
    if (pattern.test(v.nodeName)) out.push(v)
    else if ('childNodes' in v)
      for (let i = v.childNodes.length - 1; i >= 0; i--) pending.push(v.childNodes[i])
  }
  return out
}
export function html(raw: string, url = ''): Parsed {
  if (!/<(?:!doctype|html|head|body|p|div|h[1-6]|article|table)\b/i.test(raw)) throw Error('invalid')
  const doc = parse(raw),
    main = children(doc, /^(main|article)$/)[0] ?? children(doc, /^body$/)[0]
  const meta = new Map(
    children(doc, /^meta$/).map((m) => [
      attr(m, 'property') || attr(m, 'name'),
      attr(m, 'content').slice(0, 500)
    ])
  )
  const title = (
    text(children(doc, /^title$/)[0] ?? { nodeName: '#text', value: '', parentNode: null }) ||
    meta.get('og:title') ||
    ''
  ).slice(0, 500)
  function link(href: string) {
    try {
      if (!href) return ''
      const u = new URL(href, url || undefined)
      return u.protocol === 'https:' && !u.username && !u.password && u.href.length <= 2048 ? u.href : ''
    } catch {
      return ''
    }
  }
  const canonical = children(doc, /^link$/).find((n) => attr(n, 'rel') === 'canonical')
  const links = new Set<string>(),
    lines: string[] = [],
    tables: Parsed['tables'] = [],
    toc: Parsed['toc'] = []
  function walk(n: Node, depth = 0) {
    if (depth > 140) throw Error('size')
    const tag = n.nodeName
    if (
      skip.test(tag) ||
      /(^|[-_ ])(ad|comments?|advert|sidebar|related|banner|menu)([-_ ]|$)/i.test(attr(n, 'class')) ||
      attr(n, 'aria-hidden') === 'true'
    )
      return
    if (tag === 'table') {
      const rows = children(n, /^tr$/)
        .map((r) => children(r, /^(td|th)$/).map(text))
        .filter((r) => r.length)
      const caption = children(n, /^caption$/)[0]
      if (rows.length) {
        tables.push({
          page: 0,
          rows,
          meta: dataMeta.parse({ title: caption ? text(caption).slice(0, 500) : title })
        })
        lines.push('\n' + rows.map((r) => r.join('\t')).join('\n') + '\n')
      }
      return
    }
    if (tag === 'a' && links.size < 500) {
      const h = link(attr(n, 'href'))
      if (h) links.add(h)
    }
    if (/^h[1-6]$/.test(tag) && toc.length < 1000) toc.push({ page: 0, title: text(n).slice(0, 500) })
    const block = /^(div|p|li|section|tr|br|h[1-6]|figcaption|article|dt|dd)$/.test(tag)
    if (block) lines.push('\n')
    if ('value' in n) lines.push(n.value.replace(/\s+/g, ' '))
    if ('childNodes' in n) for (const v of n.childNodes) walk(v, depth + 1)
    if (block) lines.push('\n')
  }
  if (!main) throw Error('invalid')
  walk(main)
  const body = lines
    .join('')
    .split(/\n/)
    .map((x) => x.trim())
    .filter(Boolean)
    .join('\n')
  if (body.includes('\uFFFD')) throw Error('invalid')
  if (!body) throw Error('missing')
  return {
    pages: [{ label: '', title, text: body, scan: false, columns: false }],
    tables,
    toc,
    links: [...links],
    meta: {
      title,
      language: attr(children(doc, /^html$/)[0], 'lang'),
      author: meta.get('author'),
      published: meta.get('article:published_time') || meta.get('date'),
      publisher: meta.get('og:site_name'),
      modified: meta.get('article:modified_time'),
      canonical: canonical ? link(attr(canonical, 'href')) : '',
      description: meta.get('description'),
      extraction: 'partial'
    }
  }
}
