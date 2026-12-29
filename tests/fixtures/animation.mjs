import { mkdirSync, copyFileSync, constants, existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { studioArt } from './art.mjs'
const root = resolve('test-output/BARA_STUDIO_ANIMATION_TEST/Media')
mkdirSync(root, { recursive: true })
for (const name of ['Atmosphere.mp4', 'Music.wav']) {
  const p = join(root, name)
  if (!existsSync(p))
    copyFileSync(resolve('test-output/BARA_STUDIO_FIRST_RENDER/Media', name), p, constants.COPYFILE_EXCL)
}
const { png, mark, type, white, mint, blue, tau, cos, sin, gradient } = studioArt(root)
const orange = '#ff9661',
  ink = '#081120'
function disk(c, x, y, r, color) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  c.fill()
}
function field(c) {
  c.fillStyle = ink
  c.fillRect(0, 0, 1920, 1080)
  gradient(c, 1100, 460, 980, '#163662')
  gradient(c, 1580, 1000, 720, '#174643')
  for (let j = 0; j < 100; j++) {
    c.beginPath()
    for (let i = 0; i <= 1920; i += 6) {
      const v = j * 14 - 140 + 128 * sin(j * 0.051 + i * 0.003) + 48 * sin(i * 0.005 - j * 0.09)
      c.lineTo(i, v)
    }
    c.strokeStyle = j % 5 ? '#7bddff16' : '#7bddff35'
    c.lineWidth = j % 5 ? 1 : 1.7
    c.stroke()
  }
}
png('Currents', field)
png('Identity', (c) => {
  mark(c, 514, 457, 1.64)
  type(c, 'BARA STUDIO', 731, 585, 105)
  type(c, 'M O T I O N     /     S T U D I E S', 960, 710, 24, mint, true, 'center')
})
png('Coordinates', (c) => {
  type(c, 'B     /     M O T I O N     S T U D I E S', 100, 103, 23)
  type(c, '12     ──────     30 FPS', 1820, 103, 23, mint, true, 'right')
  for (let j = 0; j < 49; j++) {
    c.fillStyle = j % 6 ? '#b5cef169' : white
    c.fillRect(100 + j * 35.8, 969, 2, j % 6 ? 8 : 24)
  }
})
png('Beacon', (c) => {
  c.translate(960, 540)
  for (let i = 0; i < 60; i++) {
    c.rotate(tau / 60)
    c.fillStyle = i % 5 ? mint : white
    c.fillRect(-2, -212, 4, i % 5 ? 11 : 24)
  }
  disk(c, 0, 0, 164, '#4483ff79')
  disk(c, 0, 0, 148, blue)
  c.fillStyle = ink
  c.beginPath()
  c.moveTo(119, 0)
  c.lineTo(-72, -94)
  c.lineTo(-32, 0)
  c.lineTo(-72, 94)
  c.closePath()
  c.fill()
  disk(c, 0, 0, 14, white)
  disk(c, -177, 0, 15, orange)
})
for (const [i, col] of [blue, mint, orange].entries())
  png('Contour ' + i, (c) => {
    c.translate(960, 540)
    disk(c, 0, 0, 305, col + '65')
    for (let r = 0; r < 19; r++) {
      c.beginPath()
      for (let h = 0; h <= 240; h++) {
        const a = (h * tau) / 240,
          R = 310 - r * 14 + (12 + r) * sin(3 * a + 0.13 * r + i)
        c.lineTo(cos(a) * R, sin(a) * R)
      }
      c.strokeStyle = col
      c.lineWidth = 3
      c.stroke()
    }
  })
png('Current map', (c) => {
  c.beginPath()
  c.roundRect(230, 220, 1460, 640, 42)
  c.clip()
  c.fillStyle = '#cde4da'
  c.fillRect(0, 0, 1920, 1080)
  for (let i = 0; i < 82; i++) {
    c.beginPath()
    for (let x = 200; x <= 1750; x += 10)
      c.lineTo(x, 130 + i * 10 + 58 * sin(x * 0.005 + i * 0.06) + 68 * cos(x * 0.003 - i * 0.04))
    c.strokeStyle = i % 6 ? '#72acab' : '#336e89'
    c.lineWidth = i % 6 ? 2 : 4
    c.stroke()
  }
  for (let j = 0; j < 3; j++) {
    const x = 510 + 430 * j,
      y = 500 + sin(j * 3.7) * 120
    disk(c, x, y, 27, ink)
    disk(c, x, y, 15, orange)
    type(c, 'P  /  0' + (j + 1), x - 42, y + 81, 26, ink)
  }
})
png('Chart key', (c) => {
  c.fillStyle = ink
  c.fillRect(282, 258, 478, 79)
  type(c, 'SURFACE CURRENTS', 315, 311, 36)
  type(c, 'FIG.  01', 1520, 804, 26, ink)
})
png('Readout', (c) => {
  c.fillStyle = '#071329ed'
  c.beginPath()
  c.roundRect(107, 210, 681, 660, 42)
  c.fill()
  type(c, 'FIELD NOTES    /    09', 178, 314, 27, mint)
  type(c, 'Tracing', 174, 464, 93)
  type(c, 'a current', 174, 566, 93)
  type(c, 'Three markers drift with the water.', 178, 691, 30, white, false)
  type(c, 'Their paths reveal its direction.', 178, 740, 30, white, false)
  type(c, 'ILLUSTRATED MODEL', 178, 816, 18, orange)
})
