import { FilterBank, type Coeff } from './filters'
import { db } from './dynamics'
// K-weighting, 400 ms stereo energy blocks, 75% overlap and two-pass gate.
function weighting(hz: number): Coeff[] {
  const k = Math.tan((Math.PI * 1681.974450955533) / hz),
    q = 0.7071752369554196,
    h = 10 ** (3.999843853973347 / 20),
    b = h ** 0.4996667741545416
  const a = 1 + k / q + k * k
  const v = Math.tan((Math.PI * 38.13547087602444) / hz),
    w = 0.5003270373238773,
    u = 1 + v / w + v * v
  return [
    [
      (h + (b * k) / q + k * k) / a,
      (2 * (k * k - h)) / a,
      (h - (b * k) / q + k * k) / a,
      (2 * (k * k - 1)) / a,
      (1 - k / q + k * k) / a
    ],
    [1, -2, 1, (2 * (v * v - 1)) / u, (1 - v / w + v * v) / u]
  ]
}
export function integrated(input: Float32Array, hz: number): number | null {
  const step = Math.round(hz * 0.1),
    n = step * 4
  if (input.length < 2 * n) return null
  const x = input.slice()
  new FilterBank().process(x, weighting(hz))
  const energy: number[] = []
  const level = (power: number) => -0.691 + db(Math.sqrt(power))
  for (let i = 0; i + 2 * n <= x.length; i += step * 2) {
    let total = 0
    for (let j = i; j < i + 2 * n; j++) total += x[j] ** 2
    if (level(total / n) > -70) energy.push(total / n)
  }
  if (!energy.length) return null
  const average = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length
  const gate = average(energy) * 0.1
  return level(average(energy.filter((v) => v >= gate)))
}
