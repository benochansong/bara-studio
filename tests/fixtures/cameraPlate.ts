import { createCanvas } from '@napi-rs/canvas'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { existsSync, writeFileSync, mkdirSync } from 'node:fs'
export const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
export const home = resolve('test-output/Camera42/Source')
export const locationAt = (n: number) => ({
  x: 0.5 - 0.24 * Math.cos((2 * Math.PI * n) / 300),
  y: 0.46 + 0.055 * Math.sin((4 * Math.PI * n) / 300)
})
// Original geometric calibration target. No composition or tracking is baked into this source.
export function plate(n: number) {
  const b = createCanvas(1280, 720),
    g = b.getContext('2d'),
    p = locationAt(n),
    x = Math.round(p.x * b.width),
    y = Math.round(p.y * b.height)
  const bg = g.createLinearGradient(0, 0, 1280, 720)
  bg.addColorStop(0, '#102434')
  bg.addColorStop(0.58, '#1c4053')
  bg.addColorStop(1, '#112033')
  g.fillStyle = bg
  g.fillRect(0, 0, 1280, 720)
  g.fillStyle = '#325164'
  for (let i = 0; i <= 1280; i += 40) g.fillRect(i, 0, 1, 720)
  for (let j = 0; j <= 720; j += 40) g.fillRect(0, j, 1280, 1)
  const label = (s: string, x: number, y: number, size: number, color = '#aad3dc') => {
    g.font = 'bold ' + size + 'px Segoe UI'
    g.fillStyle = color
    g.fillText(s, x, y)
  }
  label('BARA    /    OPTICS LAB', 60, 67, 22, '#8ce2d6')
  label('42     ·     MOTION STUDY', 960, 67, 20)
  for (let i = 0; i < 53; i++) {
    g.fillStyle = '#56848e'
    g.fillRect(120 + i * 20, 535, 2, i % 5 ? 10 : 23)
    if (i % 5 === 0) label(String(i * 2).padStart(2, '0'), 110 + i * 20, 585, 16)
  }
  label('LINEAR STAGE', 60, 666, 18)
  label('SYNTHETIC   /   01', 1040, 666, 17)
  g.fillStyle = '#0f2535'
  g.fillRect(0, 318, 1280, 27)
  g.fillStyle = '#86b4b8'
  g.fillRect(0, 327, 1280, 5)
  g.save()
  g.translate(x, y)
  const circle = (r: number, color: string) => {
    g.beginPath()
    g.arc(0, 0, r, 0, 2 * Math.PI)
    g.fillStyle = color
    g.fill()
  }
  circle(93, '#0c1e2b')
  circle(86, '#f58a3a')
  circle(64, '#ffe6ad')
  circle(57, '#162433')
  circle(48, '#38586e')
  circle(43, '#102f48')
  circle(29, '#1d7794')
  circle(20, '#0e263a')
  g.fillStyle = '#a7fff5'
  g.beginPath()
  g.arc(-13, -11, 8, 0, 2 * Math.PI)
  g.fill()
  for (let i = 0; i < 12; i++) {
    g.rotate(Math.PI / 6)
    g.fillStyle = '#482714'
    g.fillRect(-2, -81, 4, 9)
  }
  g.restore()
  return b
}
export async function fixtures() {
  mkdirSync(home, { recursive: true })
  const clip = resolve(home, 'Sensor.mp4'),
    still = resolve(home, 'Stage.png')
  if (!existsSync(still)) writeFileSync(still, plate(75).toBuffer('image/png'))
  if (existsSync(clip)) return
  const path = resolve(home, 'Cycle.mp4')
  if (!existsSync(path)) {
    const child = spawn(
      ff,
      [
        '-v',
        'error',
        '-n',
        '-f',
        'rawvideo',
        '-pixel_format',
        'rgba',
        '-s',
        '1280x720',
        '-r',
        '30',
        '-i',
        'pipe:0',
        '-an',
        '-c:v',
        'libx264',
        '-threads',
        '3',
        '-crf',
        '15',
        '-pix_fmt',
        'yuv420p',
        path
      ],
      { windowsHide: true }
    )
    const end = once(child, 'close')
    for (let i = 0; i < 300; i++) {
      const data = plate(i).data()
      if (!child.stdin.write(data)) await once(child.stdin, 'drain')
    }
    child.stdin.end()
    if ((await end)[0]) throw Error('fixture')
  }
  execFileSync(ff, ['-v', 'error', '-n', '-stream_loop', '5', '-i', path, '-c', 'copy', clip], {
    windowsHide: true
  })
}
