import { createCanvas } from '@napi-rs/canvas'
import { existsSync, mkdirSync, writeFileSync, readdirSync, copyFileSync, constants } from 'node:fs'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
const root = resolve('test-output'),
  src = join(root, 'BARA_AUDIO_LIBRARY_DEMO'),
  ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const titles = [
  '미래 산업 기술과 직업의 변화',
  '학습하는 기계',
  '로봇과 함께하는 공장',
  '공간을 설계하는 기술',
  '이동을 바꾸는 데이터',
  '새로운 직업의 지도',
  '다음 질문을 향해'
]
const labels = [
  'FUTURE OF WORK',
  'MACHINE LEARNING',
  'ROBOTICS',
  'DIGITAL CONSTRUCTION',
  'MOBILITY',
  'CAREER PATHS',
  'PERSPECTIVE'
]
const palette = ['#4ef1cc', '#7fd7ff', '#ffb66a', '#ffc660', '#52e6d1', '#bfacff', '#70edba']
function art(i) {
  const j = i % 7,
    col = palette[j],
    c = createCanvas(1920, 1080),
    x = c.getContext('2d')
  const bg = x.createRadialGradient(1370, 480, 5, 1370, 480, 1260)
  bg.addColorStop(0, '#153450')
  bg.addColorStop(1, '#060d1c')
  x.fillStyle = bg
  x.fillRect(0, 0, 1920, 1080)
  function line(a, b, d, e, stroke, w = 2) {
    x.beginPath()
    x.moveTo(a, b)
    x.lineTo(d, e)
    x.strokeStyle = stroke
    x.lineWidth = w
    x.stroke()
  }
  for (let k = 0; k < 49; k++) {
    line(k * 40, 0, k * 40, 1080, '#ffffff0a', 1)
    line(0, k * 40, 1920, k * 40, '#ffffff0a', 1)
  }
  function dot(a, b, r, fill) {
    x.beginPath()
    x.arc(a, b, r, 0, Math.PI * 2)
    x.fillStyle = fill
    x.fill()
  }
  function label(s, a, b, size, fill = '#f9fcff') {
    x.font = 'bold ' + size + 'px "Malgun Gothic", "Arial"'
    x.fillStyle = fill
    x.fillText(s, a, b)
  }
  label('BARA    /    FIELD NOTES', 120, 110, 25, col)
  line(120, 150, 1800, 150, '#abc3d366')
  label(String(j + 1).padStart(2, '0') + '     /     07', 1600, 110, 25)
  label(labels[j], 120, 438, 32, col)
  label(titles[j], 115, 540, j === 0 ? 59 : 68)
  line(120, 610, 300, 610, col, 6)
  label(
    [
      '기술과 사람',
      '데이터  /  분류  /  검토',
      '움직임  /  경로  /  정밀 제어',
      '모형  /  측량  /  설계',
      '센서  /  주행  /  실험',
      '관찰  /  분석  /  협업',
      '발견  /  탐구  /  성장'
    ][j],
    120,
    700,
    28,
    '#adbed0'
  )
  for (let k = 0; k < 7; k++) line(120 + k * 240, 993, 350 + k * 240, 993, k <= j ? col : '#344456', 5)
  x.translate(1380, 540)
  x.rotate(i >= 7 ? 0.28 : 0)
  if (j === 2) {
    const path = [
      [-175, 260],
      [-230, -60],
      [20, -260],
      [225, -70],
      [155, 80]
    ]
    path.forEach(([a, b], n) => {
      const [d, e] = path[n + 1] ?? [55, 135]
      line(a, b, d, e, col + '77', 56)
      line(a, b, d, e, '#13273c', 40)
      line(a, b, d, e, col, 2)
    })
    for (const [a, b] of path) {
      dot(a, b, 49, col)
      dot(a, b, 43, '#12243b')
      dot(a, b, 16, col)
    }
    line(-288, 308, -44, 308, col, 18)
    line(155, 80, 216, 174, col, 14)
  } else if (j === 3 || j === 5) {
    for (let k = -2; k < 3; k++)
      for (let h = -2; h <= 2; h++) {
        const a = (k - h) * 72,
          b = (k + h) * 36 + 130,
          H = 70 + (180 * (1 + Math.sin(k + 2 * h + i))) / 2
        for (let u = 0; u < 3; u++)
          line(
            a + (u - 1) * 62,
            b + (u === 1 ? 31 : 0),
            a + (u - 1) * 62,
            b - H + (u === 1 ? 31 : 0),
            col + '80',
            2
          )
        for (let m = 0; m <= H; m += 20) {
          line(a - 62, b - m, a, b - m + 31, col + '70')
          line(a, b - m + 31, a + 62, b - m, col + '60')
        }
        x.beginPath()
        x.moveTo(a - 63, b - H)
        x.lineTo(a, b - H - 31)
        x.lineTo(a + 63, b - H)
        x.lineTo(a, b - H + 31)
        x.closePath()
        x.fillStyle = col + 'cc'
        x.fill()
      }
  } else if (j === 1) {
    for (let k = 0; k < 5; k++)
      for (let m = -3; m <= 3; m++) {
        const a = k * 133 - 266,
          b = m * 85
        if (k < 4)
          for (let n = -3; n <= 3; n++)
            line(a, b, a + 133, n * 85, Math.abs(n - m) < 2 ? col + '84' : col + '22', 2)
        dot(a, b, 14, col)
        dot(a, b, 9, '#0d2943')
      }
  } else {
    for (let k = 0; k < 56; k++) {
      x.beginPath()
      x.ellipse(0, 0, 338 - k * 1.3, 105 + k * 2.25, k * (j === 4 ? 0.014 : 0.055), 0, Math.PI * 2)
      x.strokeStyle = col + (k % 7 ? '77' : 'ee')
      x.lineWidth = k % 7 ? 1.2 : 3
      x.stroke()
    }
    dot(0, 0, 13, col)
  }
  return c.toBuffer('image/png')
}
for (const long of [true, false]) {
  const media = join(long ? join(root, 'BARA_AUTO_SOUND_DESIGN_TEST') : src, 'Media')
  mkdirSync(media, { recursive: true })
  function copy(dir, f) {
    if (!existsSync(join(media, f))) copyFileSync(join(dir, f), join(media, f), constants.COPYFILE_EXCL)
  }
  for (const sub of ['Ambient', 'Music', 'SFX']) {
    const dir = join(root, 'BARA_SOUND_BANK', sub)
    for (const f of readdirSync(dir))
      if (
        sub !== 'SFX' ||
        /Sweep|Whoosh|Zoom|Machine|Movement|Hit|Impact|Chime|Reveal|Click|Tick|Rank|Digital|Pulse|Notification|Transition|Riser/i.test(
          f
        )
      )
        copy(dir, f)
  }
  copy(join(root, 'BARA_STUDIO_PRODUCTION_DEMO/Media'), 'Scene2.mp4')
  for (let i = 0; i < 14; i++) {
    const f = join(media, 'Panel' + i + '.png')
    if (!existsSync(f)) writeFileSync(f, art(i), { flag: 'wx' })
  }
  const voice = join(media, 'Narrator.wav')
  if (!existsSync(voice)) {
    const args = [],
      mix = []
    for (let i = 0; i < 24; i++) {
      args.push('-i', join(src, 'Script/line' + i + '.wav'))
      mix.push('[' + i + ':a]adelay=' + (1800 + i * 7500) + ':all=1[v' + i + ']')
    }
    const r = spawnSync(ff, [
      '-loglevel',
      'error',
      '-n',
      ...args,
      '-filter_complex',
      mix.join(';') +
        ';' +
        mix.map((_, i) => '[v' + i + ']').join('') +
        'amix=inputs=24:normalize=0,apad=whole_dur=180',
      '-t',
      '180',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-c:a',
      'pcm_s24le',
      voice
    ])
    if (r.status) throw Error(String(r.stderr))
  }
}
