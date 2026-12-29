import type { Effect } from '../mixer/schema'
import { fft } from './fft'
import { delayMs, type IR } from './model'
const B = 512
function bins() {
  return { r: new Float64Array(B * 2), i: new Float64Array(B * 2) }
}
function impulse(ir: IR | undefined, hz: number, norm: boolean) {
  let seed = 7
  const pcm = ir
    ? Float32Array.from({ length: Math.min(hz * 2, Math.ceil((ir.data.length * hz) / ir.hz)) }, (_, i) => {
        const t = (i * ir.hz) / hz,
          k = Math.floor(t)
        return ir.data[k] + ((ir.data[k + 1] ?? 0) - ir.data[k]) * (t - k)
      })
    : Float32Array.from({ length: Math.round(0.65 * hz) }, (_, i) => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        return i < hz * 0.012 ? 0 : (seed / 2 ** 31 - 1) * Math.exp((-11 * i) / hz) * 0.035
      })
  const gain = norm
    ? 1 /
      Math.sqrt(
        Math.max(
          0.0001,
          pcm.reduce((n, v) => n + v * v, 0)
        )
      )
    : 1
  return Array.from({ length: Math.ceil(pcm.length / B) }, (_, index) => {
    const v = bins()
    for (let k = 0; k < B; k++) v.r[k] = (pcm[index * B + k] || 0) * gain
    fft(v.r, v.i)
    return v
  })
}
// IPC structured-clones project values on each request. Equivalent kernels must keep their history.
function sameImpulse(a?: IR, b?: IR) {
  if (a === b) return true
  if (!a || !b || a.hz !== b.hz || a.data.length !== b.data.length) return false
  for (let i = 0; i < a.data.length; i++) if (a.data[i] !== b.data[i]) return false
  return true
}
// Uniform partitioned overlap-add. Input history is per channel, kernels are shared.
export class Convolution {
  private kernel: ReturnType<typeof bins>[] = []
  private hist: ReturnType<typeof bins>[][] = []
  private tmp = bins()
  private out = new Float32Array(4 * B)
  private slot = 0
  private index = 0
  private norm = -1
  private ir?: IR
  process(x: Float32Array, f: Effect, hz: number) {
    if (this.norm !== f.params!.normalize || !sameImpulse(this.ir, f.ir)) {
      this.norm = f.params!.normalize
      this.kernel = impulse(f.ir, hz, !!this.norm)
      this.hist = [this.kernel.map(bins), this.kernel.map(bins)]
      this.index = this.slot = 0
      this.out.fill(0)
    }
    this.ir = f.ir
    const { out, hist, kernel, tmp } = this
    for (let i = 0; i < x.length; i++) {
      hist[this.index & 1][this.slot].r[this.index >> 1] = x[i]
      x[i] = out[this.index]
      if (++this.index < 2 * B) continue
      this.index = 0
      out.copyWithin(0, 2 * B)
      out.fill(0, 2 * B)
      for (let c = 0; c < 2; c++) {
        const v = hist[c][this.slot]
        v.r.fill(0, B)
        v.i.fill(0)
        fft(v.r, v.i)
        tmp.r.fill(0)
        tmp.i.fill(0)
        for (let k = 0; k < kernel.length; k++) {
          const h = kernel[k],
            a = hist[c][(this.slot - k + kernel.length) % kernel.length]
          for (let j = 0; j < 2 * B; j++) {
            tmp.r[j] += h.r[j] * a.r[j] - h.i[j] * a.i[j]
            tmp.i[j] += h.r[j] * a.i[j] + h.i[j] * a.r[j]
          }
        }
        fft(tmp.r, tmp.i, true)
        for (let j = 0; j < 2 * B; j++) out[2 * j + c] += tmp.r[j]
      }
      this.slot = (this.slot + 1) % kernel.length
    }
  }
}
export class Line {
  private data: Float32Array
  private pos = 0
  constructor(size: number) {
    this.data = new Float32Array(Math.ceil(size) + 3)
  }
  tap(n: number) {
    const k = Math.max(1, n),
      i = Math.floor(k),
      d = this.data,
      j = (this.pos + d.length - i) % d.length
    return d[j] + (d[j ? j - 1 : d.length - 1] - d[j]) * (k - i)
  }
  push(x: number) {
    this.data[this.pos] = x
    if (++this.pos === this.data.length) this.pos = 0
  }
}
export class Echo {
  private lines: Line[] = []
  private tone = [0, 0]
  private times = [0, 0]
  process(x: Float32Array, f: Effect, hz: number) {
    const p = f.params!,
      a = (delayMs(p) * hz) / 1000,
      b = (delayMs(p, true) * hz) / 1000
    if (!this.lines.length) {
      this.lines = [new Line(hz * 2), new Line(hz * 2)]
      this.times = [a, b]
    }
    const [l, r] = this.lines,
      k = 1 - Math.exp((-2 * Math.PI * p.tone) / hz),
      spread = p.spread / 200,
      fb = Math.min(0.94, p.feedback / 100),
      cross = f.type === 'pingPong',
      multi = f.type === 'multiTap'
    for (let i = 0; i < x.length; i += 2) {
      this.times[0] += (a - this.times[0]) * 0.005
      this.times[1] += (b - this.times[1]) * 0.005
      const u = l.tap(this.times[0]),
        v = r.tap(this.times[1])
      this.tone[0] += k * (u - this.tone[0])
      this.tone[1] += k * (v - this.tone[1])
      const left = this.tone[0],
        right = this.tone[1]
      l.push((cross ? (x[i] + x[i + 1]) * 0.5 : x[i]) + fb * (cross ? right : left))
      r.push((cross ? 0 : x[i + 1]) + fb * (cross ? left : right))
      const mid = (left + right) * 0.5,
        side = (left - right) * spread
      x[i] = mid + side + (multi ? 0.4 * l.tap(this.times[0] * 0.5 + 1) : 0)
      x[i + 1] = mid - side + (multi ? 0.35 * r.tap(this.times[1] * 0.75 + 1) : 0)
    }
  }
}
export class Room {
  private early: Line[] = []
  private delay: Line[] = []
  private state = new Float64Array(8)
  private lo = [0, 0]
  private hi = [0, 0]
  process(x: Float32Array, f: Effect, hz: number) {
    const p = f.params!,
      pre = (p.preDelay * hz) / 1000,
      damp = p.damping * 0.0095,
      early = p.early / 100,
      width = p.width / 200,
      diff = p.diffusion / 100
    const lengths = [0.0297, 0.0371, 0.0411, 0.0437, 0.0307, 0.0389, 0.0421, 0.0451].map((t) =>
      Math.round(hz * t * (0.42 + p.size * 0.015))
    )
    const fb = lengths.map((n) => 10 ** ((-3 * n) / (hz * p.decay))),
      low = 1 - Math.exp((-2 * Math.PI * p.low) / hz),
      high = 1 - Math.exp((-2 * Math.PI * p.high) / hz)
    if (!this.early.length) {
      this.early = [new Line(hz * 0.29), new Line(hz * 0.29)]
      this.delay = lengths.map(() => new Line(hz * 0.1))
    }
    for (let i = 0; i < x.length; i += 2) {
      for (let c = 0; c < 2; c++) {
        this.lo[c] += low * (x[i + c] - this.lo[c])
        this.hi[c] += high * (x[i + c] - this.lo[c] - this.hi[c])
        const line = this.early[c]
        line.push(this.hi[c])
        const a = line.tap(pre + 1)
        let y = early * (0.7 * a + 0.3 * line.tap(pre + hz * (0.009 + c * 0.003)))
        for (let k = 4 * c; k < 4 * c + 4; k++) {
          const v = this.delay[k].tap(lengths[k])
          this.state[k] = v + (this.state[k] - v) * damp
          this.delay[k].push(a + this.state[k] * fb[k])
          y += v * (k % 4 === 0 ? 0.43 : 0.28 * diff)
        }
        x[i + c] = y
      }
      const mid = 0.5 * (x[i] + x[i + 1]),
        side = width * (x[i] - x[i + 1])
      x[i] = mid + side
      x[i + 1] = mid - side
    }
  }
}
