import {
  active,
  contentLength,
  sequenceSettings,
  type Project,
  type TimelineTrack,
  type MediaAsset
} from '../project'
import { roleOf, type Clip, type Role } from '../audio/model'
import { bounds } from '../audio/clock'
import { allowedOverlap, setFade } from '../audio/edit'
import { boardFor, writeBoard, createBus } from '../mixer/board'
import { seconds, stamp, nameOf, type Item } from './model'
import { random } from './generator'
import { events, eventKey, sceneText, recommend, type Context } from './recommend'
import { warnings } from './credits'
import { audioClip, bridge, fit, type Fit, type AmbientLayer } from './loops'
export const targets = ['Sequence', 'Video', 'Audio', 'Narration', 'Captions', 'Markers', 'Custom'] as const
export const operations = [
  'Insert',
  'Append',
  'New track',
  'Replace',
  'Fit',
  'Music',
  'Effects',
  'Ambient',
  'All'
] as const
export const layer: AmbientLayer = { gain: -25, width: 100, pan: 0, offset: 0, random: false }
export const defaults = {
  ...layer,
  gain: -16,
  style: 'Documentary',
  mood: '',
  description: '',
  energy: 40,
  bpm: 0,
  duration: 0,
  fadeIn: 0.45,
  fadeOut: 1.2,
  cross: 0.4,
  pitch: true,
  speedLimit: 10,
  from: 0,
  to: 0,
  repeat: 0,
  at: 0,
  track: '',
  start: 0,
  length: 60,
  scene: true,
  minMusic: 15,
  maxChanges: 10,
  effects: -12,
  intensity: 1,
  minimumGap: 3,
  perMinute: 5,
  simultaneous: 1,
  density: 0.4,
  avoid: true,
  seed: 24,
  exclude: [] as string[],
  layers: [layer],
  pre: 0,
  post: 0,
  bus: false,
  selection: [] as string[],
  region: undefined as [number, number] | undefined,
  role: '',
  operation: 'Insert',
  strategy: 'Crossfade',
  target: 'Sequence'
}
export type Options = Omit<typeof defaults, 'operation' | 'target' | 'role' | 'strategy'> &
  Context &
  Fit & { operation: (typeof operations)[number]; target: (typeof targets)[number]; role: Role | '' }
export const initialPlan: Options = {
  ...defaults,
  role: '',
  operation: 'Insert',
  strategy: 'Crossfade',
  target: 'Sequence'
}
export function targetRange(p: Project, o: Options) {
  const s = active(p),
    r = sequenceSettings(p).frameRate,
    fps = r.num / r.den
  let times: number[] = []
  switch (o.target) {
    case 'Custom':
      return [o.start, o.start + o.length]
    case 'Sequence':
      return [0, contentLength(s) / fps]
    case 'Audio':
    case 'Narration': {
      if (o.target === 'Audio' && o.region) return o.region
      const k = sequenceSettings(p)
      let start = Infinity,
        end = 0
      for (const t of s.tracks)
        for (const c of t.clips)
          if (
            c.type === 'audio' &&
            (o.target === 'Narration' ? roleOf(t) === 'narration' : o.selection.includes(c.id))
          ) {
            const interval = bounds(c, k)
            start = Math.min(start, interval.start)
            end = Math.max(end, interval.end)
          }
      if (end <= start) throw Error('range')
      return [start / k.sampleRate, end / k.sampleRate]
    }
    case 'Markers':
      times = s.markers.map((m) => m.frame)
      break
    case 'Captions':
      times = s.captions?.tracks.flatMap((t) => t.cues.flatMap((c) => [c.startFrame, c.endFrame])) ?? []
      break
    default:
      for (const t of s.tracks)
        for (const c of t.clips)
          if (o.selection.includes(c.id) && t.kind === 'video' && c.type !== 'text')
            times.push(c.startFrame, c.startFrame + c.durationFrames)
  }
  if (!times.length) throw Error('range')
  return [Math.min(...times) / fps, Math.max(...times) / fps]
}
export const itemRole = (a: Item): Role =>
  a.note.kind === 'Music'
    ? 'music'
    : a.note.kind === 'Ambience'
      ? 'ambience'
      : a.note.kind === 'Voice'
        ? 'voiceOver'
        : 'soundEffects'
const buses: Partial<Record<Role, string>> = {
  music: 'Music Bus',
  soundEffects: 'SFX Bus',
  ambience: 'Ambient Bus'
}
export type AudioPlacementPlan = ReturnType<typeof createAudioPlacementPlan>
export function createAudioPlacementPlan(p: Project, revision: number, items: Item[], o: Options) {
  const s = active(p),
    k = sequenceSettings(p),
    hz = k.sampleRate,
    at = (x: number) => Math.round(x * hz),
    fps = k.frameRate.num / k.frameRate.den,
    rng = random(o.seed)
  const index = new Map(items.map((a) => [a.id, a])),
    tracks = s.tracks.map((t) => ({ ...t, clips: [...t.clips] })),
    placed = new Map<Role, Clip[]>(),
    conflicts: string[] = [],
    affected = new Set<string>(),
    used = new Set<string>()
  const unmeasured = new Set<string>()
  const routes = new Map<string, string>()
  const auto = ['Music', 'Effects', 'Ambient', 'All'].includes(o.operation)
  function lane(role: Role, n = 0, id = '', fresh = false) {
    const candidates = tracks.filter((t) => t.kind === 'audio' && roleOf(t) === role)
    let t = id ? tracks.find((t) => t.id === id) : fresh ? undefined : candidates[n]
    if (!t && !id) {
      t = {
        id: crypto.randomUUID(),
        role,
        name: role + ' ' + (candidates.length + 1),
        kind: 'audio',
        visible: true,
        locked: false,
        muted: false,
        solo: false,
        clips: []
      }
      tracks.push(t)
    }
    if (!t || t.kind !== 'audio' || t.locked) throw Error('locked')
    return t
  }
  function put(t: TimelineTrack, clips: Clip[]) {
    if (!clips.length) return
    const mix = [...t.clips, ...clips].sort(
      (a, b) =>
        a.startFrame - b.startFrame ||
        (a.type === 'audio' && b.type === 'audio' ? bounds(a, k).start - bounds(b, k).start : 0)
    )
    for (let i = 1; i < mix.length; i++) {
      const a = mix[i - 1],
        b = mix[i]
      if (a.type !== 'audio' || b.type !== 'audio' || !allowedOverlap(a, b, k)) throw Error('collision')
    }
    t.clips = mix
    affected.add(t.id)
    const role = roleOf(t)
    placed.set(role, [...(placed.get(role) ?? []), ...clips])
    for (const c of clips) used.add(c.metadata!.library)
  }
  if (!auto) {
    const a = items[0]
    if (!a || a.offline || !seconds(a)) throw Error('offline')
    const role = o.role || itemRole(a),
      old =
        o.operation === 'Replace'
          ? tracks.find((t) => t.kind === 'audio' && t.clips.some((c) => o.selection.includes(c.id)))
          : undefined
    const t = lane(role, 0, old?.id ?? o.track, o.operation === 'New track')
    let start = at(o.at)
    if (o.operation === 'Replace') {
      const c = old?.clips.find((c) => o.selection.includes(c.id))
      if (
        !c ||
        c.type !== 'audio' ||
        c.linkedGroupId ||
        c.audio.edit?.locked ||
        c.audio.edit?.crossIn ||
        c.audio.edit?.crossOut ||
        c.audio.edit?.group
      )
        throw Error('locked')
      start = bounds(c, k).start
      t.clips = t.clips.filter((x) => c.id !== x.id)
    }
    if (o.operation === 'Append')
      start = t.clips.reduce((v, c) => (c.type === 'audio' ? Math.max(v, bounds(c, k).end) : v), 0)
    const [first, last] =
      o.operation === 'Fit' ? targetRange(p, o) : [start / hz, start / hz + (o.to || seconds(a)) - o.from]
    const settings: Fit =
      o.operation === 'Fit' ? o : { ...o, strategy: 'Trim', repeat: 0, fadeIn: 0, fadeOut: 0 }
    put(t, fit(k, a, t.id, at(first), at(last), settings, rng, 'Manual'))
  } else {
    const [first, last] = targetRange(p, o)
    if (last <= first) throw Error('range')
    const cue = [
      ...s.markers.map((m) => m.frame / fps),
      ...(s.audioMarkers ?? [])
        .filter((m) => m.kind !== 'beat' && m.scope === 'sequence')
        .map((m) => m.sample / m.hz)
    ]
    if (!cue.some((t) => t > first && t < last)) {
      const video = s.tracks.filter((t) => t.kind === 'video' && t.enabled !== false && t.visible)
      const titles = video.flatMap((t) => t.clips.filter((c) => c.type === 'text' && c.enabled))
      if (titles.length) cue.push(...titles.map((c) => c.startFrame / fps))
      else for (const c of video.at(-1)?.clips ?? []) if (c.enabled) cue.push(c.startFrame / fps)
      let head = 0
      for (const part of p.scriptScenes) {
        cue.push(head)
        head += part.durationFrames / fps
      }
    }
    cue.sort((a, b) => a - b)
    const chosen = new Map<number, Set<string>>()
    function beds(music: boolean, i: number, l: AmbientLayer) {
      const role = music ? 'music' : 'ambience',
        kind = music ? 'Music' : 'Ambience'
      const cuts = [first],
        gap = music ? o.minMusic : 1
      if (o.scene || o.strategy === 'Combine')
        for (const sec of cue)
          if (sec >= cuts.at(-1)! + gap && sec <= last - gap && (!music || cuts.length <= o.maxChanges))
            cuts.push(sec)
      if (o.strategy === 'Combine' && cuts.length === 1 && music && last - first >= 2 * gap && o.maxChanges)
        cuts.push((first + last) / 2)
      cuts.push(last)
      const rows: { a: Item; start: number; end: number }[] = []
      for (const [j, start] of cuts.slice(0, -1).entries()) {
        const end = cuts[j + 1],
          description = sceneText(p, start, end) + ' ' + o.description
        const best = recommend(
          items,
          kind,
          { ...o, duration: end - start, description },
          o.avoid && rows.length ? [rows.at(-1)!.a.id] : []
        )
        const onScene = chosen.get(start) ?? new Set<string>()
        const a = best.find((v) => (!l.sourceId || v.item.id === l.sourceId) && !onScene.has(v.item.id))?.item
        if (a && !music) {
          onScene.add(a.id)
          chosen.set(start, onScene)
        }
        if (!a) {
          conflicts.push(kind + ' · missing')
          return
        }
        const prev = rows.at(-1)
        if (prev?.a.id === a.id) prev.end = end
        else rows.push({ a, start, end })
      }
      const t = lane(role, i),
        clips: Clip[] = []
      if (!music && l.outputId) {
        if (t.clips.length || (t.strip?.output && t.strip.output !== 'MASTER')) throw Error('protected')
        routes.set(t.id, l.outputId)
      }
      for (const [j, row] of rows.entries()) {
        const margin = Math.min(o.cross, (row.end - row.start) / 5, seconds(row.a) / 5)
        const start =
          row.start -
          (j ? Math.min(margin / 2 + (music ? 0 : o.pre), (row.start - rows[j - 1].start) / 4) : 0)
        const end =
          row.end +
          (j < rows.length - 1
            ? Math.min(margin / 2 + (music ? 0 : o.post), (rows[j + 1].end - row.end) / 4)
            : 0)
        const settings: Fit = {
          ...o,
          ...l,
          from: l.loop?.[0] ?? 0,
          to: l.loop?.[1] ?? 0,
          repeat: 0,
          strategy: music ? o.strategy : 'Crossfade'
        }
        if (l.loop && (l.loop[1] <= l.loop[0] || l.loop[1] > seconds(row.a))) throw Error('range')
        let part = fit(k, row.a, t.id, at(start), at(end), settings, rng, kind)
        if (bounds(part.at(-1)!, k).end < at(end)) conflicts.push(nameOf(row.a) + ' · short source')
        const tail = part.at(-1)!
        if (part.length > 1 && bounds(tail, k).length < at(margin + o.post + o.pre + settings.cross)) {
          // Move the last seam away from a scene boundary with a very short tail.
          const before = part[part.length - 2],
            split = Math.floor((bounds(before, k).start + at(end)) / 2)
          const ending = fit(
            k,
            row.a,
            t.id,
            split,
            at(end),
            { ...settings, random: false, offset: 0 },
            rng,
            kind
          )
          if (ending.length === 1 && settings.strategy === 'Crossfade') {
            const take = bounds(before, k).start,
              head = fit(
                k,
                row.a,
                t.id,
                take,
                split + Math.min(at(settings.cross), Math.floor((split - take) / 4)),
                { ...settings, random: false, offset: 0 },
                rng,
                kind
              )
            if (head.length === 1) {
              const prefix = part.slice(0, -2)
              for (const v of [...head, ...ending]) bridge(prefix, v, k)
              part = prefix
            }
          }
        }
        for (const clip of part) bridge(clips, clip, k)
      }
      put(t, clips)
    }
    if (['Music', 'All'].includes(o.operation)) beds(true, 0, o)
    if (['Ambient', 'All'].includes(o.operation)) o.layers.forEach((l, i) => beds(false, i, l))
    if (['Effects', 'All'].includes(o.operation)) {
      const slots: Clip[][] = [],
        times: number[] = [],
        previous: string[] = []
      for (const event of events(p, last)) {
        if (
          event.at < first ||
          event.at >= last ||
          o.exclude.includes(event.tag) ||
          o.exclude.includes(eventKey(event)) ||
          rng() > o.density ||
          event.at - (times.at(-1) ?? -Infinity) < o.minimumGap ||
          times.filter((t) => t > event.at - 60).length >= o.perMinute
        )
          continue
        const options = recommend(
          items,
          'Sound Effects',
          { ...o, description: event.search, style: '', duration: 0 },
          o.avoid ? previous.slice(-3) : []
        )
        if (!options.length) {
          conflicts.push('Sound Effects · missing')
          break
        }
        const a = options[0].item,
          source = at(seconds(a)),
          peak = at(a.thumbnail?.peakTime ?? a.summary?.peakTime ?? 0)
        if (!a.thumbnail && !a.summary) unmeasured.add(a.id)
        const start = Math.max(at(first), at(event.at) - peak),
          len = Math.min(at(last) - start, source)
        if (len <= 0) continue
        for (let n = 0; n < o.simultaneous; n++) {
          const t = lane('soundEffects', n),
            queue = (slots[n] ??= [])
          if (
            [...t.clips, ...queue].some(
              (c) => c.type === 'audio' && bounds(c, k).start < start + len && bounds(c, k).end > start
            )
          )
            continue
          const gain = Math.max(
            -100,
            Math.min(12, o.effects + 20 * Math.log10(Math.max(o.intensity, 0.000001)))
          )
          let c = audioClip(k, a, t.id, start, len, 0, { ...layer, gain }, event.tag)
          c.metadata!.anchor = String(at(event.at))
          if (len < source) c = setFade(c, k, 'out', Math.min(at(0.02), len))
          queue.push(c)
          previous.push(a.id)
          times.push(event.at)
          break
        }
      }
      slots.forEach((v, n) => put(lane('soundEffects', n), v))
    }
  }
  let seq = { ...s, tracks: tracks.filter((t) => s.tracks.some((x) => x.id === t.id) || t.clips.length) }
  const groups = boardFor(seq)
  let board = groups
  for (const [role, label] of Object.entries(buses)) {
    const ids = tracks
      .filter(
        (t) =>
          affected.has(t.id) &&
          !routes.has(t.id) &&
          roleOf(t) === role &&
          !s.tracks.find((x) => x.id === t.id)?.clips.length &&
          groups.channels.find((c) => c.id === t.id)?.output === 'MASTER'
      )
      .map((t) => t.id)
    if (!ids.length) continue
    const bus = board.channels.find((c) => c.type === 'bus' && c.name === label)
    if (bus && !bus.locked)
      board = {
        ...board,
        channels: board.channels.map((c) => (ids.includes(c.id) ? { ...c, output: bus.id } : c))
      }
    else if (o.bus && !bus) board = createBus(board, label!, 'bus', ids)
  }
  if (routes.size) {
    for (const output of routes.values())
      if (
        !board.channels.some(
          (c) => c.id === output && ['bus', 'submix', 'master'].includes(c.type) && !c.locked
        )
      )
        throw Error('locked')
    board = {
      ...board,
      channels: board.channels.map((c) => (routes.has(c.id) ? { ...c, output: routes.get(c.id)! } : c))
    }
  }
  if (board !== groups) seq = writeBoard(seq, board)
  const all = Array.from(placed.values()).flat(),
    assets = Array.from(used, (id) => index.get(id)!)
  const next = { ...p, sequences: p.sequences.map((v) => (s === v ? seq : v)) }
  return {
    planId: crypto.randomUUID(),
    schemaVersion: 1 as const,
    sequenceId: s.id,
    sourceRevision: revision,
    contentStyle: o.style,
    targetTrackIds: [...affected],
    selectedAssets: [...used],
    unmeasured: [...unmeasured],
    musicPlacements: placed.get('music') ?? [],
    soundEffectPlacements: placed.get('soundEffects') ?? [],
    ambientPlacements: placed.get('ambience') ?? [],
    loopRegions: all.map((c) => c.sourceSeconds),
    fadeSettings: all.map((c) => [c.audio.fadeIn, c.audio.fadeOut]),
    gainSettings: all.map((c) => c.audio.gainDb),
    routingSettings: board.channels.filter((c) => affected.has(c.id)).map((c) => [c.id, c.output]),
    licenseWarnings: assets.flatMap((a) => warnings(a.note.rights).map((w) => nameOf(a) + ' · ' + w)),
    conflicts,
    validationResult: !!all.length,
    options: o,
    clips: all,
    next,
    cancelled: false
  }
}
export function validateAudioPlacementPlan(plan: AudioPlacementPlan, p: Project, rev: number) {
  return (
    !plan.cancelled &&
    plan.sourceRevision === rev &&
    active(p).id === plan.sequenceId &&
    p.id === plan.next.id &&
    plan.validationResult
  )
}
export function applyAudioPlacementPlan(
  plan: AudioPlacementPlan,
  p: Project,
  rev: number,
  links: { id: string; asset: MediaAsset }[]
) {
  if (!validateAudioPlacementPlan(plan, p, rev)) throw Error('stale')
  const assets = new Map(p.mediaAssets.map((a) => [a.id, a])),
    map = new Map(links.map((a) => [a.id, a.asset]))
  for (const id of plan.selectedAssets) {
    const a = map.get(id)
    if (!a || a.type !== 'audio') throw Error('offline')
    const original = assets.get(a.id)
    if (!original) assets.set(a.id, a)
    else if (!id.startsWith('p/') && !original.audioLibrary?.projectOverride)
      assets.set(a.id, { ...original, audioLibrary: a.audioLibrary })
  }
  const next = plan.next,
    s = active(next),
    ids = new Set(plan.clips.map((c) => c.id))
  return {
    ...next,
    mediaAssets: [...assets.values()],
    sequences: next.sequences.map((v) =>
      v !== s
        ? v
        : {
            ...s,
            tracks: s.tracks.map((t) => ({
              ...t,
              clips: t.clips.map((c) =>
                ids.has(c.id) ? { ...c, assetId: map.get(c.metadata!.library)!.id } : c
              )
            }))
          }
    )
  } as Project
}
export const previewAudioPlacementPlan = applyAudioPlacementPlan
export function cancelAudioPlacementPlan(plan: AudioPlacementPlan) {
  plan.cancelled = true
}
export function regenerateAudioPlacementPlan(
  plan: AudioPlacementPlan,
  p: Project,
  rev: number,
  items: Item[]
) {
  return createAudioPlacementPlan(p, rev, items, { ...plan.options, seed: plan.options.seed + 1 })
}
export function serializeAudioPlacementPlan(plan: AudioPlacementPlan) {
  return JSON.stringify({ ...plan, next: undefined })
}
export function projectLinks(items: Item[]) {
  return items.map((a) => ({ id: a.id, asset: { ...a.asset, audioLibrary: stamp(a) } }))
}
