import { calculate } from '../ranking/calculate'
import { changed } from '../ranking/model'
import { section, type Segment } from './schema'
import type { Context } from './context'
export function rankGroups(a: Context) {
  const rank = a.rankingData,
    o = a.r.options
  if (!rank) throw Error('ranking')
  const checked = calculate(rank)
  if (
    changed(rank) ||
    checked.issues.some((i) => i.level === 'Error') ||
    checked.ranked.length !== rank.snapshot.length ||
    checked.ranked.some((x, i) => x.id !== rank.snapshot[i].id || x.rank !== rank.snapshot[i].rank)
  )
    throw Error('ranking')
  const groups: Segment[][] = []
  const n =
    o.mode === 'Top3'
      ? 3
      : o.mode === 'Top5'
        ? 5
        : o.mode === 'Top10'
          ? 10
          : o.mode === 'Winner'
            ? 1
            : o.mode === 'Versus'
              ? 2
              : 10000
  for (const ch of rank.chapters) {
    if (!ch.item || !ch.rank || ch.rank > n) continue
    const item = rank.snapshot.find((x) => x.id === ch.item)
    if (!item || item.rank !== ch.rank) throw Error('ranking')
    const visual = ch.scenes.find((x) => x.media)?.media ?? ''
    const parts = ch.scenes.map((x) =>
      section({
        kind: 'Graphic',
        from: x.start,
        to: x.start + x.frames,
        title: x.heading.slice(0, 500),
        text: x.script,
        caption: x.caption || x.script,
        visual,
        voice: x.voice ?? '',
        sourceId: x.id,
        chapter: ch.id,
        rank: item.rank,
        item: item.id,
        topic: item.title,
        score: item.score,
        locked: x.locked || ch.locked,
        reference: [item.source.publisher, item.source.period, item.source.status].join(' · ')
      })
    )
    if (!parts.length) continue
    const want = n === 10 ? 1 : n === 5 || n === 2 ? 2 : n === 3 ? 4 : o.duration >= 60 ? 9 : 7
    let cost = 0
    const selected = parts.slice(0, want).filter((x) => {
      const duration = a.p.mediaAssets.find((m) => m.id === x.voice)?.metadata.duration ?? 1.7
      if (cost + duration > o.duration / Math.min(n === 10000 ? 1 : n, rank.count) - 0.25) return false
      cost += duration
      return true
    })
    if (!selected.length || selected[0] !== parts[0]) throw Error('duration')
    groups.push(selected)
  }
  if (!groups.length) throw Error('ranking')
  return o.mode === 'Ranking' || o.mode === 'Winner' ? groups : [groups.flat()]
}
export function criteria(a: Context) {
  return (
    a.rankingData?.criteria
      .filter((c) => c.enabled)
      .map((c) => c.name + ' ' + c.weight + '%')
      .join('  ·  ')
      .slice(0, 4000) ?? ''
  )
}
