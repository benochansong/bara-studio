export type Level = {
  left: number
  right: number
  rmsL: number
  rmsR: number
  correlation: number | null
  monoLoss: number | null
  width: number | null
  overload: boolean
}
export type Frame = Record<string, Level>
export function level(x: Float32Array, from = 0, to = x.length): Level {
  let left = 0,
    right = 0,
    l2 = 0,
    r2 = 0,
    cross = 0
  for (let i = from; i < to; i += 2) {
    const a = x[i],
      b = x[i + 1]
    left = Math.max(left, Math.abs(a))
    right = Math.max(right, Math.abs(b))
    l2 += a * a
    r2 += b * b
    cross += a * b
  }
  if (!Number.isFinite(l2 + r2)) throw Error('nonfinite')
  const n = Math.max(1, (to - from) / 2),
    energy = l2 + r2
  const correlation = l2 > 1e-14 && r2 > 1e-14 ? Math.min(1, Math.max(-1, cross / Math.sqrt(l2 * r2))) : null
  const mid = energy ? Math.max(0, 0.5 + cross / energy) : 0
  return {
    left,
    right,
    rmsL: Math.sqrt(l2 / n),
    rmsR: Math.sqrt(r2 / n),
    correlation,
    monoLoss: energy > 1e-14 ? 10 * Math.log10(Math.max(1e-12, mid)) : null,
    width: energy > 1e-14 ? Math.sqrt(Math.max(0, 1 - mid)) : null,
    overload: Math.max(left, right) >= 1
  }
}
export const marks = [-120, -60, -48, -36, -24, -18, -12, -9, -6, -3, 0, 3, 6, 9, 12, 24]
const stops = [0, 0.045, 0.095, 0.155, 0.23, 0.31, 0.4, 0.47, 0.54, 0.62, 0.71, 0.79, 0.86, 0.92, 0.98, 1]
function convert(n: number, x: number[], y: number[]) {
  const j = x.findIndex((a) => n <= a)
  if (j <= 0) return j === 0 ? y[0] : y[y.length - 1]
  return y[j - 1] + ((y[j] - y[j - 1]) * (n - x[j - 1])) / (x[j] - x[j - 1])
}
export const position = (db: number) => convert(db, marks, stops)
export const decibels = (pos: number) => convert(pos, stops, marks)
export const stepped = (value: number, fine = false) =>
  value < -60 ? -120 : Math.min(24, Math.round(value * (fine ? 10 : 2)) / (fine ? 10 : 2))
