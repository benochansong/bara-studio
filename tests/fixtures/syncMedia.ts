import { createCanvas } from '@napi-rs/canvas'
import { existsSync, copyFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { industry } from './industry'
import { ff } from '../ttsRun'
export async function prepareSync(dir: string) {
  industry(dir, true)
  for (const f of ['Calm Documentary.wav', 'Digital Pop.wav'])
    if (!existsSync(join(dir, f)))
      copyFileSync(resolve('test-output/BARA_AUDIO_LIBRARY_DEMO/Media', f), join(dir, f))
  for (let i = 1; i <= 5; i++) {
    const name = join(dir, 'Motion' + i + '.mp4')
    if (existsSync(name)) continue
    const frames = i === 2 ? 420 : 516
    const proc = spawn(
      ff,
      [
        '-v',
        'error',
        '-nostdin',
        '-f',
        'rawvideo',
        '-pix_fmt',
        'rgba',
        '-s',
        '960x540',
        '-r',
        '30',
        '-i',
        'pipe:0',
        '-an',
        '-c:v',
        'libx264',
        '-threads',
        '4',
        '-crf',
        '16',
        '-preset',
        'veryfast',
        '-pix_fmt',
        'yuv420p',
        name
      ],
      { windowsHide: true }
    )
    const exit = once(proc, 'close'),
      c = createCanvas(960, 540),
      g = c.getContext('2d'),
      accent = ['', '#a9c8ff', '#ffb490', '#7dd8ff', '#c3b1ff', '#72e5cf'][i]
    const line = (x: number, y: number, u: number, v: number, w = 2, color = accent) => {
      g.beginPath()
      g.strokeStyle = color
      g.lineWidth = w
      g.moveTo(x, y)
      g.lineTo(u, v)
      g.stroke()
    }
    const disk = (x: number, y: number, r: number, color = accent) => {
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fillStyle = color
      g.fill()
    }
    const tau = Math.PI * 2
    for (let j = 0; j < frames; j++) {
      const t = j / 30
      g.fillStyle = '#0d1b2b'
      g.fillRect(0, 0, 960, 540)
      for (let x = 55; x < 910; x += 22) for (let y = 80; y < 412; y += 22) disk(x, y, 0.85, '#2b4157')
      g.font = 'bold 16px "Malgun Gothic"'
      g.fillStyle = accent
      g.fillText('BARA    /    STUDIO      +      0' + i, 56, 54)
      g.fillText(['', '영상 검사', '움직임과 제어', '집적 회로', '양자 상태', '비행 경로'][i], 784, 54)
      g.save()
      g.translate(480, 254)
      if (i === 1) {
        for (let a = -4; a <= 4; a++)
          for (let b = -2; b <= 2; b++) {
            const x = a * 68,
              y = b * 50
            g.fillStyle = a === 1 && b === -1 ? '#ffb490' : '#29476a'
            g.fillRect(x - 22, y - 16, 44, 32)
            disk(x, y, 9, '#10243a')
            disk(x, y, 5)
          }
        const off = 288 * Math.sin(t * 1.6)
        line(off, -145, off, 145, 3)
        g.strokeStyle = '#ffb490'
        g.lineWidth = 2
        g.strokeRect(38, -72, 60, 44)
      } else if (i === 2) {
        line(-290, 126, 290, 126, 5, '#536277')
        const x = -120 + 82 * Math.sin(t),
          y = -75 + 34 * Math.cos(t),
          u = 120 + 110 * Math.sin(t * 0.8),
          v = -20 + 75 * Math.cos(t * 0.9)
        line(-146, 124, x, y, 28)
        line(x, y, u, v, 19)
        for (const [a, b] of [
          [-146, 124],
          [x, y],
          [u, v]
        ]) {
          disk(a, b, 23)
          disk(a, b, 15, '#172839')
          disk(a, b, 6)
        }
        line(u, v, u, v + 55, 8)
        line(u - 28, v + 55, u + 28, v + 55, 6)
      } else if (i === 3) {
        for (let n = 0; n < 4; n++) {
          g.rotate(Math.PI / 2)
          for (let k = -4; k <= 4; k++) {
            const y = k * 18
            line(94, y, 190, y, 2, '#426a82')
            disk(94 + ((t * 42 + k * 96 + 400) % 96), y, 3)
          }
        }
        g.fillStyle = '#23476a'
        g.fillRect(-93, -93, 186, 186)
        for (let x = -3; x <= 3; x++)
          for (let y = -3; y <= 3; y++)
            disk(x * 22, y * 22, 6, Math.sin(t * 4 + x + y) > 0 ? accent : '#0d2138')
      } else if (i === 4) {
        for (let n = 0; n < 7; n++) {
          g.rotate(Math.PI / 7)
          g.strokeStyle = '#6d6895'
          g.lineWidth = 1.6
          g.beginPath()
          g.ellipse(0, 0, 154, 52, 0, 0, tau)
          g.stroke()
          disk(154 * Math.cos(t + n), 52 * Math.sin(t + n), 6)
        }
        disk(0, 0, 16)
      } else {
        const x = 215 * Math.sin(t * 0.6),
          y = -55 * Math.cos(t * 0.6)
        g.strokeStyle = '#457765'
        g.beginPath()
        g.ellipse(0, 0, 215, 55, 0, 0, tau)
        g.stroke()
        g.translate(x, y)
        line(-72, 0, 72, 0, 9)
        line(0, -43, 0, 34, 14)
        line(-21, -32, 21, -32, 5)
        for (const a of [-60, 60]) {
          disk(a, 0, 14, '#386773')
          line(
            a + 27 * Math.cos(t * 13),
            6 * Math.sin(t * 13),
            a - 27 * Math.cos(t * 13),
            -6 * Math.sin(t * 13),
            4
          )
        }
      }
      g.restore()
      line(56, 414, 904, 414, 2, '#263a50')
      line(56, 414, 56 + (848 * j) / frames, 414)
      if (!proc.stdin.write(c.data())) await once(proc.stdin, 'drain')
    }
    proc.stdin.end()
    if ((await exit)[0] !== 0) throw Error(name)
  }
}
