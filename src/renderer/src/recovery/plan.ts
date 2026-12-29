import { projectSchema, type Project, type Sequence } from '../../../shared/project'
import { cloneSequence } from '../timeline/commands'
import { verifyLane } from '../timeline/ranges'

export type Selection = {
  kind:
    | 'scene'
    | 'script'
    | 'sequence'
    | 'track'
    | 'clip'
    | 'captions'
    | 'cue'
    | 'ai'
    | 'board'
    | 'keys'
    | 'graphic'
    | 'mix'
  name: string
  seq?: string
  track?: string
  id?: string
}
export function options(p: Project) {
  const rows: Selection[] = []
  if (p.scriptScenes.length) rows.push({ kind: 'script', name: p.name })
  for (const line of p.scriptScenes) rows.push({ kind: 'scene', id: line.id, name: line.script.slice(0, 90) })
  for (const s of p.sequences) {
    const seq = s.id
    rows.push({ kind: 'sequence', seq, name: s.name })
    if (s.mixer || s.tracks.some((t) => t.kind === 'audio')) rows.push({ kind: 'mix', seq, name: s.name })
    for (const t of s.tracks) {
      rows.push({ kind: 'track', seq, track: t.id, name: s.name + ' / ' + t.name })
      for (const c of t.clips) {
        const ref = { seq, track: t.id, id: c.id, name: c.name }
        rows.push({ kind: 'clip', ...ref })
        if (c.keyframes.length || c.animation) rows.push({ kind: 'keys', ...ref })
        if (c.type === 'text' && c.text.motionGraphic) rows.push({ kind: 'graphic', ...ref })
      }
    }
    for (const t of s.captions?.tracks ?? []) {
      rows.push({ kind: 'captions', seq, track: t.id, name: s.name + ' / ' + t.name })
      for (const c of t.cues)
        rows.push({ kind: 'cue', seq, track: t.id, id: c.id, name: c.text.slice(0, 90) })
    }
  }
  if (p.ai?.storyboard) rows.push({ kind: 'board', name: p.name })
  if (p.ai) rows.push({ kind: 'ai', name: p.name })
  return rows
}
export type Mode = 'keep' | 'use' | 'copy' | 'skip'
export type RecoveryPlan = {
  sourceRevision: number
  targetRevision: number
  selectedItems: Selection[]
  requiredDependencies: string[]
  missingDependencies: string[]
  conflictingItems: string[]
  preservedItems: string[]
  recoveryActions: Mode[]
  estimatedStorage: number
  next?: Project
}
const locked = (s: Sequence) =>
  s.tracks.some((t) => t.locked || t.clips.some((c) => c.type === 'audio' && c.audio.edit?.locked)) ||
  s.captions?.tracks.some((t) => t.locked || t.cues.some((c) => c.locked))
export function plan(
  target: Project,
  source: Project,
  item: Selection,
  action: Mode,
  sourceRevision: number,
  targetRevision: number
): RecoveryPlan {
  const result: RecoveryPlan = {
    sourceRevision,
    targetRevision,
    selectedItems: [item],
    requiredDependencies: [],
    missingDependencies: [],
    conflictingItems: [],
    preservedItems: [],
    recoveryActions: [action],
    estimatedStorage: 0
  }
  if (target.id !== source.id) {
    result.missingDependencies.push(source.name)
    return result
  }
  const replace = action === 'use',
    copy = action === 'copy'
  const next = { ...target, updatedAt: new Date().toISOString() }
  const conflict = (name: string) => {
    result.conflictingItems.push(name)
    if (!replace) result.preservedItems.push(name)
    return !replace
  }
  try {
    if (item.kind === 'script' || item.kind === 'scene') {
      const scenes =
        item.kind === 'script' ? source.scriptScenes : source.scriptScenes.filter((x) => x.id === item.id)
      if (!scenes.length) throw Error()
      if (
        !copy &&
        (item.kind === 'script'
          ? target.scriptScenes.length
          : target.scriptScenes.some((t) => t.id === item.id)) &&
        conflict(item.name)
      )
        return result
      const list = target.scriptScenes.slice()
      if (item.kind === 'script' && !copy) next.scriptScenes = scenes
      else {
        for (const row of scenes) {
          const i = list.findIndex((x) => x.id === row.id)
          if (i < 0 || copy) list.push(copy ? { ...row, id: crypto.randomUUID() } : row)
          else list[i] = row
        }
        next.scriptScenes = list
      }
    } else if (item.kind === 'board') {
      if (!source.ai?.storyboard || copy || (target.ai?.storyboard && conflict(item.name))) return result
      next.ai = {
        ...(target.ai ?? { v: 1 as const, routes: [], versions: [] }),
        storyboard: source.ai.storyboard
      }
    } else if (item.kind === 'ai') {
      if (!source.ai || copy || (target.ai && conflict(item.name))) return result
      for (const r of source.ai.images?.results ?? []) {
        result.requiredDependencies.push(r.media)
        const asset = source.mediaAssets.find((a) => a.id === r.media)
        if (
          !asset ||
          !target.mediaAssets.some(
            (a) =>
              a.id === asset.id &&
              a.absolutePath === asset.absolutePath &&
              a.modifiedAt === asset.modifiedAt &&
              a.bytes === asset.bytes
          )
        )
          result.missingDependencies.push(r.media)
      }
      if (result.missingDependencies.length) return result
      next.ai = source.ai
    } else {
      const src = source.sequences.find((s) => s.id === item.seq)!
      const dst = target.sequences.find((s) => s.id === item.seq)
      const rows = src.tracks.filter((t) => !item.track || t.id === item.track)
      const used = new Set<string>()
      if (item.kind !== 'mix')
        for (const t of rows)
          for (const c of t.clips) {
            if (item.id && item.id !== c.id) continue
            if (c.assetId) used.add(c.assetId)
            for (const l of c.camera?.layers ?? []) used.add(l.assetId)
          }
      for (const id of used) {
        const before = source.mediaAssets.find((a) => a.id === id)
        const now = target.mediaAssets.find((a) => a.id === id)
        result.requiredDependencies.push(id)
        if (
          !before ||
          !now ||
          before.bytes !== now.bytes ||
          before.absolutePath !== now.absolutePath ||
          before.modifiedAt !== now.modifiedAt
        )
          result.missingDependencies.push(id)
      }
      if (result.missingDependencies.length) return result
      let s: Sequence
      if (item.kind === 'sequence') {
        if (dst && !copy && conflict(item.name)) return result
        if (!copy && dst && locked(dst)) throw Error()
        s = copy ? cloneSequence(src) : src
      } else {
        if (!dst || copy) throw Error()
        s = { ...dst }
        if (item.kind === 'mix') {
          if (locked(dst) || dst.mixer?.master.locked || dst.mixer?.buses.some((x) => x.locked)) throw Error()
          if (conflict(item.name)) return result
          const audio = src.tracks.filter((t) => t.kind === 'audio')
          if (audio.length !== dst.tracks.filter((t) => t.kind === 'audio').length) throw Error()
          s.mixer = src.mixer
          s.tracks = dst.tracks.map((t) => {
            if (t.kind !== 'audio') return t
            const before = audio.find((x) => x.id === t.id)
            if (!before) throw Error()
            const { strip, volume, pan, muted, solo, automation, automationHz } = before
            return { ...t, strip, volume, pan, muted, solo, automation, automationHz }
          })
        } else if (item.kind === 'keys' || item.kind === 'graphic') {
          const t = dst.tracks.find((x) => x.id === item.track)
          const c = t?.clips.find((x) => x.id === item.id)
          const before = rows[0]?.clips.find((x) => x.id === item.id)
          if (
            !t ||
            t.locked ||
            !c ||
            !before ||
            c.type !== before.type ||
            c.assetId !== before.assetId ||
            c.durationFrames !== before.durationFrames ||
            (c.type === 'audio' && c.audio.edit?.locked)
          )
            throw Error()
          if (conflict(item.name)) return result
          const clip = { ...c }
          if (item.kind === 'keys') {
            clip.keyframes = before.keyframes
            clip.animation = before.animation
          } else if (clip.type === 'text' && before.type === 'text' && before.text.motionGraphic) {
            clip.text = { ...clip.text, motionGraphic: before.text.motionGraphic }
          } else throw Error()
          s.tracks = dst.tracks.map((x) =>
            x === t ? { ...t, clips: t.clips.map((v) => (v === c ? clip : v)) } : x
          )
        } else if (item.kind === 'track' || item.kind === 'clip') {
          const t = rows[0],
            old = dst.tracks.find((x) => x.id === item.track)
          if (!t || !old || old.locked || old.clips.some((c) => c.type === 'audio' && c.audio.edit?.locked))
            throw Error()
          if (
            item.kind === 'clip' &&
            (t.clips.find((x) => x.id === item.id)?.linkedGroupId ||
              old.clips.find((x) => x.id === item.id)?.linkedGroupId)
          )
            throw Error()
          if ((item.kind === 'track' || old.clips.some((x) => x.id === item.id)) && conflict(item.name))
            return result
          const restored =
            item.kind === 'track'
              ? t
              : {
                  ...old,
                  clips: [
                    ...old.clips.filter((x) => x.id !== item.id),
                    t.clips.find((x) => x.id === item.id)!
                  ].sort((a, b) => a.startFrame - b.startFrame)
                }
          verifyLane(restored.clips, s.settings ?? target.settings)
          s.tracks = dst.tracks.map((x) => (x === old ? restored : x))
        } else {
          const t = src.captions!.tracks.find((x) => x.id === item.track)!,
            old = dst.captions!.tracks.find((x) => x.id === item.track)!
          if (!t || !old || old.locked || old.cues.some((c) => c.locked)) throw Error()
          if ((item.kind === 'captions' || old.cues.some((x) => x.id === item.id)) && conflict(item.name))
            return result
          const restored =
            item.kind === 'captions'
              ? t
              : {
                  ...old,
                  cues: [
                    ...old.cues.filter((x) => x.id !== item.id),
                    t.cues.find((x) => x.id === item.id)!
                  ].sort((a, b) => a.startFrame - b.startFrame)
                }
          if (restored.cues.some((c, i) => i && restored.cues[i - 1].endFrame > c.startFrame)) throw Error()
          s.captions = {
            ...dst.captions!,
            tracks: dst.captions!.tracks.map((x) => (x === old ? restored : x))
          }
        }
      }
      next.sequences =
        !dst || copy ? [...target.sequences, s] : target.sequences.map((v) => (v === dst ? s : v))
    }
    projectSchema.parse(next)
    result.estimatedStorage = new TextEncoder().encode(JSON.stringify(next)).length
    result.next = next
  } catch {
    result.missingDependencies.push(item.name)
  }
  return result
}
