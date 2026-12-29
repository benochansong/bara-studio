import { type Board, distinct } from '../storyboard/model'
import { stable } from '../sync/model'
import { type Book, type Doc, type Scope, type Variation, current, draft, document } from './model'
import { type Source, sourceKey } from './direction'
import { type Artwork, brief, artwork, generate } from './compiler'
import { impact } from './profiles'
import { type Issue } from './validate'
import { estimateCost } from '../ai/cloud'
import { bytes } from '../ai/context'
import type { Settings } from '../ai/config'
import type { Model } from '../ai/models'
export type Selection = {
  scope: Scope
  shot: string
  ids: string[]
  profile?: string
  alternative?: boolean
  limit?: number
}
export function choose(book: Book, rows: Source[], issues: Issue[], s: Selection) {
  const docs = new Map(book.docs.map((d) => [d.shot, d])),
    focus = rows.find((v) => v.h.id === s.shot),
    which = new Set(s.ids),
    warnings = new Set(issues.map((v) => v.shot)),
    linked = s.profile ? impact(book).get(s.profile) : undefined
  return rows
    .filter((v) => {
      const key = v.h.id,
        d = docs.get(key)
      if (v.s.footage === 'Required' || (!v.eligible && !s.alternative && !d?.alternative)) return false
      switch (s.scope) {
        case 'Shot':
          return s.shot === key
        case 'Chapter':
          return v.s.chapter === focus?.s.chapter
        case 'Scene':
          return v.s.id === focus?.s.id
        case 'Selection':
          return which.size ? which.has(key) : key === s.shot
        case 'Missing':
          return !current(d)
        case 'Images':
          return v.eligible
        case 'Failed':
          return book.failed.includes(key)
        case 'Changed':
          return !!d && current(d)?.source !== sourceKey(book, d, v)
        case 'Review':
          return warnings.has(key)
        case 'Character':
        case 'Location':
          return !!linked?.has(key)
        case 'Favorites':
          return !!d?.star
        default:
          return true
      }
    })
    .slice(0, s.limit || rows.length)
}
export function budget(b: Board, book: Book, list: Source[], config: Settings, model?: Model) {
  const local = config.mode === 'localOnly' || config.privacy === 'localOnly'
  if (local && model && !model.local) throw Error('privacy')
  const price = config.cloud
    .find((c) => c.id === model?.provider)
    ?.profiles.find((v) => v.model === model?.model)?.pricing
  const docs = new Map(book.docs.map((d) => [d.shot, d]))
  const cost =
    !model || model.local
      ? 0
      : !price
        ? null
        : list.reduce((n, v) => {
            const q = brief(v, docs.get(v.h.id) ?? draft(b, v.s.id, v.h.id), book)
            return n + estimateCost(price, bytes(q.prompt + q.system) + 128, config.options.maxOutputTokens)
          }, 0)
  return {
    requests: model ? list.length : 0,
    cost,
    images: list.length * book.config.params.count,
    referenceAnalysis: 0,
    imageCost: null
  }
}
export function upsert(book: Book, d: Doc) {
  return {
    ...book,
    docs: book.docs.some((v) => v.shot === d.shot)
      ? book.docs.map((x) => (x.shot === d.shot ? d : x))
      : [...book.docs, d]
  }
}
type Batch = {
  variation?: Variation
  count?: number
  model?: string
  infer?: (q: ReturnType<typeof brief>) => Promise<string>
  stop?: () => boolean
  step?: (n: number, total: number, failed: number, shot: string) => void
  cache?: Map<string, Artwork>
  yield?: () => Promise<void>
  force?: boolean
}
export async function batch(b: Board, book: Book, list: Source[], opt: Batch = {}) {
  if ((opt.model && !opt.infer) || (opt.infer && !opt.model) || !list.length) throw Error('empty')
  const map = new Map(book.docs.map((v) => [v.shot, v])),
    failures = new Set(book.failed),
    pending = new Set([...book.pending, ...list.map((v) => v.h.id)])
  let count = 0,
    requests = 0,
    failed = 0,
    reason = ''
  for (const v of list) {
    if (opt.stop?.()) break
    const key = v.h.id
    let d = map.get(key) ?? draft(b, v.s.id, key)
    try {
      if (v.s.footage === 'Required') throw Error('original')
      let data: Artwork | undefined,
        cacheKey = ''
      if (opt.model && opt.infer) {
        const q = brief(v, d, book)
        cacheKey = stable(opt.model, q, sourceKey(book, d, v))
        data = opt.cache?.get(cacheKey)
        if (!data || opt.force) {
          requests++
          data = artwork.parse(JSON.parse(await opt.infer(opt.force ? { ...q, policy: 'refresh' } : q)))
          if (opt.stop?.()) break
        }
      }
      const first = d.versions.length
      for (let n = 0; n < Math.min(12, Math.max(1, opt.count ?? 1)); n++) {
        d = generate(
          b,
          book,
          d,
          v,
          opt.variation,
          n,
          opt.model && data ? { model: opt.model, data } : undefined
        )
      }
      d = { ...d, selected: d.versions[first].id }
      document.parse(d)
      map.set(key, d)
      if (opt.cache && data) {
        if (opt.cache.size >= 256) opt.cache.delete(opt.cache.keys().next().value!)
        opt.cache.set(cacheKey, data)
      }
      failures.delete(key)
      count++
    } catch (e) {
      if (opt.stop?.()) break
      failed++
      failures.add(key)
      reason = e instanceof Error ? e.message : 'invalid'
      if (['privacy', 'paid', 'budget', 'offline', 'blocked', 'cancelled', 'model'].includes(reason)) break
    }
    pending.delete(key)
    opt.step?.(count, list.length, failed, key)
    if (opt.yield && (count + failed) % 8 === 0) await opt.yield()
  }
  return {
    book: { ...book, docs: [...map.values()], pending: distinct([...pending]), failed: [...failures] },
    count,
    requests,
    failed,
    reason
  }
}
