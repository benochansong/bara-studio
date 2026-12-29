import { SearchIndex } from '../../../shared/library/search'
import { browse } from '../../../shared/library/browse'
import type { Catalog, Filter } from '../../../shared/library/model'
let index: SearchIndex, db: Catalog
self.onmessage = (
  e: MessageEvent<{ catalog: Catalog } | { token: number; filter: Filter; category: string }>
) => {
  const q = e.data
  if ('catalog' in q) {
    db = q.catalog
    index = new SearchIndex(db.items, db.collections, db.prefs.synonyms)
    return
  }
  const list = browse(
    index,
    q.filter,
    q.category,
    db.collections.find((v) => v.id === q.category)
  )
  self.postMessage({ token: q.token, ids: list.map((a) => a.id) })
}
