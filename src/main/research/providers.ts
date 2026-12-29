import { z } from 'zod'
import { providers, type Search } from '../../shared/research/ipc'
import { result, type Result } from '../../shared/research/model'
import { domain, listed, urlKey } from '../../shared/research/directory'
import { type Get, collect, webUrl } from './network'
import { hasSecret } from '../ai/security'
const plain = (s: string) =>
  s
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
const str = z
  .string()
  .nullish()
  .transform((s) => s ?? '')
const simple = z.object({
  title: str,
  url: str,
  description: str,
  snippet: str,
  publisher: str,
  published: str
})
type Item = { title: string; url: string; snippet?: string; publisher?: string; published?: string }
type Provider = { address: (q: Search) => string; parse: (raw: string, q: Search) => Item[] }
const api = (base: string, params: Record<string, string>) => base + '?' + new URLSearchParams(params)
const wiki = (q: Search) => 'https://' + q.language + '.wikipedia.org'
const tag = (s: string, key: string) =>
  plain(
    (s.match(new RegExp('<' + key + '(?: [^>]+)?>([\\s\\S]*?)</' + key + '>', 'i'))?.[1] ?? '').replace(
      /<!\[CDATA\[|\]\]>/g,
      ''
    )
  )
export const registry: Record<(typeof providers)[number], Provider> = {
  Wikipedia: {
    address: (q) =>
      api(wiki(q) + '/w/api.php', {
        action: 'query',
        list: 'search',
        srsearch: q.term,
        srlimit: String(q.limit),
        format: 'json'
      }),
    parse: (s, q) =>
      z
        .object({
          query: z.object({ search: z.array(z.object({ title: str, pageid: z.int(), snippet: str })) })
        })
        .parse(JSON.parse(s))
        .query.search.map((v) => ({ ...v, url: wiki(q) + '/?curid=' + v.pageid, publisher: 'Wikipedia' }))
  },
  Crossref: {
    address: (q) =>
      api('https://api.crossref.org/works', { 'query.bibliographic': q.term, rows: String(q.limit) }),
    parse: (s) =>
      z
        .object({
          message: z.object({
            items: z.array(
              z.object({
                URL: str,
                title: z.array(str).optional(),
                publisher: str,
                published: z.object({ 'date-parts': z.array(z.array(z.number())) }).optional()
              })
            )
          })
        })
        .parse(JSON.parse(s))
        .message.items.map((v) => ({
          title: v.title?.[0] ?? '',
          publisher: v.publisher,
          url: v.URL,
          published: v.published?.['date-parts'][0]?.map((x) => String(x).padStart(2, '0')).join('-')
        }))
  },
  Brave: {
    address: (q) =>
      api('https://api.search.brave.com/res/v1/web/search', {
        q: q.term,
        count: String(q.limit),
        safesearch: 'strict',
        search_lang: q.language,
        ...(/^[A-Za-z]{2}$/.test(q.country) ? { country: q.country.toUpperCase() } : {})
      }),
    parse: (s) =>
      z
        .object({ web: z.object({ results: z.array(simple) }) })
        .parse(JSON.parse(s))
        .web.results.map((x) => ({ ...x, snippet: x.description }))
  },
  Custom: {
    address: (q) => {
      const u = webUrl(q.endpoint)
      u.searchParams.set('q', q.term)
      return u.href
    },
    parse: (s) => z.object({ results: z.array(simple) }).parse(JSON.parse(s)).results
  },
  RSS: {
    address: (q) => q.endpoint,
    parse: (s, q) => {
      if (!/<rss[\s>]/i.test(s)) throw Error('invalid')
      return s
        .split(/<item[\s>]/i)
        .slice(1, 501)
        .map((m) => ({
          title: tag(m, 'title'),
          url: tag(m, 'link'),
          snippet: tag(m, 'description'),
          published: tag(m, 'pubDate')
        }))
        .filter((x) => (x.title + x.snippet).toLowerCase().includes(q.term.toLowerCase()))
    }
  },
  'World Bank': {
    address: (q) => {
      if (!/^[a-zA-Z0-9._-]+$/.test(q.term)) throw Error('invalid')
      return 'https://api.worldbank.org/v2/indicator/' + q.term + '?format=json'
    },
    parse: (s) =>
      z
        .tuple([z.unknown(), z.array(z.object({ name: str, id: str, sourceNote: str }))])
        .parse(JSON.parse(s))[1]
        .map((x) => ({
          title: x.name,
          snippet: x.sourceNote,
          url: 'https://data.worldbank.org/indicator/' + x.id,
          publisher: 'World Bank'
        }))
  }
}
function terms(s: string) {
  return s
    .toLowerCase()
    .split(/[,\s]+/)
    .filter(Boolean)
}
export function address(q: Search) {
  if (q.depth === 'Local' || hasSecret(q.term)) throw Error('privacy')
  if (q.provider === 'Brave' && !q.token) throw Error('auth')
  return webUrl(registry[q.provider].address(q)).href
}
export async function searchWeb(q: Search, signal: AbortSignal, get: Get = collect) {
  const payload = await get(address(q), signal, q.provider === 'Brave' ? q.token : undefined)
  if (payload.data.length > 6000000) throw Error('size')
  const raw = registry[q.provider].parse(payload.data.toString('utf8'), q)
  const out: Result[] = [],
    seen = new Set<string>()
  for (const x of raw) {
    try {
      const url = webUrl(x.url).href,
        k = urlKey(url),
        h = domain(url)
      const matches = (host: string) => h === host || h.endsWith('.' + host)
      if (
        !x.title ||
        seen.has(k) ||
        (q.depth === 'Official' && !listed(url)) ||
        terms(q.omit).some(matches) ||
        (terms(q.domains).length && !terms(q.domains).some(matches))
      )
        continue
      const date = x.published && Date.parse(x.published)
      if ((q.from || q.to) && (!date || date < Date.parse(q.from) || date > Date.parse(q.to) + 86399999))
        continue
      if (terms(q.exclude).some((w) => (x.title + ' ' + x.snippet).toLowerCase().includes(w))) continue
      out.push(
        result.parse({
          publisher: x.publisher,
          published: x.published,
          url,
          title: plain(x.title).slice(0, 500),
          snippet: plain(x.snippet ?? '').slice(0, 2000),
          time: Date.now(),
          provider: q.provider
        })
      )
      seen.add(k)
      if (out.length === q.limit) break
    } catch {
      continue
    }
  }
  return out
}
