import { InterSample } from './interSample'
import type { Effect } from '../mixer/schema'
import { bell, latency } from './model'
import { FilterBank, coefficients } from './filters'
export const amp = (v: number) => 10 ** (v / 20)
export const db = (v: number) => 20 * Math.log10(Math.max(1e-9, v))
const decay = (ms: number, hz: number) => Math.exp(-1000 / (ms * hz))
function knee(x: number, w: number) {
  return x <= -w / 2 ? 0 : x >= w / 2 ? x : (x + w / 2) ** 2 / (2 * w)
}
export function reduction(level: number, p: Record<string, number>) {
  return knee(level - p.threshold, p.knee) * (1 - 1 / p.ratio)
}
export function makeup(p: Record<string, number>) {
  return p.makeup + (p.autoMakeup ? Math.min(18, reduction(0, p) * 0.5) : 0)
}
export class Dynamics {
  private oversample?: InterSample[]
  private filter = new FilterBank()
  private squared = [0, 0]
  private env = [0, 0]
  private opened = [false, false]
  private hold = [0, 0]
  private ring = new Float32Array(0)
  private pos = 0
  private peak = [0, 0]
  gr = 0
  status = ''
  events = 0
  marks: number[] = []
  process(x: Float32Array, f: Effect, hz: number) {
    const k = f.type,
      p = f.params!
    this.gr = 0
    this.marks.length = 0
    if (k === 'limiter' || k === 'deClick') return this.buffered(x, f, hz)
    const comp = k === 'compressor',
      gate = k === 'gate',
      door = gate || k === 'expander',
      split = k === 'deEsser' || k === 'dePop'
    const atk = decay(p.attack ?? 1, hz),
      rel = decay(p.release, hz),
      rms = decay(12, hz),
      post = comp ? makeup(p) : 0,
      link = p.link ?? 1
    let band = x
    if (comp && f.anticipationMs) {
      const delay = 2 * latency(f, hz)
      if (delay) {
        if (this.ring.length !== delay) {
          this.ring = new Float32Array(delay)
          this.pos = 0
        }
        band = x.slice()
        for (let j = 0; j < x.length; j++) {
          x[j] = this.ring[this.pos]
          this.ring[this.pos] = band[j]
          if (++this.pos === delay) this.pos = 0
        }
      }
    }
    if (split || p.sidechain) {
      band = x.slice()
      this.filter.process(
        band,
        coefficients(
          {
            ...bell(
              p.sidechain || p.frequency,
              0,
              p.q ?? 0.707,
              split ? (k === 'dePop' ? 'lowPass' : 'bandPass') : 'highPass'
            ),
            slope: k === 'dePop' ? 6 : 12
          },
          hz
        )
      )
    }
    const hold = Math.round((p.hold * hz) / 1000)
    for (let i = 0; i < x.length; i += 2) {
      for (let c = 0; c < (link ? 1 : 2); c++) {
        const j = i + c
        let a = link ? Math.max(Math.abs(band[i]), Math.abs(band[i + 1])) : Math.abs(band[j])
        if (p.detection) {
          this.squared[c] = rms * this.squared[c] + (1 - rms) * a * a
          a = Math.sqrt(this.squared[c])
        }
        const level = db(a)
        let g = 0
        if (comp) g = reduction(level, p)
        else if (door) {
          if (level >= p.threshold - (this.opened[c] ? p.hysteresis : 0)) {
            this.opened[c] = true
            this.hold[c] = hold
            this.status = 'Open'
          } else if (this.hold[c] > 0) {
            this.hold[c]--
            this.status = 'Hold'
          } else {
            this.opened[c] = false
            g = gate ? p.range : Math.min(p.range, knee(p.threshold - level, p.knee) * (p.ratio - 1))
            this.status = this.env[c] + 0.05 < g ? 'Closing' : 'Closed'
          }
        } else g = Math.min(p.range, Math.max(0, level - p.threshold))
        const smooth = (door ? g < this.env[c] : g > this.env[c]) ? atk : rel
        const amount = (this.env[c] = g + (this.env[c] - g) * smooth)
        this.gr = Math.max(this.gr, amount)
        const v = amp(post - amount) - 1
        if (split && !p.band) {
          x[j] += v * band[j]
          if (link) x[j + 1] += v * band[j + 1]
        } else {
          x[j] *= 1 + v
          if (link) x[j + 1] *= 1 + v
        }
      }
    }
  }
  private buffered(x: Float32Array, f: Effect, hz: number) {
    const p = f.params!,
      n = latency(f, hz),
      click = f.type === 'deClick'
    if (this.ring.length !== 2 * (n + 1)) {
      this.ring = new Float32Array(2 * (n + 1))
      this.pos = 0
    }
    const line = this.ring,
      ceiling = amp(p.ceiling - (f.truePeak ? 0.7 : 0)),
      boost = amp(p.ceiling - p.threshold),
      rel = decay(p.release, hz),
      thr = amp(p.threshold)
    for (let i = 0; i < x.length; i += 2) {
      let left = Math.abs(x[i]),
        right = Math.abs(x[i + 1])
      if (f.truePeak) {
        this.oversample ??= [new InterSample(), new InterSample()]
        left = this.oversample[0].push(x[i])
        right = this.oversample[1].push(x[i + 1])
      }
      line[this.pos] = x[i]
      line[this.pos + 1] = x[i + 1]
      this.pos = (this.pos + 2) % line.length
      for (let c = 0; c < 2; c++) {
        const j = i + c,
          index = this.pos + c
        let v = line[index]
        if (click) {
          const before = this.env[c],
            jump = Math.abs(v - before)
          if (jump > thr && jump > (1.05 + (100 - p.sensitivity) * 0.045) * this.peak[c]) {
            for (let l = 1; l <= p.length; l++) {
              const edge = line[(index + 2 * l) % line.length]
              if (Math.abs(edge - before) > jump * 0.32) continue
              // Optional right padding smooths the return from a short discontinuity.
              const span = l + (f.padding ?? 0),
                end = line[(index + 2 * span) % line.length]
              for (let m = 0; m < span; m++) {
                const target = (index + 2 * m) % line.length
                line[target] +=
                  ((before + ((end - before) * (m + 1)) / (span + 1) - line[target]) *
                    (m < l ? 1 : (span - m) / (span - l + 1)) *
                    p.strength) /
                  100
              }
              this.events++
              if (this.marks.length < 256 && this.marks.at(-1) !== i >> 1) this.marks.push(i >> 1)
              v = line[index]
              break
            }
          }
          this.peak[c] = Math.max(Math.abs(before - v), 0.993 * this.peak[c])
          this.env[c] = v
          x[j] = v
        } else {
          const a = boost * (p.link ? Math.max(left, right) : c ? right : left)
          if (a >= this.peak[c]) {
            this.peak[c] = a
            this.hold[c] = n
          } else if (this.hold[c] > 0) this.hold[c]--
          else this.peak[c] = Math.max(a, this.peak[c] * rel)
          const gain = Math.min(
            1,
            ceiling /
              Math.max(
                1e-12,
                this.peak[c],
                boost * Math.abs(v),
                p.link ? boost * Math.abs(line[index + 1]) : 0
              )
          )
          this.gr = Math.max(this.gr, 1 - gain)
          x[j] = v * boost * gain
          if (p.link) {
            x[j + 1] = line[index + 1] * boost * gain
            break
          }
        }
      }
    }
    if (!click) this.gr = -db(1 - this.gr)
  }
}
