import { creditColumns, projectItem, nameOf, type Item, type Rights } from './model'
import { active, type Project } from '../project'
export function warnings(r: Rights) {
  const out: string[] = []
  if (['Unknown', 'Needs Review', 'Restricted'].includes(r.status)) out.push(r.status)
  if ((r.credit || r.status === 'Attribution Required') && !r.attribution.trim())
    out.push('Missing attribution')
  if (r.expires && (!Number.isFinite(Date.parse(r.expires)) || Date.parse(r.expires) < Date.now()))
    out.push('Check expiration')
  if (r.modification === 'Denied' || r.commercial === 'Denied') out.push('Use restrictions')
  return out
}
export function used(p: Project, library: Item[] = []) {
  const ids = new Set(
    active(p).tracks.flatMap((t) =>
      t.clips.filter((c) => c.type === 'audio' && c.enabled).map((c) => c.assetId)
    )
  )
  const rows = new Map(library.map((x) => [x.id, x]))
  return p.mediaAssets
    .filter((a) => ids.has(a.id))
    .map((a) => {
      const row = rows.get(a.audioLibrary?.id ?? '')
      return row && !a.audioLibrary?.projectOverride && row.hash === a.audioLibrary?.hash
        ? row
        : projectItem(a)
    })
}
export function credits(items: Item[], csv: boolean | 'public' = false) {
  if (!csv)
    return items
      .map((a) => {
        const r = a.note.rights
        return [nameOf(a), r.creator || a.meta.artist, r.source, r.url, r.license, r.link, r.attribution]
          .filter(Boolean)
          .join(' · ')
      })
      .join('\r\n')
  if (csv === 'public')
    return encodeCsv([
      ['title', 'creator', 'source', 'url', 'license', 'link', 'attribution'],
      ...items.map((a) => {
        const r = a.note.rights
        return [nameOf(a), r.creator || a.meta.artist, r.source, r.url, r.license, r.link, r.attribution]
      })
    ])
  const rows = [
    ['assetId', ...creditColumns, 'warnings'],
    ...items.map((a) => [
      a.asset.id,
      ...creditColumns.map((k) => (k === 'title' ? nameOf(a) : String(a.note.rights[k]))),
      warnings(a.note.rights).join(', ')
    ])
  ]
  return encodeCsv(rows)
}
function encodeCsv(rows: string[][]) {
  return (
    '\uFEFF' +
    rows
      .map((row) =>
        row.map((v) => '"' + (/^[\s]*[=+@-]/.test(v) ? "'" : '') + v.replaceAll('"', '""') + '"').join(',')
      )
      .join('\r\n')
  )
}
