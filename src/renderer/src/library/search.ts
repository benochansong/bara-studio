import { useMemo, useEffect, useRef, useState } from 'react'
import { browse, matchesInOrder } from '../../../shared/library/browse'
import { SearchIndex } from '../../../shared/library/search'
import type { Catalog, Filter, Item } from '../../../shared/library/model'
export function useResults(db: Catalog, filter: Filter, category: string, project: Item[]) {
  const ref = useRef<Worker | null>(null),
    serial = useRef(0)
  const [failed, fallback] = useState(false)
  const background = db.items.length >= 1000 && !failed
  const [response, result] = useState<{ db: Catalog; filter: Filter; category: string; rows: Item[] }>()
  const index = useMemo(
    () => (background ? null : new SearchIndex(db.items, db.collections, db.prefs.synonyms)),
    [background, db]
  )
  useEffect(() => {
    if (!background) return
    const worker = new Worker(new URL('./search.worker.ts', import.meta.url), { type: 'module' })
    worker.onerror = () => fallback(true)
    ref.current = worker
    return () => {
      worker.terminate()
      ref.current = null
    }
  }, [background])
  useEffect(() => {
    ref.current?.postMessage({ catalog: db })
  }, [db, background])
  useEffect(() => {
    const worker = ref.current
    if (!worker || category === 'Project') return
    const token = ++serial.current
    worker.onmessage = (e: MessageEvent<{ ids: string[]; token: number }>) => {
      if (e.data.token === token) result({ db, filter, category, rows: matchesInOrder(db.items, e.data.ids) })
    }
    worker.postMessage({ token, filter, category })
    return () => {
      worker.onmessage = null
    }
  }, [db, category, filter, background])
  const rows = useMemo(() => {
    if (category === 'Project') return new SearchIndex(project, [], db.prefs.synonyms).find(filter)
    if (index)
      return browse(
        index,
        filter,
        category,
        db.collections.find((c) => c.id === category)
      )
    if (response?.db === db && response.filter === filter && response.category === category)
      return response.rows
    return null
  }, [category, db, filter, index, project, response])
  return rows
}
