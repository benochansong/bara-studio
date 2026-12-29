import { z } from 'zod'
import { active, initialTransform, sequenceSettings, type Project, type TimelineClip } from '../project'
import { auto, styles, camera, type Camera, type Auto } from './model'
import { preset } from './presets'
import { hasMotion, type Mode } from '../animation/model'
export const scopes = ['clip', 'selected', 'track', 'images', 'sequence'] as const
export type Scope = (typeof scopes)[number]
type Style = {
  pool: number[]
  speed: number
  still: number
  amount: number
  roll: number
  easing: Mode
  sign: number
}
const style = (
  pool: number[],
  speed: number,
  still: number,
  amount: number,
  roll: number,
  easing: Mode = 'ease-in-out',
  sign = 1
): Style => ({ pool, speed, still, amount, roll, easing, sign })
const profiles = [
  style([0, 0, 0, 1, 2, 3, 16, 16, 10, 11], 0.85, 0.08, 0.85, 1),
  style([0, 1, 4, 5, 16, 18, 0, 19], 1, 0.14, 0.76, 0.35, 'linear'),
  style([0, 1, 2, 3, 4, 5, 16, 16, 0], 0.97, 0.17, 0.7, 0, 'linear', -1),
  style([10, 11, 0, 23, 22, 20, 21, 18, 27], 1.5, 0.025, 1.05, 1.1, 'ease-in'),
  style([10, 11, 12, 15, 17, 19, 28, 30, 31, 38, 39], 0.95, 0.05, 1.17, 5),
  style([17, 17, 0, 1, 12, 10, 18, 14], 0.78, 0.11, 0.9, 2, 'ease-in-out', -1),
  style([20, 21, 22, 23, 24, 25, 26, 28, 29, 6, 8, 0, 1, 15], 1.65, 0.01, 1.24, 8, 'ease-out'),
  style([0, 1, 2, 3, 4, 5], 0.75, 0.3, 0.37, 0, 'linear'),
  style(
    Array.from({ length: 40 }, (_, i) => i),
    1,
    0.06,
    1,
    7
  )
]
export const planSchema = z.strictObject({
  planId: z.string(),
  schemaVersion: z.literal(1),
  sequenceId: z.string(),
  projectId: z.string(),
  sourceRevision: z.int(),
  seed: auto.shape.seed,
  style: auto.shape.style,
  intensity: auto.shape.intensity,
  settings: auto,
  targetClipIds: z.array(z.string()),
  generatedMotions: z.array(z.strictObject({ id: z.string(), motion: camera })),
  generatedKeyframes: z.int(),
  existing: z.int(),
  warnings: z.array(z.string()),
  conflicts: z.array(z.string()),
  validationResult: z.boolean()
})
export type CameraMotionPlan = z.infer<typeof planSchema>
export function targets(p: Project, scope: Scope, selected: string[], track?: string) {
  const ids = new Set(selected)
  return active(p)
    .tracks.flatMap((t) => t.clips)
    .filter(
      (c) =>
        scope === 'sequence' ||
        (scope === 'images'
          ? c.type === 'image'
          : scope === 'track'
            ? c.trackId === track
            : scope === 'clip'
              ? selected[0] === c.id
              : ids.has(c.id))
    )
    .sort((a, b) => a.startFrame - b.startFrame)
    .map((c) => c.id)
}
function random(seed: number) {
  let v = seed
  return () => {
    v = (Math.imul(v, 1664525) + 1013904223) >>> 0
    return v / 4294967296
  }
}
export function existing(c: TimelineClip) {
  return !!(
    c.camera ||
    c.animation?.channels.some((ch) => ch.keys.length) ||
    hasMotion(c.animation) ||
    c.keyframes.length ||
    Object.keys(initialTransform).some(
      (k) =>
        c.transform[k as keyof typeof initialTransform] !==
        initialTransform[k as keyof typeof initialTransform]
    )
  )
}
const compatible = (c: TimelineClip, settings: Auto) => {
  if (
    c.camera?.direction ||
    c.camera?.locked ||
    c.camera?.excluded ||
    !c.enabled ||
    !['video', 'image'].includes(c.type)
  )
    return false
  if (settings.policy === 'empty') return !existing(c) && !c.camera && !c.animation
  if (settings.policy === 'preserve') return !existing(c)
  if (settings.policy === 'merge') return !c.camera
  return true
}
const dir = (i: number) =>
  [2, 6, 8, 22, 32].includes(i)
    ? -1
    : [3, 7, 9, 16, 23, 33].includes(i)
      ? 1
      : [4, 29].includes(i)
        ? 2
        : i === 5
          ? -2
          : [0, 10, 13, 17, 20, 24, 28, 30].includes(i)
            ? 3
            : [1, 11, 14, 18, 19, 21, 31].includes(i)
              ? -3
              : 10 + i
const strong = (i: number) => i === 13 || (i >= 20 && i < 30)
export function* planSteps(
  p: Project,
  revision: number,
  ids: string[],
  settings: Auto,
  offline: string[] = []
) {
  const s = auto.parse(settings),
    seq = active(p),
    frame = sequenceSettings(p),
    rate = frame.frameRate.num / frame.frameRate.den
  const clips = new Map(seq.tracks.flatMap((t) => t.clips.map((c) => [c.id, { c, t }] as const)))
  const assets = new Map(p.mediaAssets.map((a) => [a.id, a]))
  const cfg = profiles[styles.indexOf(s.style)] ?? style(s.pool, s.speed, s.still, 1, s.roll, s.easing)
  const rng = random(s.seed),
    wanted = [...new Set(ids)]
  const result: CameraMotionPlan = {
    schemaVersion: 1,
    sequenceId: seq.id,
    projectId: p.id,
    sourceRevision: revision,
    planId: [p.id, seq.id, revision, s.style, s.seed].join('-'),
    style: s.style,
    seed: s.seed,
    intensity: s.intensity,
    settings: s,
    targetClipIds: wanted,
    generatedMotions: [],
    generatedKeyframes: 0,
    warnings: [],
    conflicts: [],
    existing: 0,
    validationResult: true
  }
  let last = -50,
    left = 0,
    inward = 0
  let done = 0
  for (const id of wanted) {
    if (done++ % 8 === 0) yield (done - 1) / wanted.length
    const entry = clips.get(id)
    if (!entry) {
      result.conflicts.push(id)
      continue
    }
    const { c, t } = entry
    if (existing(c)) result.existing++
    if (t.locked || t.enabled === false || !compatible(c, s) || offline.includes(c.assetId ?? '')) {
      result.conflicts.push(id)
      continue
    }
    const asset = assets.get(c.assetId!)
    if (!asset) {
      result.conflicts.push(id)
      continue
    }
    const w = asset.metadata.width ?? frame.width,
      h = asset.metadata.height ?? frame.height
    const horizontal = w / h > frame.width / frame.height
    const low = w < frame.width || h < frame.height
    if (low) result.warnings.push('low')
    if (asset.metadata.hasAlpha) result.warnings.push('alpha')
    const possible = cfg.pool.filter(
      (i) => i < 30 || new Set(c.camera?.layers.filter((l) => l.visible).map((l) => l.assetId)).size >= 2
    )
    if (!possible.length) {
      result.conflicts.push(id)
      continue
    }
    let pool = possible.flatMap((i) =>
      (horizontal && Math.abs(dir(i)) === 1) || (!horizontal && Math.abs(dir(i)) === 2) ? [i, i] : [i]
    )
    if (s.avoid) {
      const good = pool.filter((i) => i !== last && dir(i) !== dir(last) && (!strong(i) || !strong(last)))
      pool = good.filter(
        (i) =>
          !(Math.abs(left) >= 2 && dir(i) === Math.sign(left)) &&
          !(Math.abs(inward) >= 2 && dir(i) === 3 * Math.sign(inward))
      )
      if (!pool.length) pool = good
    }
    const still = (rng() < cfg.still && (!s.avoid || last !== -1)) || !pool.length
    const index = still ? -1 : pool[Math.floor(rng() * pool.length)]
    const direction = dir(index)
    if (Math.abs(direction) === 1) left += direction
    if (Math.abs(direction) === 3) inward += direction / 3
    last = index
    const cam = preset(
      index,
      c.durationFrames,
      frame,
      rate,
      'auto-' + s.seed + '-' + result.generatedMotions.length,
      s.intensity,
      cfg.amount * (0.9 + rng() * 0.2) * (low ? 0.6 : 1)
    )
    cam.style = s.style
    cam.speed = cfg.speed
    cam.maxRotation = cfg.roll
    cam.seed = cam.shake.seed = Math.floor(rng() * 4294967296)
    for (const k of cam.poses) {
      k.mode = cfg.easing
      k.x = k.x * cfg.sign || 0
    }
    if (c.camera?.layers.length) cam.layers = structuredClone(c.camera.layers)
    if (still) {
      cam.enabled = !!cam.layers.length
      cam.poses = cam.poses.slice(0, 1)
    }
    result.generatedMotions.push({ id, motion: cam })
    result.generatedKeyframes += cam.poses.length + cam.focus.length
  }
  return result
}
export function createCameraMotionPlan(...args: Parameters<typeof planSteps>) {
  const generator = planSteps(...args)
  let step = generator.next()
  while (!step.done) step = generator.next()
  return step.value
}
export function validateCameraMotionPlan(p: Project, rev: number, plan: CameraMotionPlan) {
  const parsed = planSchema.parse(plan),
    seq = active(p)
  const map = new Map(seq.tracks.flatMap((t) => t.clips.map((c) => [c.id, { c, t }] as const)))
  const assets = new Set(p.mediaAssets.filter((a) => a.type === 'image').map((a) => a.id))
  const ids = new Set(parsed.targetClipIds)
  if (
    !parsed.validationResult ||
    seq.id !== parsed.sequenceId ||
    rev !== parsed.sourceRevision ||
    p.id !== parsed.projectId ||
    !parsed.generatedMotions.length ||
    !parsed.generatedMotions.every(({ id, motion }) => {
      const target = map.get(id)
      return (
        ids.delete(id) &&
        target &&
        !target.t.locked &&
        target.t.enabled !== false &&
        compatible(target.c, parsed.settings) &&
        motion.duration === target.c.durationFrames &&
        (motion.preset < 30 ||
          new Set(motion.layers.filter((l) => l.visible).map((l) => l.assetId)).size >= 2) &&
        (!motion.layers.length || target.c.type === 'image') &&
        motion.layers.every((l) => assets.has(l.assetId))
      )
    })
  )
    throw Error('cameraInvalid')
  return parsed
}
export function projectCameras(p: Project, changes: Map<string, Camera | undefined>) {
  const seq = active(p)
  const tracks = seq.tracks.map((t) =>
    t.clips.some((c) => changes.has(c.id))
      ? { ...t, clips: t.clips.map((c) => (changes.has(c.id) ? { ...c, camera: changes.get(c.id) } : c)) }
      : t
  )
  return { ...p, sequences: p.sequences.map((s) => (s === seq ? { ...s, tracks } : s)) }
}
export function previewCameraMotionPlan(p: Project, rev: number, plan: CameraMotionPlan) {
  const parsed = validateCameraMotionPlan(p, rev, plan)
  return projectCameras(p, new Map(parsed.generatedMotions.map((r) => [r.id, r.motion])))
}
export function applyCameraMotionPlan(p: Project, rev: number, plan: CameraMotionPlan) {
  return {
    ...previewCameraMotionPlan(p, rev, plan),
    updatedAt: new Date().toISOString(),
    autoMotion: plan.settings
  }
}
export function cancelCameraMotionPlan(plan: CameraMotionPlan) {
  return { ...plan, validationResult: false, generatedMotions: [] }
}
export function regenerateCameraMotionPlan(
  p: Project,
  rev: number,
  plan: CameraMotionPlan,
  seed = plan.seed
) {
  return createCameraMotionPlan(p, rev, plan.targetClipIds, { ...plan.settings, seed })
}
export const serializeCameraMotionPlan = (p: CameraMotionPlan) => JSON.stringify(planSchema.parse(p))
