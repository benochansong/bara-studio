import { radians } from '../camera/optics'
import type { Params } from './model'
// Invert a pinhole projection for two rotating planes. Local U runs across the rotation axis.
export function planes(id: number, o: Params, u: number) {
  const lens = (1 / (2 * Math.tan(radians(o.fov) / 2)) + 0.52) / Math.max(0.015, o.perspective)
  const turn = o.reverse ? -1 : 1
  return [false, true].map((incoming) => {
    const cube = id === 58,
      flip = id === 59
    const phi = turn * (flip ? Math.PI : Math.PI / 2) * (u - (incoming ? 1 : 0)),
      cs = Math.cos(phi),
      sn = Math.sin(phi)
    const hinge = cube ? 0.5 : 0
    const x = -hinge * sn,
      z = hinge * (1 - cs) + o.depth * Math.sin(Math.PI * u) * 0.45
    const shift = cube || flip ? 0 : (incoming ? 1 - u : -u) * turn * 0.82
    const face = lens * cs + z * cs + (x + shift) * sn > 0
    return {
      incoming,
      face,
      shade: 1 - o.shadow * (1 - Math.max(0, cs)),
      project: (a: number, b: number) => {
        if (!face) return
        const div = lens * cs + a * sn
        if (Math.abs(div) < 1e-7) return
        const s = (a * (lens + z) - lens * (x + shift)) / div
        const depth = lens + z - s * sn
        const t = (b * depth) / lens
        if (depth <= 0 || Math.abs(s) > 0.500001 || Math.abs(t) > 0.500001) return
        return { s: s + 0.5, t: t + 0.5, depth }
      }
    }
  })
}
