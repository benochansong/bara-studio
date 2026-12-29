import { createCanvas, Path2D } from '@napi-rs/canvas'
import { writeFile } from 'node:fs/promises'
export type Layer = 'Studio' | 'Day' | 'Night' | 'Dawn' | 'Ridges' | 'Air' | 'Study' | 'Orbit' | 'Clear'
export async function graphic60(path: string, layer: Layer, clean = false) {
  const c = createCanvas(1920, 1080),
    g = c.getContext('2d')
  function disc(x: number, y: number, r: number, color: string) {
    g.fillStyle = color
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  function word(x: number, y: number, v: string, n = 35, color = '#eaf4ff') {
    g.fillStyle = color
    g.font = 'bold ' + n + 'px "Segoe UI"'
    g.fillText(v, x, y)
  }
  function line(x: number, y: number, w: number, h: number, color: string) {
    g.fillStyle = color
    g.fillRect(x, y, w, h)
  }
  function hills(y: number, amp: number, base: number, color: string) {
    g.fillStyle = color
    g.beginPath()
    g.moveTo(0, 1080)
    for (let i = 0; i <= 1920; i += 4)
      g.lineTo(
        i,
        y +
          amp * (Math.sin(i / 310 + base) + 0.45 * Math.cos(i / 105 + base) + 0.15 * Math.sin(i / 51 - base))
      )
    g.lineTo(1920, 1080)
    g.fill()
  }
  const day = layer === 'Day',
    night = layer === 'Night',
    warm = layer === 'Dawn'
  if (!['Air', 'Ridges', 'Clear'].includes(layer)) {
    const sky = g.createLinearGradient(0, 0, 0, 1080)
    sky.addColorStop(0, day ? '#194067' : warm ? '#604268' : night ? '#171d44' : '#0a1025')
    sky.addColorStop(0.7, day ? '#bde4db' : warm ? '#ffa471' : night ? '#4852a3' : '#152a50')
    sky.addColorStop(1, '#111f36')
    g.fillStyle = sky
    g.fillRect(0, 0, 1920, 1080)
  }
  if (day || warm || night || layer === 'Ridges') {
    if (layer !== 'Ridges') {
      disc(1250, 390, 211, warm ? '#fff1a3' : night ? '#aabaf9' : '#ffe4a0')
      for (let i = 1; i <= 9; i++)
        line(940, 394 + i * 21, 610, i, night ? '#39417f' : warm ? '#e7826b' : '#89bfcb')
      hills(605, 90, 3, night ? '#353776' : warm ? '#c66267' : '#3e8393')
      hills(712, 110, 1, night ? '#282966' : warm ? '#934661' : '#2e586c')
    }
    hills(827, 80, 5, layer === 'Ridges' ? '#13203d' : night ? '#191f4d' : warm ? '#603554' : '#1c3e57')
    hills(990, 140, 3, '#091932')
  } else if (layer === 'Air') {
    g.save()
    g.translate(700, 435)
    disc(0, 0, 124, '#f7b431')
    disc(0, 2, 97, '#d44737')
    disc(0, 2, 60, '#f9a352')
    for (const d of [-1, 1]) {
      g.strokeStyle = '#f9ecd2'
      g.lineWidth = 4
      g.beginPath()
      g.moveTo(91 * d, 79)
      g.lineTo(19 * d, 187)
      g.stroke()
    }
    line(-23, 180, 46, 29, '#f1dfc3')
    g.restore()
  } else if (layer === 'Studio') {
    for (let i = 0; i < 72; i++) {
      g.strokeStyle = 'rgba(65,139,255,' + (0.12 + i / 125) + ')'
      g.lineWidth = 3
      g.beginPath()
      g.ellipse(1600, 650, 420 + i * 17, 190 + i * 6, -0.5 + i * 0.004, 0, 2 * Math.PI)
      g.stroke()
    }
    g.save()
    g.translate(142, 152)
    g.scale(6, 6)
    g.fillStyle = 'white'
    g.fill(
      new Path2D(
        'M3 2h15.6c7.9 0 11.7 8.1 6.1 13.5C32 20.7 27.7 30 19.6 30H3v-6h5v1h10.7c5.3 0 5.7-6.5.3-6.5h-1.5v-5H19c4.4 0 4.5-6.5-.4-6.5H8v1H3Z M3 9.3 15.1 16 3 22.7Z'
      )
    )
    g.restore()
    if (!clean) word(155, 895, 'B A R A    /    S T U D I O', 35)
  } else if (layer === 'Study' || layer === 'Orbit') {
    disc(920, 505, 135, '#f8be52')
    for (let i = 0; i < 3; i++) {
      const r = 280 + i * 155
      g.strokeStyle = '#97c3ea'
      g.lineWidth = 3
      g.beginPath()
      g.ellipse(920, 505, r, r / 2, -0.32, 0, Math.PI * 2)
      g.stroke()
      const a = [0, 2.7, 5.4][i]
      disc(
        920 + r * Math.cos(a) * 0.95 + r * 0.157 * Math.sin(a),
        505 + r * 0.475 * Math.sin(a) - r * 0.315 * Math.cos(a),
        [30, 46, 59][i],
        ['#fc867e', '#43daca', '#ad9eff'][i]
      )
    }
    word(146, 145, 'ORBIT     /     01', 32, '#9fc4ff')
    word(136, 455, 'STAR', 36)
    line(140, 480, 570, 3, '#f8be52')
    word(1485, 702, 'PLANET', 36)
    line(1370, 728, 270, 3, '#ad9eff')
  } else if (layer === 'Clear') {
    for (let j = 0; j < 15; j++)
      for (let i = 0; i < 15; i++) {
        const d = Math.hypot(i - 7, j - 7)
        if (d <= 7) disc(960 + (i - 7) * 47, 524 + (j - 7) * 47, 21 - d, '#8dfde7cf')
      }
  }
  await writeFile(path, await c.encode('png'), { flag: 'wx' })
}
