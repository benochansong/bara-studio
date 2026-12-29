import { lut, uid, type Lut, type RGB } from './model'
import { clamp, mix } from './space'
export function encodeData(data: Float32Array) {
  const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
  let text = ''
  for (let i = 0; i < bytes.length; i += 16384) text += String.fromCharCode(...bytes.subarray(i, i + 16384))
  return btoa(text)
}
const values = new WeakMap<Lut, Float32Array>()
export function decodeData(v: Lut) {
  let buf = values.get(v)
  if (buf) return buf
  const raw = atob(v.data)
  if (raw.length !== 12 * v.size ** v.dim) throw Error('cubeData')
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i)
  buf = new Float32Array(bytes.buffer)
  if (!buf.every((x) => Number.isFinite(x) && Math.abs(x) < 1e5)) throw Error('cubeData')
  values.set(v, buf)
  return buf
}
const triple = (s: string[]) => {
  if (
    s.length !== 3 ||
    s.some(
      (v) =>
        !/^[-+]?(?:(?:\d+\.?\d*)|(?:\.\d+))(?:[eE][+-]?\d+)?$/.test(v) ||
        !Number.isFinite(+v) ||
        Math.abs(+v) >= 1e5
    )
  )
    throw Error('cubeData')
  return s.map(Number) as RGB
}
export function parseCube(src: string, file = 'LUT'): Lut {
  if (src.length > 16000000) throw Error('large')
  let size = 0,
    dim: 1 | 3 = 3,
    name = file,
    min: RGB = [0, 0, 0],
    max: RGB = [1, 1, 1],
    n = 0
  let data: Float32Array | undefined
  const seen = new Set<string>()
  for (const line of src.replace(/^\uFEFF/, '').split(/\r\n?|\n/)) {
    const s = line.split('#', 1)[0].trim()
    if (!s) continue
    if (s.length > 1024) throw Error('cubeData')
    const a = s.split(/\s+/),
      cmd = a[0]
    if (/^[A-Za-z]/.test(cmd)) {
      if (seen.has(cmd) || n) throw Error('cubeData')
      seen.add(cmd)
      if (cmd === 'TITLE') name = s.slice(5).trim().replace(/^"|"$/g, '')
      else if (cmd === 'DOMAIN_MIN') min = triple(a.slice(1))
      else if (cmd === 'DOMAIN_MAX') max = triple(a.slice(1))
      else if (cmd === 'LUT_3D_SIZE' || cmd === 'LUT_1D_SIZE') {
        dim = cmd === 'LUT_3D_SIZE' ? 3 : 1
        if (
          data ||
          a.length !== 2 ||
          !Number.isInteger(+a[1]) ||
          +a[1] < 2 ||
          +a[1] > (dim === 3 ? 65 : 65536)
        )
          throw Error('cubeSize')
        size = +a[1]
        data = new Float32Array(3 * size ** dim)
      } else throw Error('cubeData')
      continue
    }
    if (!data || n >= data.length) throw Error('cubeData')
    data.set(triple(a), n)
    n += 3
  }
  if (!data || n !== data.length || min.some((v, i) => v >= max[i])) throw Error('cubeData')
  const log = /\blog\b|s-?log|v-?log|c-?log/i.test(name + ' ' + file)
  return lut.parse({
    id: uid(),
    name: name || file,
    category: 'Project',
    kind: log ? 'technical' : 'creative',
    input: log ? 'log' : 'srgb',
    output: 'srgb',
    favorite: false,
    size,
    dim,
    min,
    max,
    data: encodeData(data)
  })
}
export function sampler(t: Lut, method: 'tetrahedral' | 'trilinear' = 'trilinear') {
  const data = decodeData(t),
    n = t.size
  const k = t.min.map((x, i) => (n - 1) / (t.max[i] - x))
  const sample = (v: number, i: number) => clamp((v - t.min[i]) * k[i], 0, n - 1)
  return (r: number, g: number, b: number): RGB => {
    const x = sample(r, 0),
      y = sample(g, 1),
      z = sample(b, 2)
    const i = Math.min(n - 2, x | 0),
      j = Math.min(n - 2, y | 0),
      m = Math.min(n - 2, z | 0)
    const u = x - i,
      v = y - j,
      w = z - m
    if (t.dim === 1)
      return [
        mix(data[i * 3], data[i * 3 + 3], u),
        mix(data[j * 3 + 1], data[j * 3 + 4], v),
        mix(data[m * 3 + 2], data[m * 3 + 5], w)
      ]
    const base = 3 * (i + n * (j + n * m)),
      dx = 3,
      dy = 3 * n,
      dz = 3 * n * n
    if (method === 'trilinear') {
      const plane = (a: number) =>
        mix(mix(data[a], data[a + dx], u), mix(data[a + dy], data[a + dy + dx], u), v)
      const f = (a: number) => mix(plane(a), plane(a + dz), w)
      return [f(base), f(base + 1), f(base + 2)]
    }
    let a = u,
      t1 = dx,
      c = v,
      t2 = dy,
      d = w,
      t3 = dz
    if (a < c) {
      ;[a, c] = [c, a]
      ;[t1, t2] = [t2, t1]
    }
    if (c < d) {
      ;[c, d] = [d, c]
      ;[t2, t3] = [t3, t2]
    }
    if (a < c) {
      ;[a, c] = [c, a]
      ;[t1, t2] = [t2, t1]
    }
    const f = (i: number) =>
      data[i] * (1 - a) + data[i + t1] * (a - c) + data[i + t1 + t2] * (c - d) + data[i + t1 + t2 + t3] * d
    return [f(base), f(base + 1), f(base + 2)]
  }
}
export type Transform = (r: number, g: number, b: number) => RGB
export function writeCube(size: number, transform: Transform, name = 'BARA Studio') {
  if (![17, 33, 65].includes(size)) throw Error('cubeSize')
  const lines = [
    '# INPUT sRGB  OUTPUT sRGB',
    'TITLE "' + name.replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 120) + '"',
    'LUT_3D_SIZE ' + size,
    'DOMAIN_MIN 0 0 0',
    'DOMAIN_MAX 1 1 1'
  ]
  const k = 1 / (size - 1)
  for (let b = 0; b < size; b++)
    for (let g = 0; g < size; g++)
      for (let r = 0; r < size; r++) {
        const rgb = transform(r * k, g * k, b * k)
        if (!rgb.every(Number.isFinite)) throw Error('cubeData')
        lines.push(rgb.map((v) => clamp(v).toFixed(7)).join(' '))
      }
  return lines.join('\n') + '\n'
}
