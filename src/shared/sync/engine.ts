import { active, contentLength, projectSchema, sequenceSettings, type Project } from '../project'
import { checkLinks } from '../transitions/timing'
import { digest } from '../duck/model'
import { revision as speechRevision } from '../speech/transcript'
import {
  stable,
  settings,
  all,
  type Config,
  type Scope,
  type Plan,
  type Issue,
  type Scene,
  type State,
  type Log
} from './model'
import { split } from './timing'
import { Draft, revision, overlap, endOf } from './draft'
import { visual } from './visual'
import { graphics, transitions } from './events'
import { music, effects, duck } from './audio'
import { subtitles } from './subtitles'
export type Input = { p: Project; config: Config; scope?: Scope; offline?: string[]; saved?: State['saved'] }
export function analyze(p: Project, c: Config) {
  const issues: Issue[] = []
  const log: Log = (code, at, detail = '', level = 'warning', scene) =>
    issues.push({ code, at, detail, level, scene })
  return { ...split(p, settings.parse(c), log), issues }
}
export function selected(scope: Scope, scenes: Scene[], old: Scene[]) {
  const ids = new Set(scope.ids),
    omit = new Set(scope.exclude),
    first = scenes.findIndex((x) => ids.has(x.id))
  const target = new Set<string>()
  for (const [i, s] of scenes.entries()) {
    if (omit.has(s.id)) continue
    if (
      scope.mode === 'all' ||
      scope.mode === 'preserve' ||
      (scope.mode === 'selected' && ids.has(s.id)) ||
      (scope.mode === 'range' && scope.range && overlap(...scope.range, s.start, s.end)) ||
      (scope.mode === 'ripple' && first >= 0 && i >= first)
    )
      target.add(s.id)
  }
  if (scope.mode === 'all' || scope.mode === 'preserve')
    for (const s of old) if (!omit.has(s.id)) target.add(s.id)
  if (['all', 'preserve', 'ripple'].includes(scope.mode) && !omit.size) target.add('global')
  return target
}
export function build({ p, config, scope = all, offline = [], saved }: Input): Plan {
  const tick = performance.now(),
    before = active(p),
    prior = before.sync,
    stored = settings.parse(config),
    c: Config = scope.only
      ? {
          ...stored,
          visual: false,
          markers: false,
          narrative: undefined,
          subtitle: scope.only === 'subtitle' ? stored.subtitle : 'off',
          motion: scope.only === 'motion' && stored.motion,
          effects: false,
          music: scope.only === 'music' && stored.music,
          duck: scope.only === 'music' && stored.duck,
          beatMarkers: scope.only === 'music' && stored.beatMarkers
        }
      : stored,
    key = revision(p),
    created = new Date().toISOString()
  const { blocks, total, beats, issues, goal, original } = analyze(p, stored)
  const log: Log = (code, at, detail = '', level = 'warning', scene) =>
    issues.push({ code, at, detail, level, scene })
  const old = prior?.scenes ?? [],
    byId = new Map(old.map((x) => [x.id, x]))
  const target = selected(
    scope,
    blocks.map((b) => b.scene),
    old
  )
  const ownedMarkers = new Set(prior?.owned.filter((a) => a.kind === 'marker').map((a) => a.id))
  const fixed = [...c.pins, ...before.markers.filter((m) => !ownedMarkers.has(m.id)).map((m) => m.frame)]
  const scenes: Scene[] = []
  if (scope.only === 'music' && !target.has('global')) log('range', 0, 'A2', 'critical')
  if (
    scope.only &&
    stored.narrative &&
    !before.tracks.some((t) => t.id === stored.narrationTrack && t.clips.length)
  )
    log('audio', 0, stored.narrationTrack, 'critical')
  if (scope.mode === 'preserve' && total !== (prior?.duration ?? original))
    log('target', 0, String(total - (prior?.duration ?? original)), 'critical')
  if (!blocks.some((x) => target.has(x.scene.id))) log('range', 0, '', 'critical')
  const sequence = structuredClone(before),
    out = { ...p, sequences: p.sequences.map((x) => (x === before ? sequence : x)) }
  const d = new Draft(out, c, new Set(offline), log, target, scope.mode === 'all')
  for (const b of blocks) {
    const s = b.scene,
      prev = byId.get(s.id)
    if (prev && ((prev.locked && b.link?.locked !== false) || s.locked)) {
      if (prev.start !== s.start || prev.end !== s.end || prev.revision !== s.revision)
        log('locked', prev.start, s.id, 'critical', s.id)
      target.delete(s.id)
    }
    if (s.start < 0 || s.end <= s.start || s.end > total) log('range', s.start, s.id, 'critical', s.id)
    if (prev && target.has(s.id)) {
      for (const n of fixed)
        if (
          (prev.start < n && s.start >= n) ||
          (prev.start >= n && s.start < n) ||
          (prev.end <= n && s.end > n) ||
          (prev.end >= n && s.end < n)
        )
          log('pin', n, s.id, 'critical', s.id)
    }
    if (!target.has(s.id) && prev) {
      b.scene = { ...prev, locked: s.locked || prev.locked }
      scenes.push(b.scene)
    } else if (target.has(s.id)) scenes.push(s)
  }
  for (const x of old) if (!target.has(x.id) && !scenes.some((a) => a.id === x.id)) scenes.push(x)
  for (const a of old)
    if (a.locked && target.has(a.id) && !blocks.some((b) => b.scene.id === a.id))
      log('locked', a.start, a.id, 'critical', a.id)
  scenes.sort((a, b) => a.start - b.start)
  for (let i = 1; i < scenes.length; i++)
    if (scenes[i].start < scenes[i - 1].end) log('overlap', scenes[i].start, scenes[i].id, 'critical')
  d.remove(scope.only)
  if (c.narrative && !sequence.tracks.some((t) => t.id === c.narrationTrack && t.clips.length)) {
    const m = d.assets.get(c.narrative),
      length = m?.metadata.duration
    if (m?.type === 'audio' && length) {
      const frames = Math.ceil(length * d.fps)
      if (frames > total) log('target', total, String(frames - total), 'critical')
      else
        d.put(
          {
            id: stable(sequence.id, 'voice'),
            name: m.name,
            trackId: c.narrationTrack,
            assetId: m.id,
            type: 'audio',
            startFrame: 0,
            durationFrames: frames,
            sourceInFrame: 0,
            sourceOutFrame: frames,
            sourceSeconds: { start: 0, end: length },
            enabled: true,
            transform: { ...initialTransform },
            effects: [],
            keyframes: [],
            audio: { muted: false, gainDb: 0, pan: 0 }
          },
          undefined,
          'InsertVoice'
        )
    } else log('audio', 0, '', 'critical')
  }
  for (const b of blocks) {
    const s = b.scene
    if (!target.has(s.id)) continue
    if (c.visual && c.master !== 'video') visual(d, b)
    else
      s.visual = sequence.tracks
        .filter((x) => x.kind === 'video' && x.id !== 'V4')
        .flatMap((x) =>
          x.clips.filter((a) => overlap(a.startFrame, endOf(a), s.start, s.end)).map((a) => a.id)
        )
    if (c.markers) d.marker(s.id, s.start, b.link?.label || b.lines[0].display || s.type, 'scene')
  }
  const events = blocks.flatMap((b) => graphics(d, b, beats))
  if (c.visual && c.master !== 'video') transitions(d, blocks, events)
  subtitles(d, blocks, total)
  music(d, total, blocks)
  effects(d, events, total)
  if (c.beatMarkers && target.has('global'))
    for (const beat of beats.filter((x) => x.strong)) d.marker('global', beat.at, '♩', 'beat')
  for (const x of sequence.tracks) {
    const changed = x.clips.some((a) => a.metadata?.sync && target.has(a.metadata.sync))
    if (changed) x.clips.sort((a, b) => a.startFrame - b.startFrame)
    for (const clip of x.clips)
      if (clip.assetId && d.offline.has(clip.assetId)) log('offline', clip.startFrame, clip.name, 'critical')
  }
  // Replacing a scene removes and reinserts its marker. Keep existing slots stable:
  // marker order participates in the approved ducking revision.
  if (prior && sequence.markers.length) {
    const slots = new Map(before.markers.map((m, i) => [m.id, i]))
    sequence.markers.sort((a, b) => (slots.get(a.id) ?? slots.size) - (slots.get(b.id) ?? slots.size))
  }
  duck(d, blocks, total)
  if (sequence.transitions?.length && !checkLinks(out)) log('transition', 0, '', 'critical')
  for (const x of d.old.values())
    if (!sequence.tracks.find((t) => t.id === x.trackId)?.clips.some((a) => a.id === x.id))
      d.ops.push({
        id: x.id,
        type: 'RemoveGenerated',
        scene: x.metadata?.sync ?? 'global',
        track: x.trackId,
        at: x.startFrame,
        length: x.durationFrames
      })
  const oldItems = new Map(prior?.owned.map((x) => [x.id, x]))
  const items = new Map(d.owned.map((x) => [x.id, x]))
  d.ops = d.ops.filter((o) => !oldItems.has(o.id) || oldItems.get(o.id)?.hash !== items.get(o.id)?.hash)
  if (prior)
    for (const item of prior.owned) {
      if (items.has(item.id) || item.kind === 'clip') continue
      d.ops.push({
        id: item.id,
        type: 'RemoveGenerated',
        scene: item.scene,
        track: item.kind,
        at: byId.get(item.scene)?.start ?? 0,
        length: 0
      })
    }
  for (const b of scenes) {
    if (!target.has(b.id)) continue
    const old = byId.get(b.id)
    if (old)
      for (const kind of ['effects', 'subtitles', 'animations'] as const) {
        const keep = old[kind].filter((id) => items.has(id) && !b[kind].includes(id))
        b[kind].push(...keep)
      }
  }
  const v1 = sequence.tracks.find((t) => t.id === 'V1')
  let cursor = 0,
    uncovered = 0
  const usage = new Set<string>()
  for (const a of [...(v1?.clips ?? [])].sort((a, b) => a.startFrame - b.startFrame)) {
    if (!a.enabled) continue
    if (a.startFrame > cursor) uncovered += Math.max(0, Math.min(a.startFrame, total) - cursor)
    if (a.startFrame > cursor && !d.missing) log('gap', cursor, String(a.startFrame - cursor))
    if (a.assetId) {
      if (usage.has(a.assetId)) log('reuse', a.startFrame, a.name, 'info')
      usage.add(a.assetId)
    }
    cursor = Math.max(cursor, endOf(a))
  }
  if (cursor < total && !d.missing) log('gap', cursor, String(total - cursor))
  d.missing = uncovered + Math.max(0, total - cursor)
  const end = contentLength(sequence)
  if (end > total + 1)
    log('target', total, String(end - total), c.master === 'fixed' ? 'critical' : 'warning')
  for (const t of sequence.tracks)
    if (t.kind === 'audio' && t.clips.some((x) => x.type === 'audio' && x.audio.gainDb + (t.volume ?? 0) > 0))
      log('level', 0, t.id)
  if (
    c.duck &&
    prior &&
    !target.has('global') &&
    sequence.autoMix &&
    blocks.some((x) => x.scene.revision !== byId.get(x.scene.id)?.revision)
  )
    log('duck', 0, 'A2')
  if (end < total - 1) log('target', end, String(end - total), c.master === 'fixed' ? 'critical' : 'warning')
  const tx = sequence.transcript
  if (tx && tx.source.kind === 'narration' && tx.sourceRevision === speechRevision(p, tx.source))
    tx.sourceRevision = speechRevision(out, tx.source)
  const id = stable(key, stored, scope, saved ?? prior?.saved ?? [])
  sequence.sync = {
    v: 1,
    id,
    config: stored,
    saved: saved ?? prior?.saved ?? [],
    scenes,
    owned: d.owned,
    duration: total,
    applied: created
  }
  const result = projectSchema.parse(out)
  const seal = digest([revision(result), issues])
  return {
    id,
    projectId: p.id,
    sequenceId: before.id,
    revision: key,
    created,
    old: original,
    target: goal || total,
    end,
    scenes,
    issues,
    ops: d.ops,
    result,
    seal,
    missing: d.missing,
    elapsed: performance.now() - tick
  }
}
import { initialTransform } from '../project'
export function apply(p: Project, plan: Plan, offline: string[] = []) {
  if (
    p.id !== plan.projectId ||
    active(p).id !== plan.sequenceId ||
    active(p).sync?.id === plan.id ||
    plan.revision !== revision(p) ||
    plan.seal !== digest([revision(plan.result), plan.issues])
  )
    throw Error('stale')
  if (plan.issues.some((x) => x.level === 'critical')) throw Error('conflict')
  const s = active(plan.result)
  if (s.tracks.some((t) => t.clips.some((c) => c.assetId && offline.includes(c.assetId))))
    throw Error('offline')
  const current = active(p)
  const next = { ...p, sequences: p.sequences.map((t) => (t === current ? s : t)) }
  if (digest(sequenceSettings(next)) !== digest(sequenceSettings(p))) throw Error('stale')
  projectSchema.parse(next)
  return next
}
