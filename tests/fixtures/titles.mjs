import { mkdirSync, existsSync, copyFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
const dir = (id) => join('test-output', 'BARA_' + id, 'Media')
for (const id of [
  'TITLE_DESIGN_DEMO',
  'TITLE_SHOWCASE',
  'TITLE_SHOWCASE_VERTICAL',
  'RANKING_DEMO',
  'TEXT_STRESS_TEST'
])
  mkdirSync(dir(id), { recursive: true })
mkdirSync('verification/titles', { recursive: true })
for (const file of ['Music.wav', 'Narration Test.wav']) {
  const dst = join(dir('TITLE_DESIGN_DEMO'), file)
  if (!existsSync(dst)) copyFileSync(join(dir('STUDIO_FIRST_RENDER'), file), dst)
}
for (let i = 0; i < 4; i++) {
  const bg = ['#164f74', '#423070', '#276058', '#754531'][i],
    ink = ['#78e2ff', '#b4a1ff', '#a0fac2', '#ffd994'][i]
  const s = createCanvas(1920, 1080),
    g = s.getContext('2d')
  const gr = g.createRadialGradient(1600, 170, 0, 1600, 170, 1740)
  gr.addColorStop(0, bg)
  gr.addColorStop(1, '#070f1c')
  g.fillStyle = gr
  g.fillRect(0, 0, 1920, 1080)
  g.strokeStyle = '#eefaff0b'
  for (let x = 0; x < 1920; x += 64) {
    g.beginPath()
    g.moveTo(x, 0)
    g.lineTo(x, 1080)
    g.stroke()
  }
  for (let x = 0; x < 1080; x += 64) {
    g.beginPath()
    g.moveTo(0, x)
    g.lineTo(1920, x)
    g.stroke()
  }
  g.strokeStyle = ink + '44'
  for (let n = 0; n < 46; n++) {
    g.beginPath()
    g.ellipse(1700, 1050, 800 - n * 10, 570 - n * 5, -0.35 + n * 0.017, 0, Math.PI * 2)
    g.stroke()
  }
  g.fillStyle = ink
  g.fillRect(146, 141, 45, 10)
  g.fillRect(146, 155, 31, 10)
  g.fillRect(146, 169, 45, 10)
  g.font = 'bold 22px "Segoe UI"'
  g.fillText('B A R A     /     M O T I O N     S T U D I E S', 218, 169)
  g.fillStyle = '#ffffffaa'
  g.font = '22px "Segoe UI"'
  g.fillText('T Y P E     &     F O R M        +        0' + (i + 1), 146, 932)
  for (const name of ['TITLE_DESIGN_DEMO', 'RANKING_DEMO']) {
    const dest = join(dir(name), 'Study' + i + '.png')
    if (!existsSync(dest)) writeFileSync(dest, s.toBuffer('image/png'), { flag: 'wx' })
  }
}
