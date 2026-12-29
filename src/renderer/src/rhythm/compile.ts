import {
  active,
  contentLength,
  initialTransform,
  projectSchema,
  sequenceSettings,
  type Project,
  type TimelineClip as Clip
} from '../../../shared/project'
import { cuts, end, place, checkLinks } from '../../../shared/transitions/timing'
import { standard } from '../../../shared/transitions/registry'
import { frameToSample } from '../../../shared/audio/clock'
import { preset } from '../../../shared/time/presets'
import { curve } from '../../../shared/time/curves'
import { range } from '../../../shared/time/mapping'
import { crossfade, setFade } from '../../../shared/audio/edit'
import { retime } from '../../../shared/subtitles/timing'
import { createTimeRemapPlan, previewTimeRemapPlan } from '../../../shared/time/plan'

import { generateEditingPlan, inside } from '../../../shared/rhythm/director'
import { revision, overlap } from '../../../shared/rhythm/context'
import {
  plan,
  type EditingContext,
  type EditingDecision as Decision,
  type EditingPlan,
  type Profile
} from '../../../shared/rhythm/model'
import { planEdit } from '../timeline/editing'
import { trimPreview } from '../timeline/trim'

const same = (a: Decision, b: Decision) =>
  a.kind === b.kind && a.target === b.target && a.at === b.at && a.other === b.other && a.track === b.track
export function mapFrame(n: number, list: Decision[], reverse = false) {
  let shift = 0
  for (const d of list
    .filter((d) => d.kind === 'Silence' && ['Approved', 'Applied'].includes(d.state))
    .sort((a, b) => a.at - b.at)) {
    if (reverse) {
      if (n + shift >= d.at) shift += d.to - d.at
    } else if (n >= d.at) shift += Math.min(d.to, n) - d.at
  }
  return n + (reverse ? shift : -shift)
}
export function checkpoint(p: Project, q: EditingPlan, profiles: Profile[] = []) {
  const copy = {
    ...p,
    sequences: p.sequences.map((s) =>
      s.id === q.sequenceId ? { ...s, rhythm: { version: 1 as const, profiles, checkpoint: q } } : s
    )
  }
  return projectSchema.parse(copy)
}
function ripple(p: Project, d: Decision, fade: number) {
  const s = active(p),
    k = sequenceSettings(p),
    delta = d.to - d.at
  if (
    s.tracks.some((t) => t.locked && t.clips.some((c) => end(c) > d.at)) ||
    s.audioMarkers?.length ||
    s.adjustments?.length
  )
    throw Error('Locked')
  s.tracks = planEdit(p, { kind: 'extract', range: [d.at, d.to], tracks: s.tracks.map((t) => t.id) }).tracks
  for (const t of s.tracks)
    t.clips = t.clips.map((c) =>
      c.type === 'audio' && (end(c) === d.at || c.startFrame === d.at)
        ? setFade(c, k, end(c) === d.at ? 'out' : 'in', (k.sampleRate * fade) / 1000)
        : c
    )
  for (const t of s.captions?.tracks ?? [])
    t.cues = t.cues.map((c) =>
      c.startFrame >= d.to ? retime(c, k.frameRate, c.startFrame - delta, c.endFrame - delta) : c
    )
  const offset = (n: number) => n - Math.min(delta, Math.max(0, n - d.at))
  for (const m of s.markers) m.frame = offset(m.frame)
  if (s.workArea) {
    s.workArea.startFrame = offset(s.workArea.startFrame)
    s.workArea.endFrameExclusive = offset(s.workArea.endFrameExclusive)
  }
}
export function applyEditingPlan(
  p: Project,
  x: EditingContext,
  input: EditingPlan,
  profiles = active(p).rhythm?.profiles ?? []
) {
  const q = plan.parse(input),
    s0 = active(p)
  if (s0.rhythm?.checkpoint.id === q.id && s0.rhythm.checkpoint.applied === revision(p)) return p
  if (x.sequenceId !== q.sequenceId || q.revision !== x.revision || revision(p) !== x.revision)
    throw Error('Stale')
  const rows = q.decisions.filter((d) => d.state === 'Approved'),
    z = q.settings.profile
  if (!rows.length) return p
  const moves = rows.filter((v) => ['Beat', 'Ramp', 'Smart', 'Scene'].includes(v.kind))
  if (
    moves.some((d) =>
      rows.some(
        (v) =>
          v !== d &&
          [v.target, v.other].includes(d.target) &&
          !(['Scene', 'Smart'].includes(d.kind) && ['Scene', 'Smart'].includes(v.kind)) &&
          !(v.kind === 'Beat' && d.kind === 'Beat')
      )
    )
  )
    throw Error('Conflict')
  const allowed = generateEditingPlan(p, x, q.settings, q.beats).decisions
  const seen = new Set<string>()
  for (const d of rows) {
    const a = allowed.find((t) => same(t, d))
    if (
      !a ||
      seen.has(a.id) ||
      (!['Transition', 'J', 'L'].includes(d.kind) && a.to !== d.to) ||
      a.delta !== d.delta
    )
      throw Error('Stale')
    seen.add(a.id)
  }
  let out = structuredClone(p)
  const weight = (d: Decision) =>
    d.kind === 'Silence' ? 3 : ['Scene', 'Smart'].includes(d.kind) ? 2 : d.kind === 'Transition' ? 1 : 0
  for (const d of rows.sort((a, b) => weight(a) - weight(b) || b.at - a.at)) {
    out = {
      ...out,
      sequences: out.sequences.map((seq) =>
        seq === active(out) ? { ...seq, tracks: seq.tracks.map((l) => ({ ...l })) } : seq
      )
    }
    const s = active(out),
      t = s.tracks.find((v) => v.id === d.track),
      c = t?.clips.find((v) => v.id === d.target),
      k = sequenceSettings(out)
    if (!t || t.locked || !c) throw Error('Locked')
    const replace = (list: Clip[]) => {
      t.clips = t.clips.map((v) => list.find((u) => u.id === v.id) ?? v)
    }
    switch (d.kind) {
      case 'Silence':
        ripple(out, d, z.fade)
        break
      case 'Scene':
      case 'Smart': {
        const op = planEdit(out, { kind: 'split', ids: [c.id], frame: d.at, linked: true })
        if (!op.changed) throw Error('Conflict')
        s.tracks = op.tracks
        break
      }
      case 'Camera': {
        if (!c.camera) throw Error('Stale')
        const rank = s.ranking?.chapters.find((h) => h.scenes.some((a) => a.start === c.startFrame))?.rank
        const amount = Math.min(0.95, 0.28 + 0.55 * z.camera + (rank && rank <= 3 ? 0.12 : 0))
        for (const pt of c.camera.poses) pt.zoom = Math.max(c.camera.minZoom, 1 + (pt.zoom - 1) * amount)
        c.metadata = { ...c.metadata, rhythm: d.id }
        break
      }
      case 'Ramp': {
        const r = range(c, x.fps),
          v = preset(d.preset, r, c.durationFrames),
          m = v.mapping
        if (m.mode !== 'speed') throw Error('Conflict')
        const keys = m.keys.map((k) => ({ ...k, frame: Math.round((k.frame * c.durationFrames) / v.frames) }))
        const scale = ((r.end - r.start) * x.fps) / curve(keys).sums.at(-1)!
        m.keys = keys.map((k) => ({ ...k, value: k.value * scale }))
        const remap = createTimeRemapPlan(out, 0, {
          ids: [c.id],
          action: 'set',
          settings: m,
          frames: c.durationFrames,
          subtitles: 'keep',
          protect: true
        })
        out = previewTimeRemapPlan(remap, out, 0)
        if (contentLength(active(out)) !== x.duration) throw Error('Duration')
        break
      }
      case 'Transition': {
        const cut = cuts(s).find((v) => v.out?.id === c.id && v.into?.id === d.other && v.frame === d.at)
        if (!cut || !d.preset || d.to <= d.at || d.to - d.at > 600) throw Error('Conflict')
        const v = place(
          out,
          cut,
          { ...standard(d.preset, x.fps), durationFrames: d.to - d.at, hold: false },
          s.transitions,
          d.id,
          'director'
        )
        if (
          v.durationFrames !== d.to - d.at ||
          x.regions.some(
            (q) =>
              overlap(v.startFrame, v.endFrame, q) &&
              (q.locked || ['Title', 'Chart', 'Ranking', 'Transition'].includes(q.reason))
          )
        )
          throw Error('Handles')
        ;(s.transitions ??= []).push(v)
        break
      }
      case 'Marker': {
        const at = new Set(s.markers.map((m) => m.frame))
        for (const b of q.beats) {
          if (at.has(b.at) || b.at >= x.duration || inside(x, b.at, b.at + 1, true)) continue
          at.add(b.at)
          const name = b.strong ? 'Rhythm · 1' : 'Rhythm · +',
            color = b.strong ? '#4285FF' : '#50D8AF'
          s.markers.push({ id: crypto.randomUUID(), name, color, frame: b.at })
          if (!rows.some((v) => v.kind === 'Silence'))
            (s.audioMarkers ??= []).push({
              id: crypto.randomUUID(),
              name,
              color,
              hz: k.sampleRate,
              sample: frameToSample(b.at, k.frameRate, k.sampleRate),
              scope: 'sequence',
              kind: 'beat'
            })
        }
        break
      }
      case 'Match': {
        if (d.to !== d.at && d.other) {
          const op = trimPreview(out, {
            kind: 'slip',
            points: [{ id: d.other, edge: 'start' }],
            delta: d.to - d.at,
            linked: false
          })
          if (op.limited) throw Error('Handles')
          replace([...op.changes.values()])
        }
        if (!s.markers.some((m) => m.frame === d.at && m.name === 'Rhythm · Match'))
          s.markers.push({ id: d.id, frame: d.at, name: 'Rhythm · Match', color: '#50D8AF' })
        break
      }
      case 'J':
      case 'L':
      case 'Audio':
      case 'Beat': {
        const other = t.clips.find((a) => a.id === d.other)
        if (
          !other ||
          end(c) !== d.at ||
          other.startFrame !== d.at ||
          Math.abs(d.to - d.at) > 300 ||
          (d.kind === 'J' && d.to >= d.at) ||
          (d.kind === 'L' && d.to <= d.at) ||
          inside(x, Math.min(d.to, d.at), Math.max(d.to, d.at) + 1)
        )
          throw Error('Conflict')
        const op = trimPreview(out, {
          kind: 'roll',
          points: [{ id: c.id, edge: 'end' }],
          delta: d.to - d.at,
          linked: false
        })
        if (op.limited) throw Error('Handles')
        const l = op.changes.get(c.id)!,
          r = op.changes.get(other.id)!
        if (l.type === 'audio' && r.type === 'audio') {
          const samples = Math.ceil((k.sampleRate * z.fade) / 1000),
            limit = p.mediaAssets.find((a) => a.id === c.assetId)?.metadata.duration ?? 0
          if (d.kind === 'Audio')
            replace(
              crossfade(l, r, k, limit, {
                samples,
                align: 'center',
                curve: { type: 'power' },
                policy: 'shorten'
              })
            )
          else replace([setFade(l, k, 'out', samples), setFade(r, k, 'in', samples)])
        } else replace([l, r])
        break
      }
      case 'BRoll': {
        const m = p.mediaAssets.find((v) => v.id === d.other),
          lane = s.tracks
            .slice(0, s.tracks.indexOf(t))
            .reverse()
            .find(
              (v) =>
                v.kind === 'video' &&
                !v.locked &&
                v.visible &&
                v.enabled !== false &&
                !v.clips.some((w) => end(w) > d.at && w.startFrame < d.to)
            )
        if (!m || !lane || !(m.type === 'image' || m.type === 'video')) throw Error('Conflict')
        const n = d.to - d.at
        lane.clips.push({
          id: d.id,
          trackId: lane.id,
          type: m.type,
          assetId: m.id,
          name: m.name,
          enabled: true,
          startFrame: d.at,
          durationFrames: n,
          sourceInFrame: 0,
          sourceOutFrame: n,
          sourceSeconds: { start: 0, end: n / x.fps },
          effects: [],
          keyframes: [],
          transform: q.settings.pip
            ? { ...initialTransform, scaleX: 33, scaleY: 33, x: k.width * 0.29, y: -k.height * 0.26 }
            : { ...initialTransform },
          metadata: { rhythm: d.id }
        })
        lane.clips.sort((a, b) => a.startFrame - b.startFrame)
        break
      }
      default:
        throw Error('Conflict')
    }
    d.state = 'Applied'
  }
  if (!checkLinks(out)) throw Error('Conflict')
  q.final = contentLength(active(out))
  if (q.final !== q.duration + rows.reduce((n, v) => n + v.delta, 0)) throw Error('Duration')
  const result = checkpoint(out, q, profiles)
  active(result).rhythm!.checkpoint.applied = revision(result)
  return result
}
export const previewEditingPlan = applyEditingPlan
