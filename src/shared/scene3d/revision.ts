import type { Scene, Edit } from './model'
function equal(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b)
}
export function compatible(a: Scene, b: Scene) {
  const signature = (s: Scene) => [
    s.sourceApplication,
    s.sourceProjectId,
    s.sceneId,
    s.frameRateNumerator,
    s.frameRateDenominator,
    s.endFrame,
    s.resolution,
    s.handedness,
    s.unitScale,
    s.upAxis,
    s.entities.map((o) => [o.id, o.type, o.parentId]),
    s.cameras.map((c) => c.id),
    s.shots.map((c) => [c.id, c.cameraId]),
    s.renderPasses.map((p) => p.kind)
  ]
  return equal(signature(a), signature(b))
}
export function mergeRevision(a: Scene, b: Scene, e: Edit, base: Edit): Edit {
  const cameras = base.cameras.map((c) => {
    const old = a.cameras.find((v) => v.id === c.id),
      mine = e.cameras.find((v) => v.id === c.id)
    return mine && !equal(old, mine) ? mine : c
  })
  for (const c of e.cameras)
    if (!cameras.some((v) => v.id === c.id) && !a.cameras.some((v) => v.id === c.id)) cameras.push(c)
  const shots = equal(a.shots, e.shots)
    ? base.shots
    : e.shots.filter((v) => v.start < b.endFrame && cameras.some((c) => c.id === v.cameraId))
  const overrides = { ...base.overrides }
  for (const [id, o] of Object.entries(e.overrides)) {
    if (!b.entities.some((n) => n.id === id)) {
      overrides[id] = o
      continue
    }
    const prev = a.annotations.find((n) => n.target === id)
    if (prev && prev.label === o.label && prev.from === o.from && prev.to === o.to) {
      const copy = { ...o }
      delete copy.label
      delete copy.from
      delete copy.to
      overrides[id] = { ...copy, ...overrides[id] }
    } else overrides[id] = o
  }
  return {
    ...e,
    cameras,
    shots: shots.length ? shots : base.shots,
    overrides,
    background: e.background === a.environment.background ? base.background : e.background,
    passes: b.renderPasses.map((_, i) => e.passes?.[i] ?? 1)
  }
}
