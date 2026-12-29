import { mkdirSync, copyFileSync, constants, existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { studioArt } from './art.mjs'
const root = resolve('test-output/BARA_STUDIO_TRANSFORM_TEST/Media')
mkdirSync(root, { recursive: true })
for (const name of ['Atmosphere.mp4', 'Spiral.mp4', 'Wave.mp4', 'Music.wav', 'Plate.png', 'Orbit.png']) {
  const p = join(root, name)
  if (!existsSync(p))
    copyFileSync(resolve('test-output/BARA_STUDIO_FIRST_RENDER/Media', name), p, constants.COPYFILE_EXCL)
}
const { backdrop, png, mark, type, white, blue, mint } = studioArt(root)
for (let i = 0; i < 4; i++)
  png('Card ' + (i + 1), (c) => {
    c.translate(760, 400)
    const hue = [blue, mint, '#b996ff', '#ff967c'][i]
    const grad = c.createLinearGradient(0, 0, 390, 260)
    grad.addColorStop(0, hue)
    grad.addColorStop(1, ['#2353ce', '#2594af', '#7251ee', '#ef4779'][i])
    c.fillStyle = grad
    c.beginPath()
    c.roundRect(0, 0, 400, 280, [36, 90, 36, 36])
    c.fill()
    c.fillStyle = '#0a1535'
    c.beginPath()
    c.roundRect(24, 22, 100, 34, 17)
    c.fill()
    type(c, 'B  /  ' + (i + 1), 74, 46, 20, white, true, 'center')
    type(c, '0' + (i + 1), 20, 218, 164, '#091433')
    c.strokeStyle = '#091433'
    c.lineWidth = 16
    c.lineJoin = 'round'
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(266, 142)
    c.lineTo(355, 142)
    c.moveTo(316, 102)
    c.lineTo(355, 142)
    c.lineTo(316, 182)
    c.stroke()
    c.fillStyle = white
    c.beginPath()
    c.arc(352, 231, 17, 0, Math.PI * 2)
    c.fill()
    c.fillRect(30, 243, 189, 3)
  })
for (const [i, title, captions] of [
  [1, 'Position', []],
  [2, 'Scale', ['50%', '100%', '150%']],
  [3, 'Rotation', ['15°', '45°', '90°']],
  [4, 'Opacity', ['25%', '50%', '75%', '100%']],
  [5, 'Crop', ['LEFT  50%', 'RIGHT  50%', 'CENTER  50%']],
  [6, 'Flip', ['ORIGINAL', 'HORIZONTAL', 'VERTICAL']]
]) {
  png('Board ' + i, (c) => {
    backdrop(c, i % 2)
    mark(c, 102, 80, 0.46)
    type(c, 'BARA STUDIO', 171, 116, 29)
    type(c, 'TRANSFORM     /     0' + i, 1818, 115, 25, mint, true, 'right')
    type(c, title, 960, 300, 80, white, true, 'center')
    if (i === 1) {
      c.strokeStyle = '#9fc3ff4d'
      c.lineWidth = 2
      c.setLineDash([12, 16])
      c.beginPath()
      c.moveTo(0, 540)
      c.lineTo(1920, 540)
      c.moveTo(960, 0)
      c.lineTo(960, 1080)
      c.stroke()
    }
    captions.forEach((v, n) =>
      type(c, v, captions.length === 3 ? 400 + n * 560 : 300 + n * 440, 902, 32, mint, true, 'center')
    )
    c.fillStyle = '#a3cfff33'
    c.fillRect(102, 989, 1716, 3)
    c.fillStyle = blue
    c.fillRect(102, 989, (1716 * i) / 8, 3)
  })
}
for (const ending of [false, true])
  png(ending ? 'Finish' : 'Start', (c) => {
    mark(c, 660, 424, 1)
    type(c, 'BARA STUDIO', 795, 512, 85)
    type(
      c,
      ending ? 'END   /   DIRECT MANIPULATION' : 'PHASE 02   /   TRANSFORM',
      960,
      645,
      27,
      mint,
      true,
      'center'
    )
  })
png('PIP', (c) => {
  mark(c, 110, 100, 0.55)
  type(c, 'Picture in Picture', 110, 260, 80)
  type(c, '07    /    SECONDARY VIDEO', 114, 322, 26, mint)
  c.strokeStyle = mint
  c.lineWidth = 6
  c.strokeRect(1274, 699, 582, 330)
})
png('Panels', (c) => {
  c.fillStyle = '#09101d'
  c.fillRect(956, 0, 8, 1080)
  c.fillRect(0, 536, 1920, 8)
  for (const [i, name] of ['VIDEO', 'IMAGE', 'VIDEO', 'IMAGE'].entries()) {
    const x = 50 + (i % 2) * 960,
      y = 50 + Math.floor(i / 2) * 540
    c.fillStyle = '#0a1025eb'
    c.beginPath()
    c.roundRect(x, y, 212, 54, 10)
    c.fill()
    type(c, '0' + (i + 1) + '    /    ' + name, x + 22, y + 36, 23, mint)
  }
})
