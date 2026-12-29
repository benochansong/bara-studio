import { mkdirSync, existsSync, constants, copyFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { studioArt } from './art.mjs'
const folder = (name) => join('test-output', 'BARA_' + name, 'Media')
const root = folder('TRANSITION_DEMO'),
  show = folder('TRANSITION_SHOWCASE'),
  bulk = folder('AUTO_TRANSITION_100')
const copy = (from, to, file) => {
  if (!existsSync(join(to, file))) copyFileSync(join(from, file), join(to, file), constants.COPYFILE_EXCL)
}
for (const dir of [root, show, bulk]) mkdirSync(dir, { recursive: true })
const { png, type, tau, mark } = studioArt(root)
const colors = [
  '#164964',
  '#914333',
  '#18403a',
  '#4b3960',
  '#37425d',
  '#0d5961',
  '#36467c',
  '#8b3b55',
  '#154b75',
  '#645131',
  '#1e5857',
  '#5b4876'
]
for (let i = 0; i < 12; i++) {
  const num = String(i + 1).padStart(2, '0')
  png('Cut ' + num, (c) => {
    const g = c.createLinearGradient(0, 0, 1360, 1080)
    g.addColorStop(0, colors[i])
    g.addColorStop(1, '#111c30')
    c.fillStyle = g
    c.fillRect(0, 0, 1920, 1080)
    c.fillStyle = '#c1d6ff1f'
    for (let x = 0; x < 1920; x += 90) c.fillRect(x, 0, 2, 1080)
    for (let y = 0; y < 1080; y += 90) c.fillRect(0, y, 1920, 2)
    c.save()
    c.translate(1320, 516)
    c.rotate(i * 0.4 - 0.7)
    for (let j = 0; j < 6; j++) {
      c.fillStyle = ['#5fe7c8', '#ffa559', '#f1dc9e', '#94aaff'][i % 4]
      c.globalAlpha = 0.92 - j * 0.1
      c.beginPath()
      c.roundRect(-240 + j * 54, -280 + j * 45, 480, 480, 50)
      c.fill()
      c.rotate(0.07)
    }
    c.restore()
    c.strokeStyle = '#ffffff66'
    c.lineWidth = 2
    for (let j = 0; j < 5; j++) {
      c.beginPath()
      c.arc(1318, 520, 290 + j * 54, 0, tau)
      c.stroke()
    }
    mark(c, 240, 286, 0.55)
    type(c, 'B A R A     /     T R A N S I T I O N S', 324, 330, 23)
    type(c, num, 214, 696, 428)
    type(c, 'FRAME STUDY     /     ' + num + '   OF   12', 250, 801, 28, '#def4f8')
    c.fillStyle = '#ff00ff'
    c.fillRect(890, 520, 34, 34)
  })
  copy(root, show, 'Cut ' + num + '.png')
}
png('Continuity', (c) => {
  c.fillStyle = '#0c1424'
  c.beginPath()
  c.roundRect(136, 92, 328, 80, 40)
  c.fill()
  c.fillStyle = '#27e49f'
  c.fillRect(180, 120, 24, 24)
  type(c, 'V2    /    STATIC', 230, 142, 24)
})
for (const file of ['Music.wav', 'Narration Test.wav', 'Spiral.mp4', 'Wave.mp4'])
  copy(folder('STUDIO_FIRST_RENDER'), root, file)
copy(folder('CAMERA_MOTION_DEMO'), root, 'Balloon.png')
for (const file of readdirSync(folder('AUTO_MOTION_100'))) copy(folder('AUTO_MOTION_100'), bulk, file)
