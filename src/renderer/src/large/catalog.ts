import { active, type Project, type Sequence, type TimelineClip } from '../../../shared/project'
import { directory } from '../timeline/viewport'
export type Hit = {
  name: string
  type: 'clip' | 'track' | 'chapter' | 'subtitle' | 'marker' | 'sequence' | 'script' | 'media'
  frame: number
  seq: string
  clip?: string
  track?: string
  asset?: string
}
const labels = new WeakMap<Sequence, Hit[]>()
function describe(s: Sequence) {
  const seq = s.id
  const found = labels.get(s)
  if (found) return found
  const out: Hit[] = [{ type: 'sequence', seq, name: s.name, frame: 0 }]
  for (const t of s.tracks) {
    out.push({ seq, track: t.id, type: 'track', name: t.name, frame: t.clips[0]?.startFrame ?? 0 })
    for (const c of t.clips)
      out.push({
        seq,
        track: t.id,
        type: 'clip',
        clip: c.id,
        frame: c.startFrame,
        name:
          c.name +
          (c.type === 'text' ? ' · ' + c.text.value : '') +
          ' ' +
          c.effects.map((e) => e.type).join(' ')
      })
  }
  for (const t of s.captions?.tracks ?? [])
    for (const c of t.cues) out.push({ seq, type: 'subtitle', name: c.text, frame: c.startFrame })
  for (const m of s.chapters ?? []) out.push({ seq, type: 'chapter', name: m.name, frame: m.frame })
  for (const m of s.markers) out.push({ seq, type: 'marker', name: m.name, frame: m.frame })
  labels.set(s, out)
  return out
}
const norm = (s: string) => s.normalize('NFC').toLowerCase()
export function catalog(p: Project) {
  const seq = p.activeSequenceId
  const rows = p.sequences.flatMap(describe)
  const used = new Map<string, Hit[]>()
  const clips = new Map<string, Hit>()
  for (const r of rows) if (r.clip) clips.set(r.clip, r)
  for (const s of p.sequences)
    for (const [id, list] of directory(s).usage) {
      const refs = used.get(id) ?? []
      for (const c of list) {
        const hit = clips.get(c)
        if (hit) refs.push(hit)
      }
      used.set(id, refs)
    }
  const camera = new Set<string>()
  for (const sequence of p.sequences)
    for (const c of directory(sequence).items)
      for (const layer of c.camera?.layers ?? []) camera.add(layer.assetId)
  for (const m of p.mediaAssets)
    rows.push({
      seq,
      type: 'media',
      asset: m.id,
      name: [m.name, ...m.tags, m.metadata.codec, m.absolutePath].join(' '),
      frame: 0
    })
  for (const sc of p.scriptScenes) rows.push({ seq, type: 'script', name: sc.script, frame: 0 })
  const flat = rows.map((x) => norm(x.name))
  return {
    used,
    camera,
    search: (q: string, type = '' as Hit['type'] | '', current = false) => {
      const query = norm(q.trim())
      return rows.filter(
        (v, i) =>
          (!type || v.type === type) && (!current || v.seq === seq) && (!query || flat[i].includes(query))
      )
    }
  }
}
export function batch(
  p: Project,
  ids: string[],
  patch: Partial<Pick<TimelineClip, 'labelColor' | 'enabled'>> | { scale: number }
) {
  const s = active(p),
    wanted = new Set(ids)
  const tracks = s.tracks.map((t) => {
    if (!t.clips.some((c) => wanted.has(c.id))) return t
    if (t.locked) throw Error('trackLocked')
    return {
      ...t,
      clips: t.clips.map((c) => {
        if (!wanted.delete(c.id)) return c
        if ('scale' in patch) {
          if (
            c.type === 'audio' ||
            !Number.isFinite(patch.scale) ||
            patch.scale < 1 ||
            patch.scale > 2000 ||
            c.animation?.channels.some((x) => x.enabled && x.field.startsWith('scale'))
          )
            throw Error('invalidRange')
          return { ...c, transform: { ...c.transform, scaleX: patch.scale, scaleY: patch.scale } }
        }
        return { ...c, ...patch }
      })
    }
  })
  if (wanted.size || !ids.length) throw Error('badSequence')
  return { ...p, sequences: p.sequences.map((q) => (q === s ? { ...s, tracks } : q)) }
}
export function changeTrackGroup(s: Sequence, name: string, ids: string[]) {
  if (!ids.length || !name.trim()) throw Error('invalidRange')
  return { ...s, groups: [...(s.groups ?? []), { id: crypto.randomUUID(), name: name.trim(), tracks: ids }] }
}
export function changeChapter(s: Sequence, name: string, frame: number, end: number) {
  if (!name.trim() || frame < 0 || frame >= end) throw Error('invalidRange')
  const chapters = s.chapters ?? [],
    prev = chapters.find((c) => c.frame === frame)
  const list = [
    ...chapters.filter((c) => c !== prev),
    { ...prev, id: prev?.id ?? crypto.randomUUID(), frame, name: name.trim() }
  ].sort((a, b) => a.frame - b.frame)
  return {
    ...s,
    chapters: list.map((c, i) => ({ ...c, durationFrames: (list[i + 1]?.frame ?? end) - c.frame }))
  }
}
