import { uid } from '../script/model'
import { type Scene, type Shot, type Board, indexLines, locked, distinct } from './model'
import { type edits, type scopes, type reorder } from './catalog'
import { breaks } from './generate'
import { directScene } from './director'
import { fps } from '../subtitles/timing'
import type { Analysis } from './source'
const sealed = (s: Scene) => s.shots.some((h) => h.review === 'Approved')
const manual = (s: Scene): Scene => ({ ...s, manual: true, updated: Date.now() })
export function fit(s: Scene, start: number, n: number) {
  if (n < s.shots.length || !Number.isSafeInteger(n) || start < 0) throw Error('timing')
  let at = 0,
    a = 0
  const total = s.shots.reduce((sum, h) => sum + h.frames, 0)
  const shots = s.shots.map((h, i) => {
    a += h.frames
    const end = Math.min(n - s.shots.length + i + 1, Math.max(at + 1, Math.round((a * n) / total)))
    const frames = end - at
    at = end
    return frames === h.frames ? h : { ...h, frames }
  })
  return { ...s, start, end: start + n, shots }
}
export function patch(b: Board, ids: string[], apply: (s: Scene) => Scene, unlock = false) {
  return {
    ...b,
    scenes: b.scenes.map((s) => {
      if (!ids.includes(s.id)) return s
      if (locked(b, s) && (!unlock || !s.locked || b.chapters.find((c) => c.id === s.chapter)?.locked))
        throw Error('locked')
      return manual(apply(s))
    })
  }
}
export function edit(
  b: Board,
  id: string,
  op: (typeof edits)[number],
  value = 0,
  mode: (typeof reorder)[number] = 'Visuals'
) {
  const list = [...b.scenes],
    i = list.findIndex((x) => x.id === id),
    s = list[i],
    next = list[i + 1]
  if (!s || locked(b, s) || sealed(s)) throw Error('locked')
  const n = s.end - s.start
  const copy = (h: Shot): Shot => ({ ...h, id: uid(), review: 'Draft', manual: true })
  const fresh = (empty = false): Scene => ({
    ...manual(s),
    id: uid(),
    parts: [],
    created: Date.now(),
    title: empty ? (b.settings.lang === 'ko' ? '새 장면' : 'New scene') : s.title,
    notes: empty ? '' : s.notes,
    shots: empty
      ? [{ ...copy(s.shots[0]), description: '', asset: '', audio: '', sources: [] }]
      : s.shots.map(copy)
  })
  let warning = ''
  switch (op) {
    case 'Add':
    case 'Duplicate':
      list.splice(
        i + 1,
        0,
        fit(fresh(op === 'Add'), 0, op === 'Add' ? Math.round(fps(b.rate) * b.settings.avg) : n)
      )
      warning = 'resync'
      break
    case 'Delete':
      if (list.length === 1) throw Error('empty')
      list.splice(i, 1)
      warning = 'resync'
      break
    case 'Resize':
      list[i] = fit(manual(s), s.start, value)
      warning = 'resync'
      break
    case 'Add Shot':
      list[i] = fit(
        manual({
          ...s,
          shots: [...s.shots, { ...copy(s.shots[value] ?? s.shots[0]), asset: '', audio: '' }]
        }),
        s.start,
        n
      )
      break
    case 'Remove Shot':
      if (s.shots.length < 2) throw Error('empty')
      list[i] = fit(manual({ ...s, shots: s.shots.filter((_, i) => i !== value) }), s.start, n)
      break
    case 'Split': {
      const pos = value || Math.floor(n / 2),
        a = structuredClone(s),
        z = fresh()
      if (!pos || pos >= n) throw Error('timing')
      const halfway = Math.round((s.parts.length * pos) / n)
      a.parts = s.parts.slice(0, halfway)
      z.parts = s.parts.slice(halfway)
      if (s.parts.length === 1) {
        const [key, lo, hi] = s.parts[0],
          text = indexLines(b).get(key)!.text
        const mid = lo + ((hi - lo) * pos) / n
        const cut = breaks(text)
          .filter((v) => v > lo && v < hi)
          .sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0]
        if (cut) {
          a.parts = [[key, lo, cut]]
          z.parts = [[key, cut, hi]]
        }
      }
      a.shots = []
      z.shots = []
      let x = 0
      for (const h of s.shots) {
        if (x < pos) a.shots.push({ ...h, frames: Math.min(pos - x, h.frames) })
        if (x + h.frames > pos) z.shots.push({ ...copy(h), frames: Math.min(x + h.frames - pos, h.frames) })
        x += h.frames
      }
      list.splice(i, 1, fit(manual(a), s.start, pos), fit(z, s.start + pos, n - pos))
      break
    }
    case 'Merge':
      if (!next || locked(b, next) || sealed(next) || next.chapter !== s.chapter) throw Error('locked')
      list.splice(
        i,
        2,
        manual({
          ...s,
          end: next.end,
          parts: [...s.parts, ...next.parts],
          shots: [...s.shots, ...next.shots],
          notes: [s.notes, next.notes].filter(Boolean).join('\n')
        })
      )
      break
    case 'Move': {
      if (!list[value] || value === i) throw Error('timing')
      const moved = list.slice()
      moved.splice(i, 1)
      moved.splice(value, 0, s)
      for (let x = Math.min(i, value); x <= Math.max(i, value); x++) {
        const src = moved[x],
          dest = list[x]
        if (locked(b, dest) || sealed(dest)) throw Error('locked')
        list[x] = manual(
          mode === 'Visuals'
            ? fit(
                {
                  ...dest,
                  title: src.title,
                  shots: src.shots,
                  keywords: src.keywords,
                  english: src.english,
                  exception: src.exception
                },
                dest.start,
                dest.end - dest.start
              )
            : mode === 'Keep Timing'
              ? fit(src, dest.start, dest.end - dest.start)
              : src
        )
      }
      if (mode !== 'Visuals') warning = mode === 'Resync' ? 'resync' : 'order'
      break
    }
  }
  const scenes: Scene[] = []
  let at = 0
  for (const row of list) {
    if (at !== row.start && (locked(b, row) || sealed(row))) throw Error('locked')
    const v = at === row.start ? row : fit(row, at, row.end - row.start)
    scenes.push(v)
    at = v.end
  }
  return { ...b, scenes, total: at, warnings: distinct([...b.warnings, ...(warning ? [warning] : [])]) }
}
export function refreshPart(b: Board, a: Analysis, scope: (typeof scopes)[number], ids: string[], shot = 0) {
  const selected = b.scenes.filter((s) => ids.includes(s.id)),
    old = indexLines(b),
    incoming = indexLines(a)
  if (!selected.length && !['Changed', 'Missing', 'All'].includes(scope)) throw Error('empty')
  if (a.lines.some((l) => !old.has(l.id)) || b.lines.some((l) => !incoming.has(l.id)))
    throw Error('structure')
  const paragraphs = new Set(selected.flatMap((s) => s.parts.map(([k]) => old.get(k)!.paragraph)))
  const changed = new Set(
    a.lines
      .filter((l) => l.text !== old.get(l.id)?.text || l.revision !== old.get(l.id)?.revision)
      .map((l) => l.id)
  )
  const matches = (s: Scene) =>
    scope === 'All' ||
    (scope === 'Missing'
      ? s.shots.some((h) => !h.asset)
      : scope === 'Changed'
        ? s.parts.some(([k]) => changed.has(k))
        : scope === 'Paragraph'
          ? s.parts.some(([k]) => paragraphs.has(old.get(k)!.paragraph))
          : scope === 'Chapter'
            ? selected.some((x) => x.chapter === s.chapter)
            : ids.includes(s.id))
  const conflicts: string[] = [],
    touched = new Set<string>(),
    warnings = new Set(b.warnings)
  const blocked = new Set(
    b.scenes.filter((s) => locked(b, s) || sealed(s) || !matches(s)).flatMap((s) => s.parts.map(([k]) => k))
  )
  const scenes = b.scenes.map((s, i) => {
    if (!matches(s) || !s.parts.length) return s
    if (locked(b, s) || sealed(s) || s.parts.some(([k]) => changed.has(k) && blocked.has(k))) {
      conflicts.push(s.id)
      return s
    }
    const parts = s.parts
      .map(([key, lo, hi]): Scene['parts'][number] => {
        const len = old.get(key)!.text.length,
          n = incoming.get(key)!.text.length
        if (changed.has(key)) {
          warnings.add('resync')
          warnings.add('sources')
        }
        touched.add(key)
        return [key, Math.round((lo * n) / len), Math.round((hi * n) / len)]
      })
      .filter(([, lo, hi]) => hi > lo)
    if (!parts.length) throw Error('structure')
    const fresh = directScene(
      incoming,
      b.settings,
      parts,
      s.start,
      s.end,
      s.reason,
      i,
      i === b.scenes.length - 1,
      b.scenes[i - 1]?.chapter !== s.chapter,
      fps(b.rate)
    )
    const shots = s.shots.map((h, j) =>
      h.manual || h.asset || (scope === 'Shot' && j !== shot)
        ? h
        : { ...(fresh.shots[j] ?? fresh.shots[0]), id: h.id, frames: h.frames }
    )
    return {
      ...s,
      ...(s.manual || scope === 'Shot'
        ? {}
        : {
            title: fresh.title,
            keywords: fresh.keywords,
            english: fresh.english,
            roles: fresh.roles,
            priority: fresh.priority,
            footage: fresh.footage
          }),
      parts,
      shots,
      updated: Date.now()
    }
  })
  const lines = b.lines.map((l) => (touched.has(l.id) ? incoming.get(l.id)! : l))
  const stale = [...changed].some((k) => !touched.has(k))
  if (stale) warnings.add('stale')
  return {
    board: {
      ...b,
      sourceRevision: stale ? b.sourceRevision : a.sourceRevision,
      lines,
      scenes,
      warnings: [...warnings],
      revision: b.revision + 1
    },
    conflicts,
    delta: Math.round(a.end * fps(b.rate)) - b.total,
    touched: touched.size
  }
}
