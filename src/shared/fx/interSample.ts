// Four phases over 32 samples. Phase 0 is the original grid.
// Each fractional phase is DC-normalized after applying the Blackman window.
const taps = 32
const phases = [0.25, 0.5, 0.75].map((phase) => {
  const h = Float64Array.from({ length: taps }, (_, j) => {
    const t = j - (taps / 2 - 1) - phase,
      x = Math.PI * t
    return (Math.sin(x) / x) * (0.42 + 0.5 * Math.cos(x / 16) + 0.08 * Math.cos(x / 8))
  })
  const dc = h.reduce((a, b) => a + b, 0)
  return h.map((v) => v / dc)
})
export class InterSample {
  private line = new Float64Array(taps * 2)
  private index = 0
  push(x: number) {
    const v = this.line
    v[this.index] = v[this.index + taps] = x
    this.index = (this.index + 1) % taps
    let max = Math.abs(x)
    for (const h of phases) {
      let y = 0
      for (let i = 0; i < taps; i++) y += v[this.index + i] * h[i]
      max = Math.max(max, Math.abs(y))
    }
    return max
  }
}
export const peakLatency = taps
