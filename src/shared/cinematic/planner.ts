import { clockKey } from './clock'
import type { Camera } from '../camera/model'
import { camera } from '../camera/model'
import { digest } from '../duck/model'
import { motion, styles } from './catalog'
import { framing, type Analysis, type Scene } from './analyze'
import { base, clamp, type CameraSubject, type Preferences, type Depth, preferences } from './schema'
import { safety } from './safety'
import type { Size } from '../geometry'
const moods = {
  Neutral: 0,
  Calm: 40,
  Hope: 41,
  Sadness: 42,
  Tension: 46,
  Surprise: 32,
  Inspiration: 43,
  Nostalgia: 45,
  Determination: 10,
  Curiosity: 14,
  Resolution: 48
}
const sign = (route: number) =>
  [1, 3, 10, 12, 16, 17, 18, 22, 24, 25, 28, 30, 31, 32, 43, 46].includes(route)
    ? 1
    : [2, 4, 11, 13, 15, 19, 27, 42, 47, 48].includes(route)
      ? -1
      : 0
export function selectMotion(r: Scene, k: Preferences, prev?: Camera) {
  const pool = styles[k.style].pool,
    prior = prev?.direction?.route
  if (
    k.mode === 'Manual' ||
    !k.intensity ||
    r.c.durationFrames === 1 ||
    (k.continuity === 'Static' && prior) ||
    (r.index * 37 + k.seed) % 100 < k.staticRatio * 100
  )
    return 0
  let id = moods[k.emotion] || pool[r.index % pool.length]
  if (prior && k.continuity !== 'Off') {
    if (k.continuity === 'Match motion') return prior
    if (k.continuity === 'Maintain') return [5, 6, 7, 8].includes(prior) ? prior : id
    if (k.continuity === 'Match zoom') return sign(prior) > 0 ? 1 : sign(prior) < 0 ? 2 : id
    if (k.continuity === 'Alternate') return sign(prior) > 0 ? 4 : 3
    if (k.continuity === 'Reset') return 0
    if (
      id === prior ||
      (sign(id) === 1 && sign(prior) === 1) ||
      (id === 5 && prior === 6) ||
      (id === 6 && prior === 5)
    )
      id = pool.find((q) => q !== prior && sign(q) !== sign(prior)) ?? 0
  }
  return id
}
export type CinematicCameraPlan = {
  camera: Camera
  warnings: ReturnType<typeof safety>
  status: 'Pending' | 'Approved' | 'Rejected'
  format: Size
}
export function generate(
  a: Analysis,
  r: Scene,
  input: Preferences = base,
  subjects: CameraSubject[] = [],
  choice?: number,
  previous?: Camera,
  format: Size = a.format,
  depth?: Depth
): CinematicCameraPlan {
  if (r.missing || r.locked) throw Error(r.missing ? 'missing' : 'locked')
  const k = preferences.parse(input),
    manual = choice !== undefined
  if (!manual) {
    if (k.emotion === 'Neutral') k.emotion = r.emotion
    if (r.analysis?.dense || r.analysis?.sensitive) k.intensity = Math.min(35, k.intensity)
    if (k.emotion === 'Calm' || k.emotion === 'Sadness') {
      k.intensity *= 0.7
      k.holdOut = Math.max(k.holdOut, Math.floor(r.c.durationFrames * 0.15))
    }
    if (r.transitions.length) k.intensity *= 0.87
    for (const t of r.transitions) {
      if (t.incomingClipId === r.c.id) k.holdIn = Math.max(k.holdIn, t.endFrame - t.cutFrame)
      if (t.outgoingClipId === r.c.id) k.holdOut = Math.max(k.holdOut, t.cutFrame - t.startFrame)
    }
  }
  const route = choice ?? selectMotion(r, k, previous),
    fr = framing(r, format, k, subjects, a.fps)
  const uid = 'cam-' + digest([a.revision, r.c.id, route, k.seed]).replaceAll('/', '-'),
    c = motion(route, k, format, r.c.durationFrames, a.fps, uid)
  c.targetX = fr.tx
  c.targetY = fr.ty
  if (!manual && k.continuity === 'Match subject' && previous) {
    c.targetX = previous.targetX
    c.targetY = previous.targetY
  }
  c.focus = fr.focus
  c.maxZoom = fr.safeZoom
  if (k.reframe === 'Fit' || k.reframe === 'Blur') {
    c.fit = 'fit'
    c.poses = c.poses.map((p) => ({ ...p, x: 0, y: 0, rotation: 0, zoom: 1 }))
    c.shake.enabled = false
  }
  if (fr.move) c.speed = 1
  const now = Date.now()
  c.direction = {
    schemaVersion: 1,
    projectId: a.p.id,
    sequenceId: a.x.s.id,
    sceneId: r.sceneId,
    shotId: r.shotId,
    clipId: r.c.id,
    sourceRevision: a.revision,
    sourceClock: fr.move ? clockKey(r.c, a.fps) : undefined,
    startFrame: r.c.startFrame,
    endFrame: r.c.startFrame + c.duration,
    route,
    settings: k,
    target: fr.main?.id,
    subjects,
    confidence: clamp(fr.main?.confidence ?? 0.35),
    method: fr.move ? 'Tracking' : fr.main?.selected ? 'Manual' : fr.main ? 'Contrast' : 'Context',
    createdAt: now,
    updatedAt: now,
    depth,
    manual
  }
  return {
    camera: camera.parse(c),
    warnings: safety(r, c, format, a.fps, previous),
    status: 'Pending',
    format: { width: format.width, height: format.height }
  }
}
export const autoSafe = (p: CinematicCameraPlan) =>
  !p.warnings.some((w) => w.severity !== 'Info') && !!p.camera.direction && !p.camera.direction.manual
export async function batch(
  a: Analysis,
  k: Preferences,
  read: (r: Scene) => Promise<CameraSubject[]>,
  signal: AbortSignal,
  done: (r: Scene, p: CinematicCameraPlan | undefined, state: string) => void,
  format: Size = a.format,
  skip = new Set<string>(),
  resume = new Map<string, CinematicCameraPlan>()
) {
  let prev: Camera | undefined
  const results = new Map<string, CinematicCameraPlan>()
  for (const r of a.rows) {
    if (signal.aborted) {
      done(r, undefined, 'Cancelled')
      break
    }
    const old = resume.get(r.c.id)
    if (skip.has(r.c.id) || r.missing || r.locked || r.protected) {
      prev = old?.camera ?? r.c.camera
      done(r, old, r.missing ? 'Missing' : 'Locked')
      continue
    }
    if (old) {
      prev = old.camera
      results.set(r.c.id, old)
      done(r, old, 'Ready')
      continue
    }
    try {
      done(r, undefined, 'Analyzing')
      const found = await read(r)
      signal.throwIfAborted()
      done(r, undefined, 'Generating')
      const p = generate(a, r, k, found, undefined, prev, format)
      done(r, p, 'Validating')
      if (k.mode === 'Full Automatic' && autoSafe(p)) p.status = 'Approved'
      results.set(r.c.id, p)
      prev = p.camera
      done(r, p, 'Ready')
    } catch {
      done(r, undefined, signal.aborted ? 'Cancelled' : 'Failed')
      if (signal.aborted) break
    }
  }
  return results
}
