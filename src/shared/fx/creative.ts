import type { Effect } from '../mixer/schema'
import { amp } from './dynamics'
import { Line } from './space'
const random = (i: number) => Math.sin(Math.sin(i * 71.8) * 4153)
function wave(x: number, k: number) {
  const t = x - Math.floor(x)
  switch (k) {
    case 1:
      return 4 * Math.abs(t - 0.5) - 1
    case 2:
      return t < 0.5 ? 1 : -1
    case 3:
      return 2 * t - 1
    case 4: {
      const a = random(Math.floor(x))
      return a + (random(Math.floor(x) + 1) - a) * t * t * (3 - 2 * t)
    }
    default:
      return Math.sin(2 * Math.PI * t)
  }
}
export class Motion {
  private lines: Line[] = []
  private stage = new Float64Array(8)
  private prev = [0, 0]
  process(x: Float32Array, f: Effect, hz: number, start: number) {
    const p = f.params!,
      d = p.depth / 100,
      t = (p.time * hz) / 1000,
      fb = Math.min(0.92, p.feedback / 100),
      k = f.type
    if (!this.lines.length) this.lines = [new Line(0.1 * hz), new Line(0.1 * hz)]
    for (let i = 0; i < x.length; i++) {
      const c = i & 1,
        a = wave(((start + (i >> 1)) * p.rate) / hz + (p.phase + c * p.offset) / 360, p.wave)
      if (k === 'tremolo' || k === 'autoPan')
        x[i] *= k === 'autoPan' ? Math.sqrt(1 + d * a) : 1 - (d * (1 - a)) / 2
      else if (k === 'phaser') {
        const w = Math.tan(Math.PI * Math.min(0.45, (900 * 2 ** (a * d * 2)) / hz)),
          v = (w - 1) / (w + 1)
        let y = x[i] + fb * this.prev[c]
        for (let n = c * 4; n < c * 4 + 4; n++) {
          const z = v * y + this.stage[n]
          this.stage[n] = y - v * z
          y = z
        }
        x[i] = this.prev[c] = y
      } else {
        const line = this.lines[c]
        let y = line.tap(t * (1 + d * a * (k === 'vibrato' ? 0.18 : 0.65)))
        if (k === 'chorus') y = 0.6 * y + 0.4 * line.tap(t * (1.4 - 0.4 * d * a))
        line.push(x[i] + fb * y)
        x[i] = k === 'rotary' ? y * (0.75 + 0.25 * a * d) : y
      }
    }
  }
}
export class Color {
  private held = [0, 0]
  private stage = [0, 0]
  private last = [0, 0]
  private low = [0, 0]
  process(x: Float32Array, f: Effect, hz: number, start: number) {
    const p = f.params!,
      k = f.type,
      over = f.quality === 'high' ? 4 : 2,
      v = amp(p.drive),
      w = amp(p.threshold),
      steps = 2 ** (p.bits - 1),
      a = p.character / 100
    const lp = 1 - Math.exp((-Math.PI * 0.8) / over),
      tone = 1 - Math.exp((-Math.PI * 2 * p.tone) / (hz * over))
    for (let i = 0; i < x.length; i++) {
      const c = i & 1
      if (k === 'crusher') {
        x[i] = Math.round(x[i] * steps) / steps
        continue
      }
      if (k === 'decimate') {
        const n = start + (i >> 1)
        if (Math.floor((n * p.sampleRate) / hz) !== Math.floor(((n - 1) * p.sampleRate) / hz))
          this.held[c] = x[i]
        x[i] = this.held[c]
        continue
      }
      const before = this.last[c]
      this.last[c] = x[i]
      for (let j = 1; j <= over; j++) {
        const u = v * (before + ((x[i] - before) * j) / over)
        let y: number
        switch (k) {
          case 'softClip':
            y = w * Math.tanh(u / w)
            break
          case 'hardClip':
            y = Math.min(w, Math.max(-w, u))
            break
          case 'overdrive':
            y = (2 / Math.PI) * Math.atan(u * (1 + 5 * a))
            break
          case 'distortion':
            y = Math.min(1, Math.max(-1, u * (1 + 8 * a)))
            break
          case 'tube':
            y = (Math.tanh(u + 0.6 * a) - Math.tanh(0.6 * a)) / (1 + a * 0.6)
            break
          case 'tape':
            y = u / (1 + Math.abs(u) * (1 + a))
            break
          default:
            y = Math.tanh(u * (1 + a))
        }
        this.low[c] += lp * (y - this.low[c])
        this.stage[c] += tone * (this.low[c] - this.stage[c])
      }
      x[i] = this.stage[c]
    }
  }
}
