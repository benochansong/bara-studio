import {
  active,
  sequenceSettings,
  projectSchema,
  newProject,
  type Project,
  type TimelineClip
} from '../../../shared/project'
import { revision } from '../../../shared/sync/draft'
import { apply } from '../../../shared/sync/engine'
import { digest } from '../../../shared/duck/model'
import { stable, kinds, type Plan, type Scene as SyncScene } from '../../../shared/sync/model'
import { template } from '../../../shared/titles/templates'
import { titleClip } from '../../../shared/titles/plan'
import { imageCamera } from '../../../shared/imageGen/motion'
import { preset } from '../../../shared/camera/presets'
import { cuts, place, keyOf } from '../../../shared/transitions/timing'
import { standard } from '../../../shared/transitions/registry'
import { frame, fps, seconds } from '../../../shared/subtitles/timing'
import { type Board, locked, distinct } from '../../../shared/storyboard/model'
import { type routes } from '../../../shared/storyboard/catalog'
import { review } from '../../../shared/storyboard/requirements'
import { validate } from '../../../shared/storyboard/validate'
import { createPlacementPlan } from '../timeline/placement'
export type Route = (typeof routes)[number]
type Options = {
  overlay?: boolean
  shots?: string[]
  mode: Route
  ids?: string[]
  exclude?: boolean
  graphics?: boolean
  offline?: string[]
}
const signature = (p: Project, offline: string[]) =>
  digest([revision(p), p.ai, offline, p.sequences.map((v) => v.id)])
function fork(p: Project, id: string, b: Board) {
  const s = active(p),
    seq = active(newProject()),
    n = s.tracks.find((t) => t.id === 'A1')
  seq.id = id
  seq.name = ('Storyboard · ' + b.title).slice(0, 240)
  seq.settings = sequenceSettings(p)
  if (n) seq.tracks = seq.tracks.map((v) => (v.id === 'A1' ? structuredClone(n) : v))
  for (const track of seq.tracks)
    for (const clip of track.clips) {
      clip.id = stable(id, clip.id)
      delete clip.linkedGroupId
    }
  seq.captions = structuredClone(s.captions)
  for (const track of seq.captions?.tracks ?? []) track.sequenceId = id
  return { ...p, activeSequenceId: id, sequences: [...p.sequences, seq] }
}
function stamp(c: TimelineClip) {
  return digest({ ...c, metadata: { ...c.metadata, boardSeal: undefined } })
}
export function bridge(
  p: Project,
  b: Board,
  { mode, ids, exclude, graphics, overlay = false, shots, offline = [] }: Options
) {
  const seed = signature(p, offline),
    report = review(p, b, offline),
    validation = validate(p, b, report)
  if (b.projectId !== p.id) throw Error('stale')
  const selected = b.scenes.filter((s) => (!ids || ids.includes(s.id)) && !(exclude && locked(b, s)))
  if (!selected.length) throw Error('empty')
  if (validation.issues.some((v) => v.level === 'Critical' || v.code === 'stale')) throw Error('stale')
  if (mode === 'Add Selection' && !ids?.length) throw Error('empty')
  if (digest(b.rate) !== digest(sequenceSettings(p).frameRate)) throw Error('timing')
  const id = stable(b.id, b.revision, mode, ids, graphics, overlay, shots),
    create = mode === 'New Sequence',
    markers = mode === 'Markers Only'
  if (create && p.sequences.some((s) => s.id === id)) throw Error('duplicate')
  const base = create ? fork(p, id, b) : p,
    seq = structuredClone(active(base)),
    result = { ...base, sequences: base.sequences.map((s) => (s.id === seq.id ? seq : s)) }
  const plan: Plan = {
    id,
    projectId: p.id,
    sequenceId: seq.id,
    revision: revision(base),
    created: new Date().toISOString(),
    old: 0,
    target: b.total,
    end: b.total,
    scenes: [],
    issues: [],
    ops: [],
    result,
    seal: '',
    missing: 0,
    elapsed: 0
  }
  const target = new Set(selected.map((v) => v.id)),
    lo = selected[0].start,
    hi = selected.at(-1)!.end,
    removed = new Set<string>(),
    existing = new Set(seq.markers.map((m) => m.id))
  if (mode === 'Update Linked' && selected.some((s) => !existing.has('sb-' + s.id))) throw Error('unlinked')
  const replacing = ['Replace Generated', 'Update Linked', 'Replace Range'].includes(mode)
  const inside = (id: string, start: number, end: number) =>
    mode === 'Replace Range'
      ? start >= lo && end <= hi
      : (mode === 'Replace Generated' && !ids && !exclude) || target.has(id)
  if (replacing) {
    for (const t of seq.tracks)
      t.clips = t.clips.filter((c) => {
        if (
          c.metadata?.storyboard !== b.id ||
          !inside(c.metadata.scene, c.startFrame, c.startFrame + c.durationFrames)
        )
          return true
        if (
          t.locked ||
          c.metadata.boardSeal !== stamp(c) ||
          b.scenes.some((s) => s.id === c.metadata?.scene && locked(b, s))
        )
          throw Error('locked')
        removed.add(c.id)
        return false
      })
    seq.transitions = seq.transitions?.filter((v) => !(removed.has(v.id) && v.id.startsWith('sb-')))
    seq.markers = seq.markers.filter(
      (m) =>
        !(
          m.id.startsWith('sb-') &&
          m.comment?.startsWith(b.id + '|') &&
          inside(m.id.slice(3), m.frame, m.frame + (m.durationFrames ?? 0))
        )
    )
  }
  const rate = fps(b.rate),
    clock = sequenceSettings(p)
  function add(c: TimelineClip, x: SyncScene, shot = '') {
    const t = seq.tracks.find((t) => t.id === c.trackId)
    if (!t || t.locked) throw Error('locked')
    if (
      t.clips.some(
        (v) =>
          v.id === c.id ||
          (v.startFrame < c.startFrame + c.durationFrames && v.startFrame + v.durationFrames > c.startFrame)
      )
    )
      throw Error('overlap')
    c.metadata = { storyboard: b.id, scene: x.id, shot }
    c.metadata.boardSeal = stamp(c)
    t.clips.push(c)
    plan.ops.push({
      id: c.id,
      scene: x.id,
      type: c.type,
      track: c.trackId,
      at: c.startFrame,
      length: c.durationFrames
    })
  }
  function media(asset: string, track: string, start: number, n: number, id: string) {
    const q = createPlacementPlan(result, {
      mode: 'normalMode',
      offline,
      media: [
        {
          payload: { kind: 'bara-media', projectId: p.id, assetIds: [asset] },
          start,
          seconds: seconds(n, b.rate),
          video: track.startsWith('V') ? track : 'V1',
          audio: track,
          mode: track.startsWith('V') ? 'videoOnly' : 'audioOnly'
        }
      ]
    })
    const c = q.placements[0]
    if (!c || c.durationFrames < n || (q.error && q.error !== 'clipOverlap')) throw Error(q.error ?? 'timing')
    c.id = id
    c.durationFrames = n
    c.sourceOutFrame = frame(seconds(n, b.rate), c.sourceRate ?? b.rate) || 1
    c.sourceSeconds = { start: 0, end: seconds(n, b.rate) }
    return c
  }
  const fades = new Map<number, { duration: number; id: string }>()
  for (const s of selected) {
    const key = overlay ? 'br-' + stable(s.id, shots) : 'sb-' + s.id
    if (seq.markers.some((v) => v.id === key)) throw Error('duplicate')
    const ls = s.parts.map(([v]) => report.map.get(v)!)
    const x: SyncScene = {
      id: s.id,
      start: s.start,
      end: s.end,
      type: kinds.find((k) => s.roles.some((v) => v === k)) ?? 'Explanation',
      lines: ls.map((v) => v.id),
      audio: distinct(ls.flatMap((v) => (v.clip ? [create ? stable(seq.id, v.clip) : v.clip] : []))),
      transcript: [],
      subtitles: ls.flatMap((v) => v.cues),
      visual: [],
      animations: [],
      effects: [],
      sources: distinct(ls.map((l) => l.source)),
      manual: s.manual,
      locked: s.locked,
      revision: b.sourceRevision
    }
    plan.scenes.push(x)
    const missing: string[] = []
    if (!markers)
      for (const v of report.byScene.get(s.id)!) {
        const { h, start, ready } = v
        if (shots && !shots.includes(h.id)) continue
        if (ready && h.review === 'Approved') {
          const record = p.ai?.stock?.links.find((r) => r.shot === h.id && r.media === h.asset)
          const c = media(
            h.asset,
            overlay ? 'V2' : 'V1',
            start,
            h.frames,
            (overlay ? 'br-' : 'sb-') + stable(seq.id, h.id)
          )
          if (record && c.type === 'video') {
            const length = seconds(h.frames, b.rate),
              end = record.start + length
            const item = p.ai?.stock?.records.find((x) => x.id === record.item && x.media === h.asset)
            if (!item || item.license.state !== 'Confirmed for Intended Use' || !item.license.checked)
              throw Error('license')
            if (record.end + 0.00001 < end || (v.selected?.metadata.duration ?? 0) + 0.00001 < end)
              throw Error('short')
            const setRange = (clip: TimelineClip) => {
              clip.sourceInFrame = frame(record.start, clip.sourceRate ?? b.rate)
              clip.sourceOutFrame = Math.max(clip.sourceInFrame + 1, frame(end, clip.sourceRate ?? b.rate))
              clip.sourceSeconds = { start: record.start, end }
            }
            setRange(c)
            if (record.audio !== 'Mute') {
              if (item.license.rights.sound !== 'Allowed' || !v.selected?.metadata.hasAudio)
                throw Error('audio')
              const audio = media(h.asset, 'A4', start, h.frames, 'stock-a-' + stable(seq.id, h.id))
              setRange(audio)
              if (audio.type !== 'audio') throw Error('audio')
              audio.audio.gainDb =
                record.audio === 'Volume' ? Math.max(-96, 20 * Math.log10(record.volume || 0.00001)) : 0
              audio.audio.muted = record.audio === 'Volume' && !record.volume
              add(audio, x, h.id)
              x.audio.push(audio.id)
              if (record.audio === 'Audio only') continue
            }
          }
          const cam = [
            'Slow Zoom In',
            'Slow Zoom Out',
            'Pan Left',
            'Pan Right',
            'Tilt Up',
            'Tilt Down',
            'Ken Burns'
          ].indexOf(h.motion)
          const generated = p.ai?.images?.results.find((r) => r.media === h.asset)
          if (generated && c.type === 'image')
            c.camera = imageCamera(
              h.motion,
              h.frames,
              clock,
              rate,
              stable(c.id, 'cam'),
              generated.frame,
              h.focus
            )
          else if (c.type === 'image' && cam >= 0 && h.frames >= 3)
            c.camera = preset(cam === 6 ? 10 : cam, h.frames, clock, rate, stable(c.id, 'cam'), 'subtle')
          add(c, x, h.id)
          x.visual.push(c.id)
          if (!overlay && h.transition === 'Cross Dissolve')
            fades.set(start, { duration: frame(h.fade, b.rate), id: h.id })
        } else {
          plan.missing += h.frames
          missing.push(start + '-' + v.end)
          plan.issues.push({ code: 'missing', level: 'warning', at: start, scene: s.id, detail: h.visual })
        }
        if (h.review === 'Approved' && h.audio) {
          const c = media(h.audio, 'A3', start, h.frames, 'sb-a-' + stable(seq.id, h.id))
          add(c, x)
          x.effects.push(c.id)
        }
        if (
          graphics &&
          h.review === 'Approved' &&
          ['Main Title', 'Chapter Title', 'Keyword Highlight', 'Source Citation'].includes(h.graphic) &&
          !v.plan.requiresSource
        ) {
          const citation = p.ai?.research?.studies
            .flatMap((st) => st.sources)
            .find((a) => v.sources.includes(a.id))
          const text =
            h.graphic === 'Source Citation'
              ? (citation?.title ?? p.ai?.stock?.records.find((r) => r.media === h.asset)?.creator)
              : h.graphic === 'Keyword Highlight'
                ? s.keywords[0]
                : s.title
          if (text) {
            const c = titleClip(
              template(1, text.slice(0, 120), rate),
              'V4',
              start,
              Math.min(h.frames, Math.round(rate * 3)),
              'sb-g-' + stable(seq.id, h.id)
            )
            add(c, x)
            x.animations.push(c.id)
          }
        }
      }
    seq.markers.push({
      id: key,
      name: s.title.slice(0, 200) || 'Scene',
      frame: s.start,
      durationFrames: s.end - s.start,
      comment: [b.id, missing.join(','), s.shots[0].visual].join('|').slice(0, 4000),
      color: missing.length ? '#F5B942' : '#4285FF'
    })
    plan.ops.push({ id: key, scene: s.id, type: 'marker', track: '', at: s.start, length: s.end - s.start })
  }
  for (const t of seq.tracks)
    if (t.clips.some((c) => c.metadata?.storyboard === b.id))
      t.clips.sort((a, b) => a.startFrame - b.startFrame)
  for (const cut of cuts(seq, false)) {
    const f = fades.get(cut.frame)
    if (
      !f ||
      cut.track.id !== 'V1' ||
      !cut.into ||
      !cut.out ||
      seq.transitions?.some((v) => keyOf(v) === cut.key)
    )
      continue
    try {
      const recipe = standard(1, rate)
      recipe.durationFrames = f.duration
      const list = (seq.transitions ??= [])
      const effect = place(result, cut, recipe, list, 'sb-' + stable(seq.id, f.id), 'director')
      if (effect.durationFrames < 2) throw Error('short')
      list.push(effect)
    } catch {
      plan.issues.push({ level: 'warning', code: 'transition', detail: 'Cut', at: cut.frame })
    }
  }
  plan.seal = digest([revision(result), plan.issues])
  projectSchema.parse(result)
  return { plan, seed, base, create, removed: removed.size }
}
export function commit(p: Project, draft: ReturnType<typeof bridge>, offline: string[] = []) {
  if (signature(p, offline) !== draft.seed) throw Error('stale')
  return apply(draft.create ? draft.base : p, draft.plan, offline)
}
