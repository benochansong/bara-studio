// Interleaved bins [minL, maxL, rmsL, minR, maxR, rmsR, count] in source sample units.
export const stride = 7
export const levels = [1, 16, 64, 256, 1024, 4096, 16384, 65536, 262144, 1048576]
export const resolution = (perPixel: number) => levels.filter((x) => x <= perPixel).at(-1) ?? 1
export function bins(x: Float32Array, size: number) {
  const dest = new Float32Array(stride * Math.ceil(x.length / (2 * size)))
  for (let a = 0, b = 0; a < x.length; a += 2 * size, b += stride) {
    const end = Math.min(a + size * 2, x.length),
      count = (end - a) / 2
    for (let ch = 0; ch < 2; ch++) {
      let min = Infinity,
        max = -Infinity,
        sum = 0
      for (let i = a + ch; i < end; i += 2) {
        const v = x[i]
        min = Math.min(min, v)
        max = Math.max(max, v)
        sum += v * v
      }
      if (!Number.isFinite(sum)) throw Error('invalid PCM')
      const k = b + 3 * ch
      dest[k] = min
      dest[k + 1] = max
      dest[k + 2] = Math.sqrt(sum / count)
    }
    dest[b + 6] = count
  }
  return dest
}
export function combine(x: Float32Array, factor = 4) {
  const out = new Float32Array(stride * Math.ceil(x.length / (stride * factor)))
  for (let a = 0, b = 0; a < x.length; a += stride * factor, b += stride) {
    for (let ch = 0; ch <= 3; ch += 3) {
      let lo = Infinity,
        hi = -Infinity,
        sum = 0,
        n = 0
      for (let i = a; i < Math.min(x.length, a + stride * factor); i += stride) {
        const k = i + ch,
          count = x[i + 6]
        lo = Math.min(lo, x[k])
        hi = Math.max(hi, x[k + 1])
        sum += x[k + 2] ** 2 * count
        n += count
      }
      out[b + ch] = lo
      out[b + ch + 1] = hi
      out[b + ch + 2] = Math.sqrt(sum / n)
      out[b + 6] = n
    }
  }
  return out
}
export function measure(data: Float32Array) {
  const summary = combine(data, Math.max(1, data.length / stride))
  const peak = (ch: number) => Math.max(Math.abs(summary[ch] ?? 0), Math.abs(summary[ch + 1] ?? 0))
  return {
    peak: Math.max(peak(0), peak(3)),
    rms: Math.hypot(summary[2] ?? 0, summary[5] ?? 0) / Math.SQRT2,
    count: summary[6] ?? 0,
    left: peak(0),
    right: peak(3),
    rmsL: summary[2] ?? 0,
    rmsR: summary[5] ?? 0
  }
}
export type Stats = ReturnType<typeof measure>
export const silenceDefaults = {
  threshold: -40,
  minimum: 500,
  padding: 100,
  sound: 90,
  attack: 15,
  release: 50,
  pre: 0,
  post: 0,
  channel: 'both' as 'both' | 'left' | 'right' | 'average'
}
export type Detection = typeof silenceDefaults
export function detectSilence(data: Float32Array, hz: number, cfg: Detection = silenceDefaults) {
  const floor = 10 ** (cfg.threshold / 20),
    ms = hz / 1000
  const ranges: [number, number][] = []
  let t = 0,
    quiet = -1,
    sound = -1
  const keep = (end: number) => {
    const a = quiet + Math.round((cfg.padding + cfg.post + cfg.release) * ms),
      b = end - Math.round((cfg.padding + cfg.pre + cfg.attack) * ms)
    if (end - quiet >= cfg.minimum * ms && b > a) ranges.push([a, b])
  }
  for (let i = 0; i < data.length; i += stride) {
    const l = data[i + 2],
      r = data[i + 5]
    const amp =
      cfg.channel === 'left'
        ? l
        : cfg.channel === 'right'
          ? r
          : cfg.channel === 'average'
            ? Math.hypot(l, r) / Math.SQRT2
            : Math.max(l, r)
    if (amp < floor * (quiet < 0 ? 1 : 1.3)) {
      if (quiet < 0) quiet = t
      sound = -1
    } else if (quiet >= 0) {
      if (sound < 0) sound = t
      if (amp > floor * 6 || t + data[i + 6] - sound >= Math.max(cfg.sound, cfg.attack) * ms) {
        keep(sound)
        quiet = -1
        sound = -1
      }
    }
    t += data[i + 6]
  }
  if (quiet >= 0) keep(sound >= 0 ? sound : t)
  return ranges
}
