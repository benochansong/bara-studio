import { active, type Sequence } from '../../../shared/project'
import { boardFor, writeBoard } from '../../../shared/mixer/board'
import { removeBandLanes } from '../../../shared/fx/model'
import { compatible } from '../../../shared/mixer/plan'
import { rack, board, type Effect } from '../../../shared/mixer/schema'
import { tailSamples, compile } from '../../../shared/mixer/routing'
import { useProjectStore, publish } from '../stores/editor'
import { cancel } from '../mixer/actions'
import { set, get } from '../mixer/session'
export function write(after: Sequence, revision: number, live = false) {
  const { project: p, revision: r } = useProjectStore.getState(),
    s = active(p)
  if (s.id !== after.id || r !== revision) throw Error('stale')
  if (get().armed || get().plan) throw Error('preview')
  const b = boardFor(after)
  tailSamples(compile(board.parse(b)), 48000)
  if (live) {
    const clipPreview = new Map<string, Effect[]>()
    for (const t of after.tracks)
      for (const c of t.clips) if (c.type === 'audio') clipPreview.set(c.id, c.audio.rack ?? [])
    set({ clipPreview, preview: b, revision: r })
    return
  }
  cancel()
  publish(
    { ...p, sequences: p.sequences.map((x) => (x === s ? after : x)), updatedAt: new Date().toISOString() },
    { type: 'edit', label: 'audio' }
  )
}
export function edit(
  s: Sequence,
  id: string,
  clip: boolean,
  effects: Effect[],
  removedBand?: { effect: string; index: number }
) {
  rack.parse(effects)
  if (clip)
    return {
      ...s,
      tracks: s.tracks.map((t) => ({
        ...t,
        clips: t.clips.map((c) => {
          if (c.type !== 'audio' || c.id !== id) return c
          if (t.locked) throw Error('locked')
          return { ...c, audio: { ...c.audio, rack: effects } }
        })
      }))
    }
  const b = boardFor(s)
  b.channels = b.channels.map((c) => {
    if (c.id !== id) return c
    if (c.locked) throw Error('locked')
    const lanes = removedBand ? removeBandLanes(c.lanes, removedBand) : c.lanes
    return { ...c, inserts: effects, lanes: compatible({ ...c, lanes, inserts: effects }) }
  })
  return writeBoard(s, b)
}
