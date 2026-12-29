import { z } from 'zod'
import { active, type Project, type TimelineClip } from '../project'
import { evaluateCameraAtFrame } from '../camera/optics'
import { auto, transition, type Style, type Auto } from './model'
import { clamp, place, rate, cuts, measure, keyOf, replace, checkLinks, type Cut } from './timing'
import { category, standard, frames } from './registry'
const profiles: Record<Style, [number, number, number, number, Auto['easing'], Record<number, number>]> = {
  documentary: [0.4, 0.4, 1.2, 0.88, 'ease-in-out', { 1: 25, 8: 10, 2: 5 }],
  educational: [0.3, 0.2, 0.6, 0.9, 'smooth', { 1: 20, 11: 5, 12: 5 }],
  economic: [0.25, 0.2, 0.5, 0.8, 'linear', { 1: 15, 20: 10 }],
  ranking: [0.5, 0.2, 0.7, 1, 'ease-out', { 11: 10, 12: 10, 31: 8, 32: 7, 1: 15 }],
  cinematic: [0.55, 0.5, 1.5, 0.83, 'ease-in-out', { 5: 20, 2: 15, 44: 10, 50: 5, 51: 5 }],
  emotional: [0.55, 0.7, 1.5, 0.78, 'smooth', { 8: 30, 5: 15, 48: 10 }],
  dynamic: [0.55, 0.15, 0.5, 1, 'ease-out', { 31: 10, 37: 10, 15: 8, 16: 7, 49: 10, 54: 5, 55: 5 }],
  shorts: [0.45, 0.15, 0.4, 0.94, 'smooth', { 31: 10, 32: 10, 11: 8, 12: 7, 39: 5, 42: 5 }],
  minimal: [0.15, 0.2, 0.5, 0.65, 'linear', { 1: 15 }],
  custom: [0.5, 0.2, 0.8, 1, 'linear', { 1: 30, 20: 10, 7: 10 }]
}
export function profile(style: Style = 'documentary', seed = 1234): Auto {
  const [ratio, min, max, intensity, easing, pool] = profiles[style]
  return {
    style,
    ratio,
    min,
    max,
    intensity,
    easing,
    weights: Array.from({ length: 60 }, (_, i) => pool[i + 1] ?? 0),
    seed,
    aware: true,
    avoid: true,
    policy: 'preserve'
  }
}
export function motion(c: TimelineClip, fps: number, last = false) {
  const a = c.camera
  if (!a?.enabled)
    return {
      dx: 0,
      dy: 0,
      zoom: 0,
      speed: 0,
      rotation: 0,
      shake: false,
      focus: undefined,
      intensity: 'minimal'
    }
  const step = Math.max(1, Math.min(c.durationFrames - 1, Math.round(fps * 0.3))),
    frame = last ? c.durationFrames - 1 - step : 0
  const from = evaluateCameraAtFrame(a, frame, fps),
    to = evaluateCameraAtFrame(a, frame + step, fps)
  const dx = to.x - from.x,
    dy = to.y - from.y
  return {
    dx,
    dy,
    zoom: ((to.zoom - from.zoom) * fps) / step,
    speed: (Math.hypot(dx, dy) * fps) / step,
    rotation: Math.abs(to.rotation - from.rotation),
    focus: last ? to.focus : from.focus,
    shake: a.shake.enabled,
    intensity: a.intensity
  }
}
type Shot = ReturnType<typeof motion>
export function score(i: number, a: Shot, b: Shot) {
  const g = category(i)
  if ((a.shake || b.shake) && (g === 'digital' || i === 49)) return 0
  if (
    g === 'zoom' &&
    (Math.max(Math.abs(a.zoom), Math.abs(b.zoom)) > 0.08 ||
      a.intensity === 'extreme' ||
      b.intensity === 'extreme')
  )
    return i === 37 ? 0.05 : 0.4
  if (a.rotation + b.rotation > 4 && g === 'cinematic') return 0.25
  if (a.speed + b.speed < 1 && g === 'dissolve') return 1.6
  if ((a.focus || b.focus) && i === 43) return 1.5
  if (i === 20 && Math.abs(a.dx) > Math.abs(a.dy)) return 2
  if (g === 'slide') {
    const dir = Math.sign(a.dx + b.dx)
    return dir && dir === direction(i) ? 1.8 : 0.8
  }
  return 1
}
const direction = (i: number) =>
  [11, 15].includes(i)
    ? -1
    : [12, 16, 20].includes(i)
      ? 1
      : [13, 17].includes(i)
        ? 2
        : [14, 18].includes(i)
          ? -2
          : 0
const heavy = (i: number) => [37, 38, 46, 49, 50, 52, 53].includes(i) || i >= 54
const row = z.array(z.string())
export const planSchema = z.strictObject({
  planId: z.string(),
  schemaVersion: z.literal(1),
  sequenceId: z.string(),
  projectId: z.string(),
  sourceRevision: z.int(),
  seed: z.int(),
  style: auto.shape.style,
  settings: auto,
  targetTrackIds: row,
  targetClipIds: row,
  candidateCuts: row,
  generatedTransitions: z.array(transition),
  preservedTransitions: z.array(transition),
  excludedCuts: row,
  warnings: row,
  conflicts: row,
  validationResult: z.boolean(),
  plain: row
})
export type TransitionPlan = z.infer<typeof planSchema>
export const scopes = ['cut', 'selected', 'track', 'video', 'sequence'] as const
export function targets(
  p: Project,
  scope: (typeof scopes)[number],
  ids: string[],
  track: string,
  cut: string
) {
  const selected = new Set(ids)
  return cuts(active(p)).filter((c) =>
    scope === 'cut'
      ? cut === c.key
      : scope === 'selected'
        ? selected.has(c.out!.id) && selected.has(c.into!.id)
        : scope === 'track'
          ? track === c.track.id
          : scope === 'video'
            ? c.track.visible
            : true
  )
}
export function* generate(p: Project, rev: number, chosen: Cut[], config: Auto, offline: string[] = []) {
  const a = auto.parse(config),
    s = active(p),
    fps = rate(p),
    existing = s.transitions ?? [],
    excluded = new Set(s.excludedCuts),
    known = new Map(existing.map((t) => [keyOf(t), t]))
  let seed = a.seed
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const result: TransitionPlan = {
    planId: [p.id, s.id, rev, a.seed, a.style].join('-'),
    schemaVersion: 1,
    sequenceId: s.id,
    projectId: p.id,
    sourceRevision: rev,
    seed: a.seed,
    style: a.style,
    settings: a,
    targetTrackIds: [...new Set(chosen.map((c) => c.track.id))],
    targetClipIds: [...new Set(chosen.flatMap((c) => [c.out!.id, c.into!.id]))],
    candidateCuts: chosen.map((c) => c.key),
    generatedTransitions: [],
    preservedTransitions: existing.slice(),
    excludedCuts: [],
    warnings: [],
    conflicts: [],
    validationResult: true,
    plain: []
  }
  const last = new Map<string, number>()
  for (const [index, c] of chosen.entries()) {
    if (index % 10 === 0) yield index / Math.max(1, chosen.length)
    const k = c.key,
      old = known.get(k),
      out = c.out!,
      into = c.into!
    if (
      c.track.locked ||
      c.track.enabled === false ||
      !out.enabled ||
      !into.enabled ||
      old?.locked ||
      excluded.has(k) ||
      offline.includes(out.assetId!) ||
      offline.includes(into.assetId!) ||
      (old &&
        (a.policy === 'preserve' ||
          a.policy === 'empty' ||
          (a.policy === 'auto' && old.createdBy !== 'auto')))
    ) {
      result.excludedCuts.push(k)
      if (old) result.conflicts.push(k)
      continue
    }
    const prev = last.get(c.track.id) ?? 0
    const left = motion(out, fps, true),
      right = motion(into, fps)
    const pool = a.weights.map((w, k) => {
      const i = k + 1
      if (
        !w ||
        [9, 10, 46].includes(i) ||
        (heavy(i) && Math.min(out.durationFrames, into.durationFrames) < fps * 0.5)
      )
        return 0
      if (
        a.avoid &&
        prev &&
        (i === prev ||
          category(i) === category(prev) ||
          (direction(i) && direction(i) === direction(prev)) ||
          (heavy(i) && heavy(prev)))
      )
        return 0
      return w * (a.aware ? score(i, left, right) : 1)
    })
    const sum = pool.reduce((a, b) => a + b, 0)
    const still = () => {
      result.plain.push(k)
      last.delete(c.track.id)
    }
    if (old) result.preservedTransitions = result.preservedTransitions.filter((x) => x !== old)
    if (!sum || rnd() >= a.ratio) {
      still()
      continue
    }
    let pick = rnd() * sum
    const id = pool.findIndex((v) => (pick -= v) < 0) + 1
    const r = standard(id || 1, fps)
    r.easing = a.easing
    r.seed = Math.floor(rnd() * 4294967296)
    r.parameters.intensity = clamp(a.intensity * (0.8 + 0.2 * rnd()))
    r.durationFrames = frames(a.min + rnd() * (a.max - a.min), fps)
    if (a.aware) {
      if (id === 20 && Math.abs(left.dx) > 0.01) r.parameters.angle = left.dx > 0 ? 0 : 180
      const focus = left.focus ?? right.focus
      if (focus) {
        r.parameters.x = focus.x
        r.parameters.y = focus.y
      }
    }
    const others = [...result.preservedTransitions, ...result.generatedTransitions]
    const m = measure(p, c, r, others)
    if (m.duration < r.durationFrames) result.warnings.push(k)
    if (!m.duration) {
      still()
      if (old) result.preservedTransitions.push(old)
      continue
    }
    result.generatedTransitions.push(
      place(p, c, r, others, 'auto-' + rev + '-' + a.seed + '-' + index + '-' + r.seed, 'auto')
    )
    last.set(c.track.id, id)
  }
  return result
}
export function createTransitionPlan(...args: Parameters<typeof generate>) {
  const iter = generate(...args)
  let v = iter.next()
  while (!v.done) v = iter.next()
  return v.value
}
export function validateTransitionPlan(p: Project, rev: number, plan: TransitionPlan) {
  const r = planSchema.parse(plan),
    s = active(p),
    targets = new Set(r.candidateCuts),
    old = s.transitions ?? []
  if (
    !r.validationResult ||
    r.sequenceId !== s.id ||
    r.projectId !== p.id ||
    r.sourceRevision !== rev ||
    r.seed !== r.settings.seed ||
    r.style !== r.settings.style
  )
    throw Error('transitionInvalid')
  const same = new Map(r.preservedTransitions.map((v) => [v.id, JSON.stringify(v)])),
    previous = new Map(old.map((v) => [keyOf(v), v]))
  const allowed = new Set(
    cuts(s)
      .filter(
        (c) =>
          targets.has(c.key) &&
          !c.track.locked &&
          c.track.enabled !== false &&
          c.out?.enabled &&
          c.into?.enabled &&
          !s.excludedCuts?.includes(c.key)
      )
      .map((c) => c.key)
  )
  for (const v of old) {
    if (same.get(v.id) === JSON.stringify(transition.parse(v))) {
      same.delete(v.id)
      allowed.delete(keyOf(v))
      continue
    }
    const k = keyOf(v)
    if (
      !allowed.has(k) ||
      v.locked ||
      r.settings.policy === 'empty' ||
      r.settings.policy === 'preserve' ||
      (r.settings.policy === 'auto' && v.createdBy !== 'auto')
    )
      throw Error('transitionInvalid')
  }
  if (
    same.size ||
    r.generatedTransitions.some(
      (t) => !allowed.delete(keyOf(t)) || previous.get(keyOf(t))?.locked || t.hold || t.presetId === 46
    ) ||
    !checkLinks(replace(p, [...r.preservedTransitions, ...r.generatedTransitions]))
  )
    throw Error('transitionInvalid')
  return r
}
export function previewTransitionPlan(p: Project, rev: number, plan: TransitionPlan) {
  const r = validateTransitionPlan(p, rev, plan)
  return replace(p, [...r.preservedTransitions, ...r.generatedTransitions])
}
export const applyTransitionPlan = (p: Project, rev: number, plan: TransitionPlan) => ({
  ...previewTransitionPlan(p, rev, plan),
  autoTransition: plan.settings
})
export const cancelTransitionPlan = (r: TransitionPlan) => ({
  ...r,
  validationResult: false,
  generatedTransitions: []
})
export function regenerateTransitionPlan(p: Project, rev: number, plan: TransitionPlan, seed = plan.seed) {
  const keys = new Set(plan.candidateCuts)
  return createTransitionPlan(
    p,
    rev,
    cuts(active(p)).filter((c) => keys.has(c.key)),
    { ...plan.settings, seed }
  )
}
export const serializeTransitionPlan = (r: TransitionPlan) => JSON.stringify(planSchema.parse(r))
