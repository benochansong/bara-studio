import type { Transition } from './model'
import { radians } from '../camera/optics'
import { mask, noise, smooth } from './mask'
import { planes } from './projection'
import { clamp } from './timing'
export const rgb = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))

export function raster(
  dst: CanvasRenderingContext2D,
  a: HTMLCanvasElement,
  b: HTMLCanvasElement,
  t: Transition,
  u: number
) {
  const w = a.width,
    h = a.height,
    A = a.getContext('2d')!.getImageData(0, 0, w, h).data,
    B = b.getContext('2d')!.getImageData(0, 0, w, h).data
  const image = dst.createImageData(w, h),
    out = image.data,
    o = t.parameters,
    id = t.presetId,
    k = Math.sin(Math.PI * u),
    min = Math.min(w, h)
  const mix = o.intensity,
    seed = t.seed + Math.floor(u * o.frequency),
    sign = o.reverse ? -1 : 1
  const color = rgb(o.color),
    bg = rgb(o.background),
    shape = mask(id, o, w, h, u),
    fov = planes(id, o, u)
  const rad = radians(o.angle),
    cs = Math.cos(rad),
    sn = Math.sin(rad)
  const feather = Math.max(0.00001, o.feather),
    bw = o.border * 0.2
  const pix = (x: number, y: number) =>
    4 * (clamp(Math.floor(y), 0, h - 1) * w + clamp(Math.floor(x), 0, w - 1))
  const pixel = Math.max(1, (o.pixel * min) / 540),
    block = Math.max(1, (o.block * min) / 540)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const j = (y * w + x) * 4,
        X = (x + 0.5) / w - 0.5,
        Y = (y + 0.5) / h - 0.5
      let alpha = u,
        ix = j,
        iy = j,
        border = 0,
        bright = 0,
        split = 0
      if (id >= 58) {
        const vertical = o.axis === 'x'
        let near = Infinity,
          which = 0,
          idx = -1
        for (let i = 0; i < 2; i++) {
          const q = fov[i].project(vertical ? Y : X, vertical ? X : Y)
          if (q && q.depth < near) {
            idx = pix((vertical ? q.t : q.s) * w, (vertical ? q.s : q.t) * h)
            near = q.depth
            which = i
          }
        }
        const src = which ? B : A
        const a0 = (1 - mix) * (1 - u) * A[j + 3],
          b0 = (1 - mix) * u * B[j + 3],
          fg = mix * (idx < 0 ? 255 : src[idx + 3]),
          sum = a0 + b0 + fg
        for (let ch = 0; ch < 3; ch++) {
          const projected = idx < 0 ? bg[ch] : src[idx + ch] * fov[which].shade
          out[j + ch] = sum ? (fg * projected + a0 * A[j + ch] + b0 * B[j + ch]) / sum : 0
        }
        out[j + 3] = sum
        continue
      }
      if (id === 7) {
        const l = (0.2126 * B[j] + 0.7152 * B[j + 1] + 0.0722 * B[j + 2]) / 255
        alpha = smooth((u * (1 + feather) - (o.invert ? 1 - l : l)) / feather)
      } else if (id >= 21 && id <= 30) {
        const d = u * (1 + feather + bw * 2) - feather * 0.5 - bw - shape(x + 0.5, y + 0.5) / min
        alpha = smooth(0.5 + d / feather)
        if (bw) border = smooth((bw - Math.abs(d)) / Math.min(feather, bw) + 0.5)
      } else if (id === 52) {
        const scale = 1 + sign * o.distortion * 3 * (X * X + Y * Y) * k * mix
        ix = iy = pix((0.5 + X * scale) * w, (0.5 + Y * scale) * h)
      } else if (id >= 54 && id <= 57) {
        const gx = Math.floor(x / pixel),
          gy = Math.floor(y / block)
        const hash = noise(gx, gy, seed),
          shift = noise(0, gy, seed) - 0.5
        const band = noise(1, gy, seed) < o.noise + 0.13
        const dx = sign * k * o.distortion * mix * w * 0.38
        if (id === 56) {
          const threshold = noise(gx, Math.floor(y / pixel), t.seed)
          alpha = smooth(0.5 + (u - (o.reverse ? 1 - threshold : threshold)) / 0.045)
        } else if (id === 55) {
          split = sign * Math.round(k * mix * w * o.rgb * 0.23)
        } else {
          const offset =
            id === 54
              ? band
                ? shift * dx
                : 0
              : Math.sin(gy * 0.13 + u * o.frequency) * dx * 0.31 + dx * (hash - 0.5) * o.noise
          const yy = id === 57 ? y + Math.round((hash - 0.5) * o.block * k * mix * o.distortion) : y
          ix = pix(x + offset, yy)
          iy = pix(x - offset, yy)
          alpha = clamp(u + (hash - 0.5) * o.noise * k)
          split = band ? Math.round(k * mix * w * o.rgb * 0.11) : 0
        }
      } else if (id >= 44 && id <= 48) {
        const pos = sign * (X * cs + Y * sn)
        const jitter = o.noise * (noise(x, y, seed) - 0.5)
        const width = 0.02 + o.spread * 0.7
        const light =
          id === 44
            ? Math.exp(-((pos + 0.53 - u * 0.43) ** 2 + Y * Y * 0.4) / width)
            : id === 45
              ? Math.exp(-(((pos + 0.9 - 1.8 * u) * 4) ** 2) / width)
              : id === 46
                ? k ** 6
                : id === 47
                  ? smooth((0.6 - Math.hypot(pos - 0.38, Y) + jitter * 2) / width)
                  : 0.5 + (0.5 * B[j + 1]) / 255
        bright = clamp((light * (0.5 + o.glow) + jitter * 0.24) * o.exposure * k * mix)
        if (id === 47) alpha = smooth(u * 1.45 - 0.23 + pos * 0.48 + jitter * k)
      }
      alpha = u + (alpha - u) * mix
      const aWeight = ((1 - alpha) * A[ix + 3]) / 255,
        bWeight = (alpha * B[iy + 3]) / 255
      const op = aWeight + bWeight,
        edge = border * mix,
        final = op * (1 - edge) + edge
      for (let ch = 0; ch < 3; ch++) {
        const offset = (1 - ch) * split * 4
        const p = offset ? clamp(ix + offset, 0, A.length - 4) : ix,
          q = offset ? clamp(iy + offset, 0, B.length - 4) : iy
        const v = op ? (A[p + ch] * aWeight + B[q + ch] * bWeight) / op : 0
        const lit = v + (255 - v) * (id === 46 ? 1 : color[ch] / 255) * bright
        out[j + ch] = final ? (lit * op * (1 - edge) + color[ch] * edge) / final : 0
      }
      out[j + 3] = 255 * final
    }
  dst.putImageData(image, 0, 0)
}
