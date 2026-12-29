import { autoKeys } from '../fx/model'
import {
  type Board,
  type Channel,
  type Group,
  type Snapshot,
  makeChannel,
  makeEffect,
  board,
  snapshot
} from './schema'
import { compile, tailSamples } from './routing'
export const labels = [
  'Default Mix',
  'Clean Mix',
  'Balanced Mix',
  'Voice Priority',
  'Music Priority',
  'YouTube Standard',
  'YouTube Narration',
  'YouTube Documentary',
  'YouTube Education',
  'YouTube Shorts',
  'Economic News',
  'Business Report',
  'Technology Review',
  'Industrial Information',
  'Ranking Content',
  'Interview',
  'Podcast',
  'Lecture',
  'Single Speaker',
  'Multiple Speakers',
  'Cinematic Dialogue',
  'Cinematic Action',
  'Emotional Scene',
  'Suspense Scene',
  'Epic Trailer',
  'Game Video',
  'Animation',
  'Nature Documentary',
  'Travel Video',
  'Ambient Focus'
]
export const koLabels =
  '기본,깨끗한 믹스,균형,목소리 우선,음악 우선,유튜브 표준,내레이션 중심,다큐멘터리,교육,유튜브 쇼츠,경제 뉴스,비즈니스 보고서,기술 리뷰,산업 정보,순위 콘텐츠,인터뷰,팟캐스트,강의,단일 화자,다중 화자,영화 대사,액션,감성 장면,서스펜스,예고편,게임,애니메이션,자연 다큐,여행,환경음 중심'.split(
    ','
  )
// Voice, music, effects, ambience, master, LUFS target, music width, FX send.
const recipes = [
  [0, 0, 0, 0, 0, -16, 100, 0],
  [0, -10, -12, -18, -1, -16, 95, 0],
  [-2, -8, -6, -12, -1, -16, 105, 0],
  [0, -17, -13, -20, 0, -16, 95, 0],
  [-6, 0, -10, -14, -2, -14, 120, -22],
  [0, -14, -8, -20, -1, -14, 105, 0],
  [0, -18, -10, -22, 0, -16, 100, 0],
  [0, -16, -12, -18, 0, -18, 110, -23],
  [0, -24, -15, -28, 0, -16, 90, 0],
  [0, -9, -5, -16, -2, -14, 115, -16],
  [0, -20, -14, -26, 0, -16, 100, 0],
  [0, -21, -16, -24, 0, -16, 100, 0],
  [0, -16, -9, -21, -1, -16, 105, 0],
  [0, -17, -11, -19, -1, -18, 106, 0],
  [0, -12, -7, -18, -1, -14, 115, -18],
  [0, -22, -18, -18, -1, -18, 90, 0],
  [-1, -19, -17, -26, -1, -16, 95, 0],
  [0, -25, -20, -30, 0, -18, 88, 0],
  [0, -23, -16, -27, 0, -16, 95, 0],
  [-2, -22, -16, -25, 0, -18, 96, 0],
  [0, -14, -10, -15, -3, -20, 122, -20],
  [-2, -7, -3, -12, -4, -18, 125, -13],
  [-1, -8, -15, -12, -2, -20, 130, -17],
  [0, -13, -6, -9, -3, -20, 117, -15],
  [-1, -6, -4, -11, -4, -16, 134, -14],
  [0, -9, -6, -15, -2, -16, 114, -21],
  [-1, -11, -5, -13, -2, -16, 116, -16],
  [0, -13, -10, -6, -2, -20, 120, -26],
  [-2, -6, -10, -11, -2, -16, 125, -25],
  [-6, -16, -12, 0, -2, -20, 132, 0]
]
const category = (c: Channel) =>
  ['dialogue', 'interview', 'voiceOver', 'narration'].includes(c.role)
    ? 0
    : c.role === 'music'
      ? 1
      : c.role === 'ambience'
        ? 3
        : c.role === 'custom'
          ? -1
          : 2
export const policies = ['preserve', 'replace', 'faders', 'routing', 'effects', 'complete'] as const
export type Policy = (typeof policies)[number]
export function preset(b: Board, index: number, ids: string[], policy: Policy): Board {
  const row = recipes[index]
  if (!row) throw Error('missing')
  const [, , , , master, target, width, echo] = row
  const all = ['preserve', 'replace', 'complete'].includes(policy)
  const route = policy === 'routing' || all
  const changes = new Map<string, Channel>()
  const ensure = (i: number) => {
    const name = ['Voice Bus', 'Music Bus', 'FX Bus', 'Ambient Bus', 'Delay Return'][i]
    const type = i === 4 ? 'return' : 'bus'
    const existing = b.channels.find((c) => c.type === type && c.name === name)
    if (existing) return existing.id
    if (!changes.has(name)) {
      const x = makeChannel(crypto.randomUUID(), name, type)
      if (i === 4) {
        x.inserts = [makeEffect('delay')]
        x.soloSafe = true
      }
      changes.set(name, x)
    }
    return changes.get(name)!.id
  }
  const channels = b.channels.map((c) => {
    if (!ids.includes(c.id) || c.locked) return c
    const k = category(c),
      track = c.type === 'track'
    if (track && k === -1) return c
    const init = makeChannel(c.id, c.name, c.type),
      x = { ...c }
    const allow = (key: keyof Channel) =>
      policy !== 'preserve' || JSON.stringify(c[key]) === JSON.stringify(init[key])
    if (all || policy === 'faders') {
      if (allow('faderDb')) x.faderDb = track ? row[k] : c.type === 'master' ? master : 0
      if (all) {
        if (allow('inputGainDb')) x.inputGainDb = 0
        if (allow('pan')) x.pan = index === 19 && c.role === 'interview' ? 10 : 0
        if (policy === 'complete')
          Object.assign(x, {
            phaseInvert: false,
            dual: false,
            swap: false,
            balance: 0,
            width: 100,
            muted: false,
            solo: false,
            bypass: false,
            enabled: true
          })
      }
    }
    if (route && track) {
      if (allow('output')) x.output = index === 0 ? 'MASTER' : ensure(k)
      if (allow('sends'))
        x.sends =
          k === 2 && echo
            ? [
                {
                  slot: 0,
                  id: crypto.randomUUID(),
                  mode: 'post',
                  enabled: true,
                  muted: false,
                  pan: 0,
                  target: ensure(4),
                  gainDb: echo
                }
              ]
            : []
    }
    if ((all || policy === 'effects') && allow('inserts'))
      x.inserts = k === 1 && width !== 100 ? [{ ...makeEffect('width'), value: width }] : []
    x.lanes = compatible(x)
    return x
  })
  channels.splice(channels.length - 1, 0, ...changes.values())
  return { ...b, channels, target: all && policy !== 'preserve' ? target : b.target }
}
export function compatible(c: Channel) {
  return c.lanes.filter((l) =>
    l.path.startsWith('fx/')
      ? c.inserts.some(
          (f) => 'fx/' + f.id === l.path || autoKeys(f).some((k) => l.path === 'fx/' + f.id + ':' + k)
        )
      : !l.path.startsWith('send/') || c.sends.some((s) => 'send/' + s.id === l.path)
  )
}
export function reset(c: Channel) {
  return { ...makeChannel(c.id, c.name, c.type), color: c.color, role: c.role, locked: c.locked }
}
export function saveSnapshot(b: Board, name: string, includeAutomation: boolean, description = ''): Snapshot {
  const data = structuredClone(b)
  if (!includeAutomation)
    for (const c of data.channels) {
      c.lanes = []
      delete c.automation
      delete c.automationHz
    }
  return snapshot.parse({
    id: crypto.randomUUID(),
    schemaVersion: 1,
    data,
    name,
    includeAutomation,
    description,
    createdAt: new Date().toISOString()
  })
}
export function restore(b: Board, s: Snapshot): Board {
  compile(s.data)
  const nodes = new Map(b.channels.map((c) => [c.id, c]))
  const saved = new Map(s.data.channels.map((c) => [c.id, c]))
  const channels = b.channels
    .filter((c) => c.type === 'track' || c.locked || saved.has(c.id) || c.type === 'master')
    .map((c) => {
      const x = saved.get(c.id)
      if (!x || c.locked) return c
      if (c.type !== x.type) throw Error('duplicate')
      return s.includeAutomation
        ? x
        : {
            ...x,
            automation: c.automation,
            automationHz: c.automationHz,
            lanes: compatible({ ...x, lanes: c.lanes })
          }
    })
  channels.splice(
    channels.length - 1,
    0,
    ...s.data.channels.filter((x) => x.type !== 'track' && !nodes.has(x.id))
  )
  const ids = new Set(channels.map((c) => c.id))
  // Preserve dependencies of locked channels and tracks added after capture.
  for (const c of channels)
    for (const id of [c.output, ...c.sends.map((x) => x.target)])
      if (id && !ids.has(id) && nodes.has(id)) {
        channels.push(nodes.get(id)!)
        ids.add(id)
      }
  channels.sort((a, b) => Number(a.type === 'master') - Number(b.type === 'master'))
  return {
    ...s.data,
    channels,
    groups: s.data.groups
      .map((g) => ({ ...g, members: g.members.filter((id) => ids.has(id)) }))
      .filter((g) => g.members.length),
    sidechains: s.data.sidechains.filter((v) => ids.has(v.source) && ids.has(v.target))
  }
}
type Change = { id: string; name: string; before: string; after: string }
const different = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b)
export function createMixerPlan(
  b: Board,
  after: Board,
  sequenceId: string,
  sourceRevision: number,
  presetId: string
) {
  const old = new Map(b.channels.map((x) => [x.id, x]))
  const changed = after.channels.filter((c) => different(old.get(c.id), c))
  const diff = (fn: (c: Channel) => unknown): Change[] =>
    changed.flatMap((x) => {
      const prev = old.get(x.id),
        a = prev ? fn(prev) : null,
        v = fn(x)
      return different(a, v)
        ? [{ id: x.id, name: x.name, before: JSON.stringify(a), after: JSON.stringify(v) }]
        : []
    })
  compile(board.parse(after))
  return {
    schemaVersion: 1 as const,
    planId: crypto.randomUUID(),
    sequenceId,
    sourceRevision,
    presetId,
    after,
    targetChannelIds: changed.filter((x) => x.type === 'track').map((x) => x.id),
    targetBusIds: changed.filter((x) => x.type !== 'track').map((x) => x.id),
    gainChanges: diff((c) => [c.inputGainDb, c.faderDb]),
    panChanges: diff((c) => [c.pan, c.balance, c.width]),
    routingChanges: [
      ...diff((c) => c.output),
      ...b.channels
        .filter((c) => !after.channels.some((x) => x.id === c.id))
        .map((c) => ({ id: c.id, name: c.name, before: String(c.output), after: '−' }))
    ],
    sendChanges: diff((c) => c.sends),
    effectChanges: diff((c) => c.inserts),
    automationChanges: diff((c) => c.lanes),
    warnings: b.channels.filter((c) => c.locked).map((c) => c.name),
    conflicts: changed
      .filter((x) => x.lanes.length || old.get(x.id)?.lanes.length || x.automation?.length)
      .map((c) => c.name),
    validationResult: true
  }
}
export type MixerPlan = ReturnType<typeof createMixerPlan>
export function validateMixerPlan(p: MixerPlan, b: Board, seq: string, revision: number) {
  if (p.sourceRevision !== revision || p.sequenceId !== seq) throw Error('stale')
  const g = compile(board.parse(p.after))
  tailSamples(g, 48000)
  for (const c of b.channels) {
    const x = g.nodes.get(c.id)
    if (c.type === 'track' && x?.type !== 'track') throw Error('missing')
    if (c.locked && different(x, board.parse({ ...b, channels: [c] }).channels[0])) throw Error('locked')
  }
  if (
    p.after.channels.filter((c) => c.type === 'track').length !==
    b.channels.filter((c) => c.type === 'track').length
  )
    throw Error('missing')
  return p.after
}
export const previewMixerPlan = validateMixerPlan,
  applyMixerPlan = validateMixerPlan
export const cancelMixerPlan = () => null
export const regenerateMixerPlan = createMixerPlan
export const serializeMixerPlan = (p: MixerPlan) => JSON.stringify(p)
export function linked(b: Board, id: string, key: Group['links'][number], value: number | boolean): Board {
  const ids = new Set([id])
  for (const i of ids)
    for (const group of b.groups)
      if (!group.suspended && group.links.includes(key) && group.members.includes(i))
        for (const x of group.members) ids.add(x)
  const src = b.channels.find((x) => x.id === id)!
  if (src.locked) return b
  const list = b.channels.filter(
    (c) => ids.has(c.id) && !c.locked && !(c.type === 'master' && key === 'solo')
  )
  let delta = 0
  if (key === 'pan' || key === 'faderDb') {
    const max = key === 'pan' ? 100 : 24,
      min = key === 'pan' ? -100 : -120
    delta = Math.max(
      min - Math.min(...list.map((c) => c[key])),
      Math.min(max - Math.max(...list.map((c) => c[key])), Number(value) - src[key])
    )
  }
  return {
    ...b,
    channels: b.channels.map((c) =>
      !list.includes(c) ? c : { ...c, [key]: typeof value === 'boolean' ? value : Number(c[key]) + delta }
    )
  }
}
