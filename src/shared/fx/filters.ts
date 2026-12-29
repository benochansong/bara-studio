import type { Effect } from '../mixer/schema'
import { bell, type Band } from './model'
import { centers, ten, slopes } from './registry'

export type Coeff = [number, number, number, number, number]
const identity: Coeff = [1, 0, 0, 0, 0]
export function coefficients(b: Band, hz: number): Coeff[] {
  if (!b.enabled || b.bypass) return []
  const { type: t, gain, q } = b
  const w = (2 * Math.PI * Math.min(b.frequency, hz * 0.499)) / hz,
    c = Math.cos(w),
    a = Math.sin(w) / (2 * q),
    v = 10 ** (gain / 40),
    u = v + 1,
    r = v - 1,
    h = 2 * Math.sqrt(v) * a
  const norm = (x: number, y: number, z: number, d = 1 + a, e = -2 * c, f = 1 - a): Coeff => [
    x / d,
    y / d,
    z / d,
    e / d,
    f / d
  ]
  switch (t) {
    case 'lowPass':
    case 'highPass': {
      const s = t === 'lowPass' ? 1 : -1
      const pair = norm((1 - s * c) / 2, s - c, (1 - s * c) / 2)
      const bank = Array<Coeff>(Math.floor(b.slope / 12)).fill(pair)
      if (b.slope % 12) {
        const k = Math.tan(w / 2),
          num = s === 1 ? k : 1
        bank.push(norm(num, s * num, 0, 1 + k, k - 1, 0))
      }
      return bank
    }
    case 'notch':
      return [norm(1, -2 * c, 1)]
    case 'allPass':
      return [norm(1 - a, -2 * c, 1 + a)]
    case 'bandPass':
      return [norm(a, 0, -a)]
    case 'lowShelf':
      return [
        !gain
          ? identity
          : norm(
              v * (u - r * c + h),
              2 * v * (r - u * c),
              v * (u - r * c - h),
              u + r * c + h,
              -2 * (r + u * c),
              u + r * c - h
            )
      ]
    case 'highShelf':
      return [
        !gain
          ? identity
          : norm(
              v * (u + r * c + h),
              -2 * v * (r + u * c),
              v * (u + r * c - h),
              u - r * c + h,
              2 * (r - u * c),
              u - r * c - h
            )
      ]
    default:
      return [!gain ? identity : norm(1 + a * v, -2 * c, 1 - a * v, 1 + a / v, -2 * c, 1 - a / v)]
  }
}
export function response(bank: Coeff[], hz: number, f: number) {
  const w = (2 * Math.PI * f) / hz,
    c = Math.cos(w),
    s = Math.sin(w),
    d = Math.cos(2 * w),
    e = Math.sin(2 * w)
  const mag = (a: number, b: number, h: number) => (a + b * c + h * d) ** 2 + (b * s + h * e) ** 2
  let power = 1
  for (const [x, y, z, a, b] of bank) power *= mag(x, y, z) / mag(1, a, b)
  return 10 * Math.log10(Math.max(1e-20, power))
}
export function design(f: Effect, hz: number): Coeff[] {
  const p = f.params!,
    k = f.type
  if (k === 'parametric') return f.bands!.flatMap((b) => coefficients(b, hz))
  if (k === 'highPass' || k === 'lowPass')
    return coefficients({ ...bell(p.frequency, 0, p.q, k), slope: slopes[p.slope] }, hz)
  if (k === 'graphic10' || k === 'graphic31')
    return (k === 'graphic10' ? ten : centers).flatMap((v, i) =>
      v >= hz / 2 ? [] : coefficients(bell(v, p['g' + i], k === 'graphic10' ? 1.414 : 4.32), hz)
    )
  if (k === 'deHum')
    return Array.from({ length: p.harmonics }, (_, i) => p.frequency * (i + 1))
      .filter((v) => v < hz / 2)
      .flatMap((v) =>
        coefficients(bell(v, 0, p.q, 'notch'), hz).map(([x, y, z, a, b]): Coeff => {
          const r = 10 ** (-p.reduction / 20)
          return [x * (1 - r) + r, y * (1 - r) + r * a, z * (1 - r) + r * b, a, b]
        })
      )
  if (k === 'bass')
    return [bell(p.sub, 0, 0.707, 'highPass'), bell(p.frequency, p.boost, 0.707, 'lowShelf')].flatMap((b) =>
      coefficients(b, hz)
    )
  if (k === 'clarity')
    return [
      bell(320, -p.mud),
      bell(3200, p.presence),
      bell(11000, p.air, 0.707, 'highShelf'),
      bell(p.resonance, -p.harsh, 3)
    ].flatMap((b) => coefficients(b, hz))
  return []
}
export class FilterBank {
  private state = new Float64Array(0)
  process(x: Float32Array, bank: Coeff[]) {
    if (this.state.length !== 4 * bank.length) this.state = new Float64Array(4 * bank.length)
    let n = 0
    for (const coeff of bank) {
      const [a, b, c, d, e] = coeff
      if (coeff === identity) {
        this.state.fill(0, n, n + 4)
        n += 4
        continue
      }
      let l = this.state[n],
        r = this.state[n + 1],
        ll = this.state[n + 2],
        rr = this.state[n + 3]
      for (let i = 0; i < x.length; i += 2) {
        const p = x[i],
          q = x[i + 1],
          y = p * a + l,
          z = q * a + r
        l = p * b - y * d + ll
        r = q * b - z * d + rr
        ll = p * c - y * e
        rr = q * c - z * e
        x[i] = y
        x[i + 1] = z
      }
      this.state[n++] = l
      this.state[n++] = r
      this.state[n++] = ll
      this.state[n++] = rr
    }
  }
}
export class Equalizer {
  private bank = new FilterBank()
  private low = new FilterBank()
  private last?: Effect
  private coeff: Coeff[] = []
  process(x: Float32Array, f: Effect, hz: number) {
    if (this.last !== f) {
      this.coeff = design(f, hz)
      this.last = f
    }
    this.bank.process(x, this.coeff)
    if (f.type === 'bass' && f.params!.harmonics) {
      const low = x.slice(),
        a = f.params!.harmonics / 100
      this.low.process(low, coefficients(bell(f.params!.frequency, 0, 0.707, 'lowPass'), hz))
      for (let i = 0; i < x.length; i++) x[i] += a * (Math.tanh(low[i] * 3) / 3 - low[i])
    }
  }
}
