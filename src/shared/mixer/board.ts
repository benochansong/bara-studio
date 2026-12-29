import { runtime, revision } from '../duck/model'
import { tail } from '../fx/model'
import type { Sequence, TimelineTrack } from '../project'
import { palette, roles, roleOf } from '../audio/model'
import { makeStrip, makeChannel, strip, type Board, type Channel, type Snapshot } from './schema'
import { compile } from './routing'
export function channelFor(t: TimelineTrack): Channel {
  const role = roleOf(t)
  return {
    ...makeStrip(),
    ...t.strip,
    id: t.id,
    name: t.name,
    role,
    type: 'track',
    color: t.color ?? palette[roles.indexOf(role)],
    enabled: t.enabled !== false,
    locked: t.locked,
    muted: t.muted,
    solo: t.solo,
    faderDb: t.volume ?? 0,
    pan: t.pan ?? 0,
    automation: t.automation,
    automationHz: t.automationHz
  }
}
export function boardFor(s: Sequence): Board {
  const m = s.mixer
  const channels = [
    ...s.tracks.filter((t) => t.kind === 'audio').map(channelFor),
    ...(m?.buses ?? []),
    m?.master ?? makeChannel('MASTER', 'Master', 'master')
  ]
  const ids = new Set(channels.map((c) => c.id))
  let clipTail = 0
  for (const t of s.tracks)
    if (t.kind === 'audio')
      for (const c of t.clips)
        if (c.type === 'audio' && c.audio.rack)
          clipTail = Math.max(clipTail, c.audio.rack.reduce((n, f) => n + tail(f, 48000), 0) / 48000)
  return {
    schemaVersion: 1,
    ...(s.mastering ? { mastering: s.mastering } : {}),
    ...(s.autoMix?.config.enabled && s.autoMix.sourceRevision === revision(s)
      ? { autoMix: runtime(s.autoMix) }
      : {}),
    ...(clipTail ? { clipTail } : {}),
    target: m?.target ?? -16,
    bypass: m?.bypass ?? false,
    channels,
    groups: (m?.groups ?? [])
      .map((g) => ({ ...g, members: g.members.filter((id) => ids.has(id)) }))
      .filter((g) => g.members.length),
    sidechains: m?.sidechains.filter((v) => ids.has(v.source) && ids.has(v.target)) ?? []
  }
}
export function writeBoard(
  s: Sequence,
  b: Board,
  snapshots: Snapshot[] = s.mixer?.snapshots ?? []
): Sequence {
  const { nodes } = compile(b),
    tracks = s.tracks.map((t) => {
      if (t.kind !== 'audio') return t
      const x = nodes.get(t.id)
      if (!x || x.type !== 'track') throw Error('missing')
      if (JSON.stringify(channelFor(t)) === JSON.stringify(x)) return t
      return {
        ...t,
        strip: strip.strip().parse(x),
        name: x.name,
        role: x.role,
        muted: x.muted,
        pan: x.pan,
        volume: x.faderDb,
        enabled: x.enabled,
        color: x.color,
        solo: x.solo,
        locked: x.locked,
        automation: x.automation,
        automationHz: x.automationHz
      }
    })
  if (tracks.filter((t) => t.kind === 'audio').length !== b.channels.filter((c) => c.type === 'track').length)
    throw Error('missing')
  return {
    ...s,
    tracks,
    mixer: {
      schemaVersion: 1,
      groups: b.groups,
      sidechains: b.sidechains,
      target: b.target,
      bypass: b.bypass,
      buses: b.channels.filter((c) => c.type !== 'track' && c.type !== 'master'),
      master: nodes.get('MASTER')!,
      snapshots
    }
  }
}
export function createBus(
  b: Board,
  name: string,
  type: 'bus' | 'return' | 'submix',
  assigned: string[] = [],
  id: string = crypto.randomUUID()
): Board {
  const x = makeChannel(id, name, type)
  if (type === 'return') x.soloSafe = true
  return {
    ...b,
    channels: [
      ...b.channels
        .filter((c) => c.type !== 'master')
        .map((c) => (assigned.includes(c.id) && !c.locked ? { ...c, output: x.id } : c)),
      x,
      b.channels.find((c) => c.type === 'master')!
    ]
  }
}
export function removeBus(b: Board, id: string): Board {
  const x = b.channels.find((c) => c.id === id)
  if (!x || x.type === 'master' || x.type === 'track' || x.locked) throw Error('locked')
  const channels = b.channels
    .filter((c) => c !== x)
    .map((c) => {
      if (c.output !== id && !c.sends.some((s) => s.target === id)) return c
      if (c.locked) throw Error('locked')
      const sends = c.sends.filter((s) => s.target !== id)
      return {
        ...c,
        output: c.output === id ? x.output : c.output,
        sends,
        lanes: c.lanes.filter(
          (l) => !l.path.startsWith('send/') || sends.some((s) => 'send/' + s.id === l.path)
        )
      }
    })
  const next = {
    ...b,
    channels,
    groups: b.groups
      .map((g) => ({ ...g, members: g.members.filter((m) => m !== id) }))
      .filter((g) => g.members.length),
    sidechains: b.sidechains.filter((v) => v.source !== id && v.target !== id)
  }
  compile(next)
  return next
}
