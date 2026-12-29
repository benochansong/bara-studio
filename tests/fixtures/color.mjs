import './colorCharts.mjs'
import { createCanvas } from '@napi-rs/canvas'
import { existsSync, mkdirSync, writeFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'
const folder = (key) => {
  const dir = join('test-output', 'BARA_COLOR_' + key, 'Media')
  mkdirSync(dir, { recursive: true })
  return dir
}
const demo = folder('GRADING_DEMO'),
  show = folder('PRESET_SHOWCASE'),
  match = folder('MATCH_100'),
  stress = folder('STRESS_TEST')
const save = (path, data) => {
  if (!existsSync(path)) writeFileSync(path, data, { flag: 'wx' })
}
for (const file of ['Music.wav', 'Narration Test.wav']) {
  const out = join(demo, file)
  if (!existsSync(out)) copyFileSync(join('test-output/BARA_SUBTITLE_DEMO/Media', file), out)
}
function landscape() {
  const c = createCanvas(960, 540),
    p = c.getContext('2d')
  function fill(color, x, y, w, h) {
    p.fillStyle = color
    p.fillRect(x, y, w, h)
  }
  function gradient(y, end, stops) {
    const g = p.createLinearGradient(0, y, 0, end)
    stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s))
    return g
  }
  function path(color, points) {
    p.beginPath()
    for (const [x, y] of points) p.lineTo(x, y)
    p.closePath()
    p.fillStyle = color
    p.fill()
  }
  function disc(color, x, y, r) {
    p.fillStyle = color
    p.beginPath()
    p.arc(x, y, r, 0, Math.PI * 2)
    p.fill()
  }
  let seed = 817
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  fill(gradient(0, 320, ['#32769a', '#94c7cc', '#efcb9b', '#f9a16a']), 0, 0, 960, 330)
  const halo = p.createRadialGradient(690, 173, 42, 690, 173, 240)
  halo.addColorStop(0, '#ffce7ebd')
  halo.addColorStop(1, '#ffbd6b00')
  fill(halo, 0, 0, 960, 330)
  disc('#fff5c5', 690, 173, 52)
  for (let j = 0; j < 3; j++) {
    const points = [[0, 310]]
    for (let x = 0; x <= 980; x += 10) {
      const y =
        243 +
        j * 22 +
        Math.sin(x * 0.012 + j) * 34 +
        Math.sin(x * 0.024 + 1.4) * 19 -
        60 * Math.cos(x * 0.006) -
        rand() * 9
      points.push([x, y])
    }
    path(['#768597', '#486780', '#204a60'][j], [...points, [980, 340], [0, 340]])
  }
  fill(gradient(306, 540, ['#66b6c3', '#227989', '#113651']), 0, 306, 960, 234)
  for (let i = 0; i < 1250; i++) {
    const x = rand() * 960,
      y = 306 + rand() * 234
    fill(
      Math.abs(x - 682) < rand() * (y / 2 - 100) ? '#ffdf9680' : '#b6ebf52b',
      x,
      y,
      rand() * 38,
      rand() * 2 + 0.2
    )
  }
  path('#153745', [
    [0, 279],
    [120, 286],
    [199, 332],
    [292, 360],
    [430, 385],
    [490, 415],
    [307, 442],
    [0, 468]
  ])
  path('#0c2432', [
    [0, 454],
    [161, 408],
    [315, 447],
    [394, 503],
    [560, 540],
    [0, 540]
  ])
  for (let j = 0; j < 42; j++) {
    const x = rand() * 310,
      y = 292 + x * 0.28,
      w = 8 + rand() * 18
    for (let k = 0; k < 3; k++)
      path(j % 2 ? '#126258' : '#104a45', [
        [x - w, y - k * 17],
        [x, y - 3 * w - k * 17],
        [x + w, y - k * 17]
      ])
  }
  path('#aab1ae', [
    [315, 352],
    [355, 352],
    [346, 164],
    [322, 164]
  ])
  path('#fff4da', [
    [330, 352],
    [355, 352],
    [346, 164],
    [332, 164]
  ])
  for (const [y, w] of [
    [199, 14],
    [271, 18]
  ]) {
    fill('#a22d23', 333 - w, y, w + 3, 27)
    fill('#ed5134', 332, y, w + 1, 27)
  }
  fill('#23343f', 311, 163, 45, 8)
  fill('#323443', 319, 134, 30, 29)
  fill('#ffdf88', 326, 138, 18, 21)
  path('#b13723', [
    [311, 135],
    [334, 115],
    [358, 135]
  ])
  fill('#f8e0b9', 270, 325, 60, 32)
  path('#dd5133', [
    [261, 325],
    [277, 305],
    [322, 305],
    [339, 325]
  ])
  fill('#274555', 292, 333, 11, 25)
  for (let i = 0; i < 6; i++) {
    const x = 465 + rand() * 125,
      y = 110 + rand() * 56
    p.strokeStyle = '#23455c'
    p.lineWidth = 1.6
    p.beginPath()
    p.moveTo(x - 7, y)
    p.quadraticCurveTo(x - 2, y - 1, x, y + 4)
    p.quadraticCurveTo(x + 1, y - 1, x + 7, y - 1)
    p.stroke()
  }
  for (let i = 0; i < 2; i++) {
    const x = 595 + i * 208,
      y = 383 - i * 55
    path('#803a28', [
      [x - 22, y],
      [x + 28, y],
      [x + 20, y + 6],
      [x - 15, y + 6]
    ])
    path('#fff3d1', [
      [x, y - 45],
      [x, y - 2],
      [x + 22, y - 2]
    ])
    path('#efa344', [
      [x - 3, y - 32],
      [x - 3, y - 2],
      [x - 17, y - 2]
    ])
  }
  for (let i = 0; i < 12; i++) {
    const v = 26 + i * 18
    fill('rgb(' + [v, v, v].join(',') + ')', 67 + i * 18, 464, 18, 13)
  }
  return c
}
const c = landscape()
save(join(demo, 'Harbor.png'), c.toBuffer('image/png'))
save(join(show, 'Harbor.png'), c.toBuffer('image/png'))
const copy = createCanvas(640, 360),
  ctx = copy.getContext('2d')
ctx.drawImage(c, 0, 0, 640, 360)
const img = ctx.getImageData(0, 0, 640, 360),
  bytes = img.data.slice()
for (let i = 0; i < 100; i++) {
  const m = 0.69 + ((i * 37) % 101) / 159,
    t = 0.21 * Math.cos(i * 1.76)
  for (let j = 0; j < bytes.length; j += 4) {
    img.data[j] = bytes[j] * m * (1 + t)
    img.data[j + 1] = bytes[j + 1] * m
    img.data[j + 2] = bytes[j + 2] * m * (1 - t)
  }
  ctx.putImageData(img, 0, 0)
  save(join(match, 'Frame' + String(i).padStart(3, '0') + '.png'), copy.toBuffer('image/png'))
}
console.log('Generated charts and 100 exposure samples')
const be = (v) => {
  const b = Buffer.alloc(4)
  b.writeUInt32BE(v)
  return b
}
const chunk = (id, bytes) => {
  const body = Buffer.concat([Buffer.from(id), bytes])
  return Buffer.concat([be(bytes.length), body, be(crc32(body))])
}
const w = 3840,
  h = 2160,
  stride = w + 1,
  buf = Buffer.alloc(stride * h)
for (let y = 0; y < h; y++)
  for (let x = 0; x < w; x++) buf[y * stride + 1 + x] = ((x >> 5) + 16 * (y >> 7)) & 255
const compressed = chunk('IDAT', deflateSync(buf)),
  head = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([be(w), be(h), Buffer.from([8, 3, 0, 0, 0])]))
  ])
for (let i = 0; i < 500; i++) {
  const palette = Buffer.alloc(768)
  for (let a = 0; a < 256; a++) {
    palette[a * 3] = (a * 3 + 13 * i) % 256
    palette[a * 3 + 1] = (a * 2 + Math.floor(i / 2)) % 256
    palette[a * 3 + 2] = (a + 7 * i) % 256
  }
  save(
    join(stress, 'Chart' + String(i).padStart(3, '0') + '.png'),
    Buffer.concat([head, chunk('PLTE', palette), compressed, chunk('IEND', Buffer.alloc(0))])
  )
}
console.log('Generated 500 distinct indexed UHD charts')
