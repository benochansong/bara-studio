import type { Filter, Item } from './model'
import type { SearchIndex } from './search'
export function browse(
  index: SearchIndex,
  filter: Filter,
  category: string,
  collection?: { ids: string[]; filter?: Filter }
) {
  let list = index.find(filter)
  if (collection) {
    const ids = new Set(collection.filter ? index.find(collection.filter).map((v) => v.id) : collection.ids)
    list = list.filter((a) => ids.has(a.id))
  } else if (category === 'Favorites') list = list.filter((a) => a.note.favorite)
  else if (category === 'Recent')
    list = list.filter((a) => a.last).sort((a, b) => b.last!.localeCompare(a.last!))
  else if (category === 'Imported') list = list.filter((a) => a.provider !== 'Generated')
  else if (category === 'Generated') list = list.filter((a) => a.provider === 'Generated')
  else if (category === 'Duplicates') {
    const hashes = new Set<string>(),
      duplicate = new Set<string>()
    for (const a of index.items) {
      if (hashes.has(a.hash)) duplicate.add(a.hash)
      hashes.add(a.hash)
    }
    list = list.filter((a) => duplicate.has(a.hash))
  } else if (category !== 'all') list = list.filter((a) => a.folder === category || a.note.kind === category)
  return list
}
export function matchesInOrder(items: Item[], ids: string[]) {
  const rows = new Map(items.map((a) => [a.id, a]))
  return ids.flatMap((id) => {
    const row = rows.get(id)
    return row ? [row] : []
  })
}
