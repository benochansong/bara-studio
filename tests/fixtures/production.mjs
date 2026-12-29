import { createCanvas } from '@napi-rs/canvas'
import { existsSync, mkdirSync, writeFileSync, copyFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { resolve, join } from 'node:path'
const folder = (id) => {
  const path = resolve('test-output/BARA_STUDIO_' + id + '/Media')
  mkdirSync(path, { recursive: true })
  return path
}
const dir = folder('PRODUCTION_DEMO')
let c
const tau = 2 * Math.PI,
  white = '#f4f7fa',
  ink = '#08152b'
const palette = ['#82f4e0', '#6ff2d7', '#ffa760', '#86b6ff', '#f9da74', '#b8a1fc', '#78e1db']
const names = [
  'FIVE TECHNOLOGIES SHAPING THE FUTURE',
  'MACHINE LEARNING',
  'ROBOTIC AUTOMATION',
  'MOBILITY',
  'CLEAN ENERGY',
  'SPACE INDUSTRY',
  'FIVE TECHNOLOGIES SHAPING THE FUTURE'
]
function path(x, y, r, f, s, width = 1, end = tau, from = 0) {
  c.beginPath()
  c.arc(x, y, r, from, end)
  if (f) {
    c.fillStyle = f
    c.fill()
  }
  if (s) {
    c.strokeStyle = s
    c.lineWidth = width
    c.stroke()
  }
}
function line(p, col, w = 1) {
  c.strokeStyle = col
  c.lineWidth = w
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.beginPath()
  for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1])
  c.stroke()
}
function box(x, y, w, h, col) {
  c.fillStyle = col
  c.fillRect(x, y, w, h)
}
function text(s, x, y, size, color = white, bold = false, align = 'left') {
  c.font = (bold ? 'bold ' : '') + size + 'px Arial'
  c.fillStyle = color
  c.textAlign = align
  c.fillText(s, x, y)
}
function glow(x, y, r, col) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, col)
  g.addColorStop(1, col.slice(0, 7) + '00')
  box(x - r, y - r, 2 * r, 2 * r, g)
}
function base(k, stars = false) {
  const m = palette[k]
  box(0, 0, 1280, 720, ink)
  glow(920, 318, 780, m + '36')
  if (!stars)
    for (let i = 0; i < 38; i++)
      for (let j = 0; j < 20; j++) box(38 + i * 33, 45 + j * 33, 1.5, 1.5, '#76acce44')
  else
    for (let i = 0; i < 620; i++)
      path((i * 7113.9) % 1280, Math.abs(700 * Math.sin(i * 11.2)), 0.48 + (i % 9) * 0.083, '#cde6ff')
  line([82, 108, 1198, 108], '#e6f6ff40')
  for (let i = 0; i < 3; i++) line([87 + 12 * i, 84, 97 + 12 * i, 61], white, 6)
  text('B A R A    S T U D I O', 142, 80, 15, white, true)
  text('F I E L D    N O T E S      /      0' + k, 1194, 80, 14, m, true, 'right')
  if (k > 0 && k < 6) {
    box(87, 222, 40, 3, m)
    text('0' + k + '     ' + names[k], 86, 272, 19, m, true)
    for (let i = 0; i < 5; i++) box(87 + i * 58, 482, 50, 4, i === k - 1 ? m : '#61748c')
  }
}
function circuit(k, t) {
  const m = palette[k],
    x = 886,
    y = 350
  for (let j = 0; j < 3; j++) {
    c.save()
    c.translate(x, y)
    c.rotate(t * 0.2 + j * 1.15)
    c.strokeStyle = m + '55'
    c.lineWidth = 1.3
    c.beginPath()
    c.ellipse(0, 0, 272, 128, 0, 0, tau)
    c.stroke()
    path(Math.cos(t + j * 2) * 272, Math.sin(t + j * 2) * 128, 5, white)
    c.restore()
  }
  const nodes = [4, 7, 6, 3].map((n, i) =>
    Array.from({ length: n }, (_, j) => [
      x + (i - 1.5) * 110 + Math.sin(t + i + j) * 6,
      y + 56 * (j - (n - 1) / 2) + Math.cos(t * 0.8 + i + j) * 9
    ])
  )
  for (let i = 0; i < 3; i++)
    for (const [j, p] of nodes[i].entries())
      for (const [l, q] of nodes[i + 1].entries()) {
        const v = (0.38 * t + j * 0.234 + l * 0.324 + i * 0.53) % 1
        line([...p, ...q], m + '45', 1.4)
        if ((j + l) % 3 === 0) path(p[0] * (1 - v) + q[0] * v, p[1] * (1 - v) + q[1] * v, 2.4, m)
      }
  for (const [i, p] of nodes.flat().entries()) {
    glow(...p, 24, m + '80')
    path(...p, 10, ink, m, 2)
    path(...p, 3 + 2 * Math.sin(0.7 * t + i), white)
  }
}
function machine(t) {
  const m = palette[2],
    x = 1025,
    y = 510
  for (let j = 0; j < 13; j++) line([575 + 55 * j, 504, 475 + 55 * j, 569], '#56769370')
  line([544, 544, 1193, 544], '#7691b9', 3)
  const a = -2.34 + 0.42 * Math.sin(0.8 * t),
    b = -3.48 + 0.67 * Math.cos(0.8 * t)
  const q = [x + 225 * Math.cos(a), y + 225 * Math.sin(a)],
    p = [q[0] + 175 * Math.cos(b), q[1] + 175 * Math.sin(b)]
  box(x - 87, 498, 174, 43, '#7586a5')
  box(x - 67, 480, 134, 34, '#e6e3da')
  line([x, y, ...q], ink, 84)
  line([x, y, ...q], m, 68)
  line([x + 5, y - 12, q[0] + 5, q[1] - 12], white, 5)
  line([...q, ...p], ink, 63)
  line([...q, ...p], white, 52)
  for (const [i, v] of [[x, y], q, p].entries()) {
    const r = [42, 39, 30][i]
    path(...v, r, '#253556', white, 4)
    path(...v, r * 0.58, ink, m, 6)
    for (let k = 0; k < 8; k++)
      path(v[0] + r * 0.79 * Math.cos((k * tau) / 8), v[1] + r * 0.79 * Math.sin((k * tau) / 8), 2.5, white)
  }
  const [px, py] = p,
    e = 13 + 6 * Math.sin(1.6 * t)
  line([px, py + 24, px, py + 54], m, 12)
  for (const s of [-1, 1]) line([px, py + 43, px + s * (e + 14), py + 53, px + s * e, py + 92], white, 8)
  box(px - 9, py + 74, 18, 33, '#70fadc')
  path(px, py + 82, 47, null, m + '88', 1.5)
  line([px - 47, py + 82, px - 92, py + 82, px - 118, py + 55], m, 1.5)
  text('GRIP', px - 164, py + 52, 14, m, true)
}
function roads(t) {
  const m = palette[3]
  c.save()
  c.translate(905, 344)
  c.rotate(-0.25)
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      const a = (i * 17 + j * 7 + 94) % 5
      box(i * 74 - 27, j * 61 - 19, 54, 38, '#32567b')
      box(i * 74 - 26, j * 61 - 19, 54, 34, a === 3 ? '#297378' : '#1e3758')
    }
  const points = [
    [-259, 214],
    [-259, 92],
    [-111, 92],
    [-111, -30],
    [111, -30],
    [111, -152],
    [259, -152]
  ]
  const other = [-259, 214, -37, 214, -37, 30, 185, 30, 185, -152, 259, -152]
  line(other, '#f99e69', 4)
  line(points.flat(), m, 7)
  for (const [x, y] of points) path(x, y, 5, white)
  const a = ((t % 10) / 10) * 6,
    l = Math.floor(a),
    p = points[l],
    q = points[l + 1]
  const x = p[0] + (q[0] - p[0]) * (a - l),
    y = p[1] + (q[1] - p[1]) * (a - l)
  glow(x, y, 55, '#5cd9ffcc')
  c.translate(x, y)
  c.rotate(Math.atan2(q[1] - p[1], q[0] - p[0]))
  line([-10, 0, 10, 0], white, 19)
  box(-9, -8, 17, 16, '#1c3153')
  box(10, -5, 6, 10, m)
  c.restore()
}
function power(t) {
  glow(940, 328, 265, '#ffe08869')
  path(966, 293, 99, '#ffc678')
  for (let i = 0; i < 3; i++) {
    const x = 700 + i * 182,
      y = i === 1 ? 220 : 280
    line([x, y, x, 478], white, 7)
    for (let j = 0; j < 3; j++) {
      const a = (j * tau) / 3 + t * (i === 1 ? 0.9 : 0.6)
      line([x, y, x + 42 * Math.cos(a + 0.05), y + 42 * Math.sin(a + 0.05)], '#c5deed', 13)
      line(
        [
          x + 42 * Math.cos(a + 0.05),
          y + 42 * Math.sin(a + 0.05),
          x + 106 * Math.cos(a),
          y + 106 * Math.sin(a)
        ],
        white,
        6
      )
    }
    path(x, y, 11, '#1d4160', white, 3)
  }
  c.save()
  c.translate(655, 432)
  c.transform(1, 0.075, -0.54, 0.73, 0, 0)
  for (let i = 0; i < 3; i++) {
    box(i * 185, 0, 174, 124, '#19477a')
    for (let j = 0; j <= 6; j++) line([i * 185 + j * 29, 0, i * 185 + j * 29, 124], '#6faacc', 1.5)
    for (let j = 0; j <= 4; j++) line([i * 185, j * 31, i * 185 + 174, j * 31], '#6faacc', 1.5)
  }
  c.restore()
}
function planet() {
  glow(939, 389, 290, '#8ac8fa80')
  const g = c.createLinearGradient(750, 230, 1010, 540)
  g.addColorStop(0, '#a1e7ff')
  g.addColorStop(0.24, '#3563b7')
  g.addColorStop(0.74, '#182749')
  g.addColorStop(1, '#0c1a36')
  path(929, 364, 179, g, '#aadeff', 1)
  c.save()
  c.beginPath()
  c.arc(929, 364, 179, 0, tau)
  c.clip()
  for (let i = -5; i <= 5; i++) {
    c.beginPath()
    c.ellipse(929, 364, Math.abs(i) * 34 + 5, 179, -0.32, 0, tau)
    c.strokeStyle = '#def6ff57'
    c.stroke()
    line([690, 360 + i * 42, 1150, 245 + i * 42], '#d6ffee44')
  }
  c.restore()
}
function satellite() {
  c.save()
  c.translate(930, 365)
  c.rotate(-0.49)
  c.strokeStyle = white
  c.beginPath()
  c.ellipse(0, 0, 316, 100, 0, 0, tau)
  c.stroke()
  c.translate(-270, 51)
  for (let i = -1; i <= 1; i += 2) {
    box(i * 64 - 36, -18, 72, 36, '#3c61bf')
    for (let j = 0; j < 5; j++) line([i * 64 - 36 + j * 18, -18, i * 64 - 36 + j * 18, 18], white)
  }
  box(-30, -30, 60, 60, '#ffbf64')
  box(-22, -22, 44, 44, ink)
  path(0, 0, 15, '#4460a3', white, 2)
  line([0, -32, 0, -62], white, 4)
  path(0, -65, 5, white)
  c.restore()
}
function render(k, t = 0) {
  base(k, k === 5 || k === 0)
  if (k === 1) circuit(k, t)
  if (k === 2) machine(t)
  if (k === 3) roads(t)
  if (k === 4) power(t)
  if (k === 5) planet()
  if (!k || k === 6) {
    const m = palette[k]
    for (let j = 0; j < 5; j++) {
      const x = 220 + 210 * j,
        y = 470
      path(x, y, 46, ink, palette[j + 1], 1.3)
      for (let i = 0; i < 28; i++) {
        const a = (i * tau) / 28,
          r = 29 + 9 * Math.sin(a * (j + 2) + j)
        path(x + Math.cos(a) * r, y + Math.sin(a) * r, 2.5, palette[j + 1])
      }
      text('0' + (j + 1), x, y + 6, 17, white, true, 'center')
      text(['AI', 'ROBOTICS', 'MOBILITY', 'ENERGY', 'SPACE'][j], x, y + 85, 15, m, true, 'center')
    }
    text(names[k], 640, 202, 18, m, true, 'center')
  }
}
function still(name, paint, w = 1920, h = 1080) {
  const dest = join(dir, name + '.png')
  if (existsSync(dest)) return
  const s = createCanvas(w, h)
  c = s.getContext('2d')
  c.scale(w / 1280, h / 720)
  paint()
  writeFileSync(dest, s.toBuffer('image/png'), { flag: 'wx' })
}
async function movie(name, paint, frames = 300, w = 960, h = 540) {
  const dest = join(dir, name + '.mp4')
  if (existsSync(dest)) return
  const s = createCanvas(w, h)
  c = s.getContext('2d')
  c.scale(w / 1280, h / 720)
  const p = spawn(
    resolve('resources/ffmpeg/win32-x64/ffmpeg.exe'),
    [
      '-n',
      '-v',
      'error',
      '-f',
      'rawvideo',
      '-s',
      w + 'x' + h,
      '-pix_fmt',
      'rgba',
      '-r',
      '30',
      '-i',
      'pipe:0',
      '-an',
      '-c:v',
      'libx264',
      '-threads',
      '4',
      '-preset',
      'veryfast',
      '-crf',
      '13',
      '-pix_fmt',
      'yuv420p',
      '-g',
      '30',
      dest
    ],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] }
  )
  const end = once(p, 'close')
  for (let j = 0; j < frames; j++) {
    paint(j / 30)
    if (!p.stdin.write(Buffer.from(s.data()))) await once(p.stdin, 'drain')
  }
  p.stdin.end()
  if ((await end)[0]) throw Error(name)
  console.log(name, frames)
}
for (let i = 0; i <= 6; i++)
  still('Card' + i, () => render(i, 3.1), i === 5 ? 3840 : 1920, i === 5 ? 2160 : 1080)
still('Orbiter', satellite)
still('Sky', () => base(5, true))
still('Matte', () => {
  path(925, 355, 208, white)
})
for (let i = 1; i <= 4; i++) await movie('Scene' + i, (t) => render(i, t), i === 3 ? 390 : 300)
for (const id of ['4K_TEST', 'SHORTS_TEST', 'SQUARE_TEST']) {
  const d = folder(id)
  const list =
    id === '4K_TEST'
      ? ['Card5.png', 'Orbiter.png']
      : id === 'SHORTS_TEST'
        ? ['Card1.png', 'Card2.png', 'Card3.png', 'Card4.png', 'Card5.png', 'Scene3.mp4']
        : ['Card0.png', 'Card6.png', 'Card3.png', 'Matte.png']
  for (const name of [...list, 'BackgroundMusic.wav']) {
    if (!existsSync(join(d, name))) copyFileSync(join(dir, name), join(d, name))
  }
}
