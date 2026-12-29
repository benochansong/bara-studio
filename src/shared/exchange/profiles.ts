import type { Project } from '../project'
import { brands } from '../titles/templates'
import { impact, update } from '../visualPrompt/profiles'
import type { Link } from './model'
export function channels(p: Project) {
  return p.kits?.brands.length ? p.kits.brands : brands
}
export function targets(p: Project, link: Link) {
  const book = p.ai?.visualPrompts
  if (link.role === 'character' && book) {
    const affected = impact(book)
    return book.profiles
      .filter((v) => v.kind === 'Character')
      .map((v) => ({
        id: v.id,
        name: v.name.join(' / '),
        locked: v.locks.includes('refs'),
        applied: v.refs.some((r) => r.id === link.current.assetId),
        clips: book.docs.filter((d) => affected.get(v.id)?.has(d.shot)).map((d) => d.scene + ' / ' + d.shot)
      }))
  }
  if (link.role !== 'brand') return []
  const ids = new Map<string, string[]>()
  for (const s of p.sequences)
    for (const t of s.tracks)
      for (const c of t.clips) {
        if (c.type !== 'text') continue
        const d = c.text.design
        if (
          !d?.brand ||
          !d.linked ||
          d.edited ||
          t.locked ||
          d.graphic.image !== channels(p).find((v) => v.id === d.brand)?.logo
        )
          continue
        if (!ids.has(d.brand)) ids.set(d.brand, [])
        ids.get(d.brand)!.push(s.name + ' / ' + c.name)
      }
  return channels(p).map((b) => ({
    id: b.id,
    name: b.name,
    locked: false,
    applied: b.logo === link.current.assetId,
    clips: ids.get(b.id) ?? []
  }))
}
export function bind(p: Project, link: Link, id: string): Project {
  if (
    !p.canvasLinks?.includes(link) ||
    !p.mediaAssets.some((a) => a.id === link.current.assetId && a.type === 'image')
  )
    throw Error('stale')
  const asset = link.current.assetId
  if (link.role === 'brand') {
    const list = channels(p),
      b = list.find((o) => o.id === id)
    if (!b) throw Error('conflict')
    const kits = {
      ...p.kits,
      brands: list.map((v) => (v.id === id ? { ...v, logo: asset } : v)),
      colors: p.kits?.colors ?? [],
      saved: p.kits?.saved ?? []
    }
    const sequences = p.sequences.map((s) => ({
      ...s,
      tracks: s.tracks.map((t) =>
        t.locked
          ? t
          : {
              ...t,
              clips: t.clips.map((c) => {
                if (c.type !== 'text') return c
                const d = c.text.design
                if (!d?.linked || d.edited || d.brand !== id || d.graphic.image !== b.logo) return c
                return {
                  ...c,
                  text: { ...c.text, design: { ...d, graphic: { ...d.graphic, image: asset } } }
                }
              })
            }
      )
    }))
    return { ...p, kits, sequences }
  }
  const book = p.ai?.visualPrompts,
    profile = book?.profiles.find((v) => v.id === id && v.kind === 'Character')
  if (link.role !== 'character' || !book || !profile || !p.ai || profile.locks.includes('refs'))
    throw Error('conflict')
  const previous = new Set(link.versions.map((v) => v.assetId))
  const refs = profile.refs.filter((r) => r.id !== asset && !previous.has(r.id))
  if (refs.length >= 64) throw Error('conflict')
  refs.push({ type: 'Character', id: asset, primary: !refs.some((v) => v.primary) })
  return { ...p, ai: { ...p.ai, visualPrompts: update(book, { ...profile, refs }) } }
}
