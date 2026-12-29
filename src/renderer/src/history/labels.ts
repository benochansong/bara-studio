import { active, type Project } from '../../../shared/project'
import type { Command } from '../timeline/commands'
import type { Key, T } from '../i18n'
import type { Description, Entry, History } from './model'

export function describe(p: Project, c: Command): Description {
  const type = c.type
  const seq = active(p)
  const item = (label: Key, props: Partial<Description> = {}): Description => ({ type, label, ...props })
  switch (c.type) {
    case 'placement': {
      const r = c.plan.request
      if (r.mode !== 'normalMode') return item(r.mode === 'insertMode' ? 'historyIns' : 'historyOver')
      return item('move' in r ? (r.move.copy ? 'historyCopy' : 'historyMove') : 'historyAdd', {
        count: c.plan.placements.length
      })
    }
    case 'edit': {
      const o = c.op
      switch (o.kind) {
        case 'remove':
          return item(o.ripple ? 'rippleDelete' : 'historyRemove')
        case 'split':
          return item('historySplit')
        case 'hold':
          return item('historyHold')
        case 'properties':
          return item('clipProperties')
        case 'duration':
          return item(o.speed === undefined ? 'clipDuration' : 'historySpeed')
        case 'sync':
          return item('syncLock')
        case 'closeGap':
          return item(o.frame === undefined ? 'closeAllGaps' : 'closeGap')
        default:
          return item(o.kind)
      }
    }
    case 'track': {
      const keys = Object.keys(c.patch)
      const key = keys.length === 1 ? keys[0] : ''
      const labels: Record<string, Key> = {
        visible: 'historyVisibility',
        locked: 'lock',
        volume: 'historyVolume',
        pan: 'historyPan',
        syncLock: 'syncLock',
        name: 'renameTrack',
        muted: 'mute',
        solo: 'solo',
        color: 'trackColor'
      }
      return item(labels[key] ?? 'trackSettings', {
        name: seq.tracks.find((t) => t.id === c.id)?.name,
        mergeKey: ['pan', 'volume'].includes(key) ? JSON.stringify([c.id, key]) : undefined
      })
    }
    case 'transform':
      return item('transform', {
        mergeKey: Object.values(c.values).every((v) => typeof v === 'number')
          ? JSON.stringify([c.id, ...Object.keys(c.values).sort()])
          : undefined
      })
    case 'marker':
      return item(seq.markers.some((m) => m.id === c.value.id) ? 'editMarker' : 'addMarker', {
        name: c.value.name
      })
    case 'removeMarker':
      return item(c.id ? 'removeMarker' : 'clearMarkers')
    case 'link':
      return item(c.link ? 'linkClips' : 'unlinkClips')
    case 'work':
      return item(c.area ? 'workArea' : 'clearWork')
    case 'create':
      return item('newSequence')
    case 'duplicate':
      return item('duplicateSequence')
    case 'sequence':
      return item('sequenceSettings')
    case 'removeSequence':
      return item('deleteSequence')
    case 'place':
      return item('historyAdd')
    case 'enabled':
      return item('toggleEnabled')
    default:
      return item(c.type)
  }
}
export function counted(key: Key, t: T, n: number) {
  const text = t(key).replace('{n}', String(n))
  return n === 1 ? text.replace(/(File|Clip|clip|sequence|operation)s$/, '$1') : text
}
export const label = (e: Entry, t: T) => counted(e.label, t, e.count ?? 1)
export function commandLabel(key: 'undo' | 'redo', h: History, t: T) {
  const entry = h.entries[key === 'undo' ? h.cursor - 1 : h.cursor]
  if (!entry) return t(key)
  return (t('undo') === 'Undo' ? [t(key), label(entry, t)] : [label(entry, t), t(key)]).join(' ')
}
