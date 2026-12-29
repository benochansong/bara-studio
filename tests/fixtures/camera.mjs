import { mkdirSync, copyFileSync, existsSync, constants } from 'node:fs'
import { resolve, join } from 'node:path'
import { studioArt } from './art.mjs'
const root = resolve('test-output/BARA_CAMERA_MOTION_DEMO/Media')
const batch = resolve('test-output/BARA_AUTO_MOTION_100/Media')
for (const dir of [root, batch]) mkdirSync(dir, { recursive: true })
const { png, type, mark, tau } = studioArt(root)
const ink = '#142039',
  sun = '#ffba60'
const circle = (c, x, y, r, color) => {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  c.fill()
}
function marker(c, x, y, color) {
  circle(c, x, y, 27, ink)
  circle(c, x, y, 20, color)
  circle(c, x, y, 5, ink)
}
function ridge(c, base, amp, seed, color) {
  c.beginPath()
  c.moveTo(0, 1080)
  for (let i = 0; i <= 1920; i += 12) {
    const u = seed + i / 190
    c.lineTo(
      i,
      base + amp * (Math.sin(u) + 0.39 * Math.cos(u * 2.2) + 0.27 * Math.cos(u * 4.2) + 0.1 * Math.sin(u * 7))
    )
  }
  c.lineTo(1920, 1080)
  c.closePath()
  c.fillStyle = color
  c.fill()
}
function sky(c, k) {
  const g = c.createLinearGradient(0, 0, 0, 950)
  g.addColorStop(0, ['#153868', '#235673', '#253560', '#66415b'][k % 4])
  g.addColorStop(0.6, ['#e48a73', '#7ea7a7', '#967da1', '#e48f68'][k % 4])
  g.addColorStop(1, '#f7c880')
  c.fillStyle = g
  c.fillRect(0, 0, 1920, 1080)
  circle(c, 1310, 426, 278, '#ffda9630')
  circle(c, 1310, 426, 228, '#ffe8a3')
  c.fillStyle = '#e8edf321'
  for (let x = 0; x < 1920; x += 80) c.fillRect(x, 0, 1, 1080)
  for (let y = 0; y < 1080; y += 80) c.fillRect(0, y, 1920, 1)
  for (let i = 0; i < 48; i++)
    circle(c, ((i * 491) % 1900) + 10, 28 + ((i * 373) % 302), 1 + (i % 3), '#fff6e2ac')
  ridge(c, 659, 101, k * 0.24, '#846781')
  ridge(c, 709, 83, 2 + k * 0.21, '#4c5577')
}
function balloon(c, x, y, s) {
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  c.fillStyle = ink
  c.fillRect(-20, 110, 40, 26)
  c.strokeStyle = ink
  c.lineWidth = 3
  for (const i of [-1, 1]) {
    c.beginPath()
    c.moveTo(i * 35, 70)
    c.lineTo(i * 17, 120)
    c.stroke()
  }
  for (const i of [1, 0.67, 0.3]) {
    c.beginPath()
    c.moveTo(0, -130)
    c.bezierCurveTo(146 * i, -130, 135 * i, 14, 31 * i, 92)
    c.lineTo(-31 * i, 92)
    c.bezierCurveTo(-135 * i, 14, -146 * i, -130, 0, -130)
    c.fillStyle = i === 0.67 ? '#ffe4b7' : '#ed6242'
    c.fill()
  }
  c.restore()
}
const titles = [
  'Slow zoom in',
  'Slow zoom out',
  'Pan left',
  'Pan right',
  'Focus shift',
  'Push in',
  'Diagonal',
  'Drift',
  'Foreground',
  'Depth push',
  'Shake',
  'Cinematic depth'
]
for (const [i, title] of titles.entries())
  png('Field ' + String(i + 1).padStart(2, '0'), (c) => {
    sky(c, i)
    if (![8, 9, 11].includes(i)) {
      ridge(c, 820, 72, i * 0.42, '#203956')
      ridge(c, 960, 65, 1 + i * 0.63, ink)
      balloon(c, 1480, 507, 0.65)
    }
    c.fillStyle = ink
    c.beginPath()
    c.roundRect(345, 321, 610, 257, 28)
    c.fill()
    mark(c, 393, 365, 0.43)
    type(c, 'B A R A    /    C A M E R A     ' + String(i + 1).padStart(2, '0'), 460, 399, 23, sun)
    type(c, title, 393, 512, 67)
    marker(c, 1120, 376, '#ff00fd')
    marker(c, 1380, 376, '#ff00fd')
  })
png('Range', (c) => {
  ridge(c, 810, 109, 2.3, '#253955')
  ridge(c, 917, 97, 1.3, '#1b304a')
  marker(c, 1150, 816, '#d4ff00')
})
png('Balloon', (c) => {
  balloon(c, 1290, 600, 1.05)
  marker(c, 1290, 600, '#00ffff')
})
const music = join(root, 'Music.wav')
if (!existsSync(music))
  copyFileSync(
    resolve('test-output/BARA_STUDIO_FIRST_RENDER/Media/Music.wav'),
    music,
    constants.COPYFILE_EXCL
  )
const batchPng = studioArt(batch).png
for (let i = 0; i < 100; i++)
  batchPng(
    'Survey ' + String(i + 1).padStart(3, '0'),
    (c) => {
      sky(c, i)
      ridge(c, 855, 93, i * 0.36, '#253955')
      ridge(c, 942, 85, i * 0.71, ink)
      balloon(c, 1170 + ((i * 175) % 460), 280 + ((i * 79) % 394), 0.72)
      type(c, 'B A R A    /    A E R I A L     S U R V E Y', 255, 369, 28)
      type(c, String(i + 1).padStart(3, '0'), 240, 620, 260)
    },
    i % 11 === 0 ? 1280 : 1920,
    i % 11 === 0 ? 720 : 1080
  )
