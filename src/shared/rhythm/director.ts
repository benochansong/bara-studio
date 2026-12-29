import { active, type TimelineClip as Clip, type Project } from '../project'
import { cuts, end, handles, measure, keyOf } from '../transitions/timing'
import { standard } from '../transitions/registry'
import { nearest } from '../sync/timing'
import { overlap, picture, matchScore, revision } from './context'
import { intensity, preferred } from './profiles'
import {
  plan,
  type Beat,
  type EditingContext,
  type EditingDecision as Decision,
  type EditingPlan,
  type Config
} from './model'
export const inside = (x: EditingContext, a: number, b: number, onlyLocked = false) =>
  x.regions.some((r) => (!onlyLocked || r.locked) && overlap(a, b, r))
export function scoreCut(
  x: EditingContext,
  at: number,
  last: number,
  until: number,
  p: Config['profile'],
  evidence: number
) {
  const length = preferred(p, at / x.duration) * x.fps
  if (Math.min(at - last, until - at) < p.minimum * x.fps || inside(x, at, at + 1)) return 0
  return Math.min(
    1,
    0.62 * evidence +
      0.26 * Math.max(0, 1 - Math.abs(at - last - length) / length) +
      0.12 * Number(x.regions.some((r) => Math.abs(r.end - at) <= 2))
  )
}
export function grid(beats: Beat[], offset: number, scale: number, duration: number) {
  const out: Beat[] = []
  beats.forEach((b, i) => {
    if (scale === 0.5 && i % 2) return
    out.push({ ...b, at: b.at + offset })
    if (scale === 2 && beats[i + 1])
      out.push({ ...b, strong: false, at: Math.round((b.at + beats[i + 1].at) / 2) + offset })
  })
  return out.filter((b) => b.at >= 0 && b.at < duration)
}
export function generateEditingPlan(
  p: Project,
  x: EditingContext,
  opt: Config,
  beats = x.signals.flatMap((s) => s.beats).sort((a, b) => a.at - b.at)
): EditingPlan {
  if (revision(p) !== x.revision) throw Error('Stale')
  const s = active(p),
    f = x.fps,
    z = opt.profile,
    decisions: Decision[] = [],
    warnings = [...new Set(x.notes.map((v) => v.reason))],
    sig = new Map(x.signals.map((v) => [v.id, v]))
  const use = (key: Config['features'][number]) => opt.features.includes(key)
  const ok = (c: Clip) => (!opt.scope.length ? opt.mode !== 'Assisted' : opt.scope.includes(c.id))
  const add = (
    kind: Decision['kind'],
    c: Clip,
    at: number,
    to: number,
    reason: string,
    score: number,
    other?: string,
    preset = 0,
    warning = ''
  ) => {
    if (!ok(c) || opt.mode === 'Manual' || opt.mode === 'Analysis Only') return
    const safe = !warning && score >= 0.82 && ['Marker', 'Transition', 'Scene'].includes(kind)
    decisions.push({
      id: crypto.randomUUID(),
      kind,
      at,
      to,
      target: c.id,
      other,
      track: c.trackId,
      score,
      reason,
      preset,
      delta: kind === 'Silence' ? at - to : 0,
      warning,
      locked: false,
      priority: Math.round(score * 100),
      state: safe && opt.mode === 'Full Automatic' ? 'Approved' : 'Pending'
    })
  }
  const snap = beats.filter((b, i) => (z.interval ? i % z.interval === 0 : b.strong))
  const used = new Set(
      s.tracks.flatMap((t) => t.clips.flatMap((c) => (c.assetId && c.metadata?.rhythm ? [c.assetId] : [])))
    ),
    all = s.tracks.flatMap((t) => t.clips)
  for (const c of all) {
    const a = c.startFrame,
      b = end(c),
      v = sig.get(c.id)
    if (!ok(c) || !c.enabled) continue
    if (
      v &&
      use('Beat') &&
      v.beats.length &&
      beats.some((b) => !s.markers.some((m) => m.frame === b.at)) &&
      !decisions.some((d) => d.kind === 'Marker')
    )
      add('Marker', c, a, a, 'Pulse', 0.92)
    if (v && use('Silence') && c.type === 'audio')
      for (const gap of v.silence) {
        const r = { ...gap }
        for (const cue of x.regions.filter((v) => v.reason === 'Caption' && overlap(r.start, r.end, v))) {
          if (cue.start <= r.start) r.start = cue.end
          else r.end = cue.start
        }
        if (r.end - r.start < Math.ceil(0.1 * f)) continue
        if (
          r.start < c.startFrame ||
          r.end > end(c) ||
          r.locked ||
          inside(x, r.start, r.end) ||
          x.regions.some((q) => q.locked && q.end > r.start) ||
          s.audioMarkers?.length ||
          s.adjustments?.length ||
          s.tracks.some((t) => t.automation?.length || t.strip) ||
          all.some((v) => v.type === 'text' && end(v) > r.start && v.text.motionGraphic) ||
          s.sync ||
          s.narration ||
          s.ranking ||
          s.transcript ||
          s.transitions?.length ||
          s.mixer ||
          s.autoMix ||
          all.some((w) => w.type === 'audio' && w.id !== c.id && w.startFrame < r.end && end(w) > r.start)
        )
          continue
        add('Silence', c, r.start, r.end, 'Quiet', 0.89, undefined, 0, 'Listen')
      }
    if (!picture(c) || inside(x, a, b, true)) continue
    if (
      use('Camera') &&
      c.camera?.enabled &&
      !c.metadata?.rhythm &&
      c.camera.poses.some((t) => t.zoom > 1.01)
    )
      add('Camera', c, a, b, 'Ease', 0.8, undefined, 0, 'Review')
    if (use('Ramp') && c.type === 'video' && !c.linkedGroupId && !inside(x, a, b) && c.durationFrames >= f)
      add('Ramp', c, a, b, 'Motion', 0.76, undefined, z.ramp, 'Review')
    if (use('Scene') || use('Smart')) {
      let last = a
      const candidates = [
        ...(use('Scene') ? (v?.boundaries ?? []) : []),
        ...(use('Smart')
          ? x.regions
              .filter((r) => ['Speech', 'Caption', 'Transcript'].includes(r.reason) && r.end > a && r.end < b)
              .map((r) => ({ at: r.end, type: 'Phrase', score: 0.8 }))
          : [])
      ].sort((l, r) => l.at - r.at)
      for (const k of candidates) {
        const score = scoreCut(x, k.at, last, b, z, k.score)
        if (
          k.type === 'Flash' ||
          score < 0.55 ||
          c.linkedGroupId ||
          c.camera ||
          s.transitions?.some((t) => [t.incomingClipId, t.outgoingClipId].includes(c.id))
        )
          continue
        add(k.type === 'Phrase' ? 'Smart' : 'Scene', c, k.at, k.at, k.type, score)
        last = k.at
      }
    }
    if (use('BRoll') && z.bRoll > 0 && !s.ranking && c.durationFrames > 2 * f) {
      const text = [
        c.name,
        ...(s.captions?.tracks.flatMap((t) =>
          t.cues.filter((q) => q.startFrame < b && q.endFrame > a).map((q) => q.text)
        ) ?? [])
      ]
        .join(' ')
        .toLowerCase()
      const m = p.mediaAssets.find(
        (m) =>
          opt.allowed.includes(m.id) &&
          !used.has(m.id) &&
          m.id !== c.assetId &&
          (m.type === 'image' || m.type === 'video') &&
          [...m.tags, m.name.split('.')[0]].some((t) => t.length > 1 && text.includes(t.toLowerCase()))
      )
      const width = Math.floor(
          Math.min(
            c.durationFrames * 0.6,
            f * (1 + z.bRoll * 4),
            m?.type === 'video' ? (m.metadata.duration ?? 0) * f : Infinity
          )
        ),
        at = a + Math.floor((b - a - width) / 2)
      if (
        m &&
        width >= f &&
        !x.regions.some((r) => ['Title', 'Chart'].includes(r.reason) && overlap(at, at + width, r))
      ) {
        add('BRoll', c, at, at + width, 'Topic', 0.78, m.id, 0, 'Rights')
        used.add(m.id)
      }
    }
  }
  let lastFX = -Infinity
  for (const [i, k] of cuts(s)
    .filter((k) => picture(k.out!) && picture(k.into!))
    .entries()) {
    const l = k.out!,
      r = k.into!,
      at = k.frame
    if (
      !ok(l) ||
      !ok(r) ||
      inside(x, at - 1, at + 1, true) ||
      s.excludedCuts?.includes(k.key) ||
      s.transitions?.some((t) => keyOf(t) === k.key)
    )
      continue
    const old = sig.get(l.id)?.last,
      next = sig.get(r.id)?.first
    if (
      use('Match') &&
      old &&
      next &&
      !s.markers.some((m) => m.frame === at && m.name === 'Rhythm · Match') &&
      !inside(x, at - 1, at + 1)
    ) {
      let score = matchScore(old, next),
        delta = 0
      if (
        r.type === 'video' &&
        !r.linkedGroupId &&
        !r.camera &&
        !inside(x, r.startFrame, end(r)) &&
        !s.transitions?.some((t) => t.outgoingClipId === r.id)
      ) {
        const available = Math.min(z.shift, handles(p, r).tail)
        for (const h of sig.get(r.id)?.heads ?? []) {
          if (h.offset < 1 || h.offset > available) continue
          const candidate = matchScore(old, h.value)
          if (candidate > score + 0.015) {
            score = candidate
            delta = h.offset
          }
        }
      }
      if (score > 0.76 && Math.max(old.edge, next.edge) > 0.01) {
        add('Match', l, at, at + delta, 'Similar', score, r.id, 0, delta ? 'Review' : '')
        continue
      }
      if (Math.abs(old.luma - next.luma) > 0.4) warnings.push('Light')
    }
    const to = nearest(snap, at, Math.floor(z.strength * z.shift))
    if (
      use('Beat') &&
      to !== at &&
      !l.camera &&
      !r.camera &&
      !l.linkedGroupId &&
      !r.linkedGroupId &&
      to - at <= handles(p, l).tail &&
      at - to <= handles(p, r).head &&
      scoreCut(x, to, l.startFrame, end(r), z, 1) &&
      !inside(x, Math.min(to, at), Math.max(to, at) + 1)
    ) {
      add('Beat', l, at, to, 'Pulse', 0.86, r.id, 0, 'Review')
      continue
    }
    if (
      use('Transition') &&
      z.duration &&
      z.frequency &&
      at - lastFX >=
        preferred(z, at / x.duration) *
          f *
          (1 - z.frequency) *
          (use('Rhythm') ? 1.6 - intensity(z, at / x.duration) : 1)
    ) {
      const preset = z.transitions[i % z.transitions.length],
        m = measure(p, k, { ...standard(preset, f), durationFrames: z.duration, hold: false })
      if (m.duration < 2) {
        warnings.push('Handles')
        continue
      }
      if (
        x.regions.some(
          (q) =>
            overlap(m.startFrame, m.endFrame, q) &&
            (q.locked || ['Title', 'Chart', 'Ranking', 'Transition'].includes(q.reason))
        )
      )
        continue
      add(
        'Transition',
        l,
        at,
        at + m.duration,
        'Bridge',
        0.86,
        r.id,
        preset,
        m.duration < z.duration ? 'Handles' : ''
      )
      lastFX = at
    }
  }
  for (const t of s.tracks.filter((t) => t.kind === 'audio' && !t.locked)) {
    const clips = [...t.clips].sort((a, b) => a.startFrame - b.startFrame)
    for (let i = 1; i < clips.length; i++) {
      const l = clips[i - 1],
        r = clips[i],
        at = r.startFrame
      if (
        end(l) !== at ||
        !ok(l) ||
        !ok(r) ||
        inside(x, at - 1, at + 1) ||
        t.role === 'narration' ||
        t.id === opt.speech
      )
        continue
      const kind = use('J') && (!use('L') || i % 2) ? 'J' : use('L') ? 'L' : use('Audio') ? 'Audio' : null
      if (kind && cuts(s).some((k) => k.frame === at)) {
        const to = at + (kind === 'J' ? -z.offset : kind === 'L' ? z.offset : 0)
        if (to > l.startFrame && to < end(r) && !inside(x, Math.min(at, to), Math.max(at, to) + 1))
          add(kind, l, at, to, 'Sound', 0.8, r.id, 0, 'Listen')
      }
    }
  }
  return plan.parse({
    id: crypto.randomUUID(),
    sequenceId: s.id,
    version: 1,
    revision: x.revision,
    settings: opt,
    decisions,
    warnings: [...new Set(warnings)],
    beats,
    duration: x.duration
  })
}
