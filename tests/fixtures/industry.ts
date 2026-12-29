import { createCanvas } from '@napi-rs/canvas'
import { join } from 'node:path'
import { existsSync, writeFileSync } from 'node:fs'
export const titles = [
  '미래를 바꾸는',
  '인공지능',
  '로봇 자동화',
  '차세대 반도체',
  '양자컴퓨팅',
  '항공 모빌리티',
  '기술 투자의 규모',
  '프로젝트 일정',
  '프로세서의 역할'
]
export function industry(dir: string, summary = false) {
  const en = [
    'FIVE TECHNOLOGIES',
    'ARTIFICIAL INTELLIGENCE',
    'ROBOTICS',
    'SEMICONDUCTORS',
    'QUANTUM COMPUTING',
    'AIR MOBILITY',
    'INVESTMENT',
    'TIMELINE',
    'PROCESSORS'
  ]
  const sub = [
    '5가지 산업 기술',
    '데이터에서 패턴을 찾는 기술',
    '반복 작업을 맡는 기계',
    '더 작고 효율적인 회로',
    '양자의 상태를 활용하는 연산',
    '하늘로 넓어지는 이동 경로',
    '예시 금액   5,000만 원',
    '가상 목표   2027년 12월',
    'CPU와 GPU'
  ]
  if (summary) {
    en[6] = 'FROM PARTS TO FLIGHT'
    sub[6] = '우리 주변의 다섯 가지 기술'
  }
  for (const [i, title] of (summary ? [...titles.slice(0, 6), '부품에서 하늘까지'] : titles).entries()) {
    const file = join(dir, 'Field' + i + '.png')
    if (existsSync(file)) continue
    const c = createCanvas(1920, 1080),
      g = c.getContext('2d'),
      ink = ['#72e5cf', '#a9c8ff', '#ffb490', '#7dd8ff', '#c3b1ff'][i % 5]
    const b = g.createRadialGradient(1400, 470, 50, 1400, 470, 1160)
    b.addColorStop(0, '#203c52')
    b.addColorStop(1, '#091323')
    g.fillStyle = b
    g.fillRect(0, 0, 1920, 1080)
    function label(s: string, x: number, y: number, n: number, color = '#f6f9ff') {
      g.font = 'bold ' + n + 'px "Malgun Gothic", sans-serif'
      g.fillStyle = color
      g.fillText(s, x, y)
    }
    label('BARA    /    STUDIO', 124, 110, 30)
    label('미래 산업 기술     /     0' + (1 + i), 1500, 110, 24, ink)
    g.fillStyle = '#334a5c'
    g.fillRect(124, 151, 1672, 2)
    label(en[i], 124, 345, 32, ink)
    label(title, 118, 487, 95)
    label(sub[i], 125, 598, 46, '#d2dfef')
    for (let j = 0; j < (summary ? 7 : 9); j++) {
      g.fillStyle = j === i ? ink : '#3b5368'
      g.fillRect(125 + j * 72, 732, 60, 6)
    }
    g.save()
    g.translate(1425, 474)
    const circle = (x: number, y: number, r: number) => {
      g.beginPath()
      g.arc(x, y, r, 0, 2 * Math.PI)
      g.fill()
    }
    for (let j = 0; j < 72; j++) {
      const a = (j * Math.PI) / 36,
        r = 206 + Math.sin((i + 2) * a) * 36
      g.strokeStyle = j % 4 === 0 ? ink : '#507284'
      g.lineWidth = j % 4 === 0 ? 2 : 1
      g.beginPath()
      g.moveTo(267 * Math.cos(a), 267 * Math.sin(a))
      g.lineTo(r * Math.cos(a), r * Math.sin(a))
      g.stroke()
      g.fillStyle = ink
      circle(r * Math.cos(a), r * Math.sin(a), j % 4 === 0 ? 4 : 2)
    }
    g.textAlign = 'center'
    label(['05', 'AI', '01', 'nm', 'Q', '↗', summary ? '05' : '₩', '12', 'GPU'][i], 0, 36, 90, ink)
    g.restore()
    writeFileSync(file, c.toBuffer('image/png'), { flag: 'wx' })
  }
}
