import { createCanvas } from '@napi-rs/canvas'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
export const labels = [
  '다섯 가지 기술',
  '인공지능',
  '로봇 자동화',
  '반도체 산업',
  '양자컴퓨팅',
  '항공 모빌리티',
  '기술의 연결'
]
const theme = ['#66e4ca', '#b1bcff', '#ffab65', '#7cd5fa', '#dfa5ff', '#92dfbe', '#ffd668']
export function cards(dir: string, vertical: boolean, parts: { text: string; chapter: number }[]) {
  parts.forEach(({ text, chapter }, i) => {
    const file = join(dir, 'Plate' + i + '.png')
    if (existsSync(file)) return
    const w = vertical ? 1080 : 1920,
      h = vertical ? 1920 : 1080,
      c = createCanvas(w, h),
      g = c.getContext('2d')
    const ch = vertical ? (i < 2 ? 0 : i < 5 ? 1 : i < 8 ? 2 : i < 11 ? 3 : 4) : chapter
    const ink = theme[ch],
      x = vertical ? w / 2 : w * 0.74,
      y = vertical ? h * 0.56 : h * 0.47
    const fill = g.createLinearGradient(0, 0, w, h)
    fill.addColorStop(0, '#0a1320')
    fill.addColorStop(1, '#17293e')
    g.fillStyle = fill
    g.fillRect(0, 0, w, h)
    const words = (s: string, X: number, Y: number, size: number, col: string, max = w * 0.8) => {
      g.fillStyle = col
      g.font = 'bold ' + size + 'px "Malgun Gothic"'
      g.fillText(s, X, Y, max)
    }
    const dot = (a: number, b: number, r: number, color: string) => {
      g.beginPath()
      g.arc(a, b, r, 0, Math.PI * 2)
      g.fillStyle = color
      g.fill()
    }
    const line = (a: number, b: number, X: number, Y: number, width: number, color: string) => {
      g.strokeStyle = color
      g.lineWidth = width
      g.beginPath()
      g.moveTo(a, b)
      g.lineTo(X, Y)
      g.stroke()
    }
    const l = w * 0.09
    for (let a = -6; a <= 6; a++) for (let b = -6; b <= 6; b++) dot(x + a * 51, y + b * 51, 2.5, '#ffffff40')
    words('BARA   /   INDUSTRY      +      ' + String(i + 1).padStart(3, '0'), l, h * 0.136, 30, ink)
    words(
      vertical ? ['산업용 로봇', '01    위치', '02    힘', '03    경로', '세 가지 질문'][ch] : labels[ch],
      l,
      vertical ? 465 : 444,
      vertical ? 94 : 96,
      '#f8fafd'
    )
    const angle = i * 0.24
    if (ch === 2 || vertical) {
      g.lineCap = 'round'
      const arm = [
        [x - 164, y + 200],
        [x - 207, y - 106],
        [x + 44 + Math.sin(angle) * 57, y - 218],
        [x + 150 + Math.sin(angle) * 60, y - 47],
        [x + 150 + Math.sin(angle) * 60, y + 54]
      ]
      line(x - 262, y + 229, x - 68, y + 229, 35, ink)
      arm.slice(1).forEach(([a, b], j) => {
        line(...([arm[j][0], arm[j][1], a, b, 62 - j * 11, '#d5e4eb'] as const))
      })
      for (const [a, b] of arm) {
        dot(a, b, 39, ink)
        dot(a, b, 20, '#132233')
      }
      const [a, b] = arm[4]
      for (const k of [-1, 1]) {
        line(a, b + 21, a + k * 54, b + 68, 18, ink)
        line(a + k * 54, b + 68, a + k * 54, b + 117, 18, ink)
      }
      g.fillStyle = '#5f94b8'
      g.fillRect(a - 38, b + 81, 76, 72)
    } else if (ch === 3) {
      for (let j = 0; j < 11; j++)
        for (const z of [-1, 1]) {
          const d = 36 * (j - 5)
          line(x + z * 260, y + d, x + z * 165, y + d, 6, ink)
          line(x + d, y + z * 260, x + d, y + z * 165, 6, ink)
        }
      g.fillStyle = '#203f5f'
      g.fillRect(x - 202, y - 202, 404, 404)
      for (let a = 0; a < 7; a++)
        for (let b = 0; b < 7; b++) {
          g.fillStyle = (a + b + i) % 4 ? ink + '66' : ink
          g.fillRect(x - 166 + a * 48, y - 166 + b * 48, 41, 41)
        }
    } else {
      for (let z = 1; z <= 5; z++) {
        g.strokeStyle = ink + '65'
        g.lineWidth = 3
        g.beginPath()
        g.ellipse(x, y, 280, ch === 4 ? 103 : 55 * z, angle + z * 0.62, 0, 2 * Math.PI)
        g.stroke()
        const a = x + 280 * Math.cos(angle + z * 0.62),
          b = y + 280 * Math.sin(angle + z * 0.62)
        line(a, b, x, y, 2, ink + '64')
        dot(a, b, 13, ink)
      }
      dot(x, y, 48, ink)
      dot(x, y, 21, '#122739')
    }
    if (!vertical) words(text.replace(/\.$/, ''), l, 561, 44, '#bfd0e5', w * 0.46)
    const bottom = vertical ? 1380 : 723
    line(l, bottom, w - l, bottom, 5, '#384858')
    line(l, bottom, l + ((w - 2 * l) * (i + 1)) / parts.length, bottom, 6, ink)
    words('BARA STUDIO    ·    설명용 그래픽    /    편집 검증본', l, bottom + 56, 24, '#99aabe')
    writeFileSync(file, c.toBuffer('image/png'), { flag: 'wx' })
  })
}
