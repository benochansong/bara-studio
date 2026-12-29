import { mkdirSync, existsSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createCanvas } from '@napi-rs/canvas'
const dir = resolve('test-output/BARA_STUDIO_LONGFORM_20MIN/Media')
mkdirSync(dir, { recursive: true })
function build(name, filter, ...args) {
  const file = join(dir, name)
  if (!existsSync(file))
    execFileSync(
      resolve('resources/ffmpeg/win32-x64/ffmpeg.exe'),
      ['-n', '-v', 'error', '-f', 'lavfi', '-i', filter, ...args, file],
      { windowsHide: true }
    )
}
build(
  'Second.mp4',
  "color=c=0x10192b:s=96x54:r=30:d=1200,drawbox=0:0:iw:ih:white:t=fill:enable='eq(mod(n,30),0)'",
  '-g',
  '30',
  '-c:v',
  'libx264',
  '-crf',
  '10'
)
build('Test pulse.wav', "aevalsrc='if(lt(mod(n,48000),960),0.6*sin(2*PI*1000*t),0)':s=48000:d=1200")
build('Bed.wav', "aevalsrc='0.014*sin(2*PI*110*t)+0.009*cos(2*PI*165*t)':s=48000:d=1200")
build('Cue.wav', "aevalsrc='if(lt(mod(t,8),.2),0.05*exp(-18*mod(t,8))*sin(2*PI*620*t),0)':s=48000:d=1200")
build('Air.wav', 'anoisesrc=color=pink:amplitude=0.01:r=48000:d=1200:seed=572')
build(
  'Orbit.mp4',
  "color=c=0x10213a:s=640x360:r=30:d=12,drawgrid=w=40:h=40:t=1:c=0x597497@0.23,drawtext=font='Arial':text='ORBIT     /     %{n}':x=45:y=160:fontsize=24:fontcolor=white,drawtext=font='Arial':text='O':x='360+140*sin(2*t)':y='140+85*cos(2*t)':fontsize=96:fontcolor=0x59edd8",
  '-g',
  '30',
  '-c:v',
  'libx264',
  '-crf',
  '13'
)
const surface = createCanvas(960, 540),
  c = surface.getContext('2d')
for (let j = 0; j < 100; j++) {
  const out = join(dir, 'Signal' + j + '.png')
  if (existsSync(out)) continue
  const hue = ['#63eada', '#fcaa77', '#93baff', '#c3a0fe', '#fdd46c'][Math.floor(j / 5) % 5]
  c.fillStyle = '#101b32'
  c.fillRect(0, 0, 960, 540)
  c.fillStyle = '#243956'
  for (let n = 0; n < 1800; n++) c.fillRect((n % 60) * 16, Math.floor(n / 60) * 18, 1.4, 1.4)
  c.strokeStyle = hue
  c.lineWidth = 1.3
  for (let i = 0; i < 15; i++) {
    c.beginPath()
    for (let s = 0; s <= 400; s++) {
      const a = (s * Math.PI) / 200,
        r = 122 + 2 * i + Math.sin(a * ((j % 7) + 2) + j + i / 10) * 32 + 16 * Math.sin(3 * a - i / 7)
      c.lineTo(667 + Math.cos(a) * r, 260 + Math.sin(a) * r)
    }
    c.stroke()
  }
  c.fillStyle = hue
  c.font = 'bold 24px Arial'
  c.fillText('SIGNAL    /    ' + String(j + 1).padStart(3, '0'), 65, 202)
  c.fillStyle = '#f1f7ff'
  c.font = 'bold 54px Malgun Gothic'
  c.fillText(['데이터의 흐름', '연결의 원리', '패턴과 신호', '변화의 리듬', '시각화 실험'][j % 5], 60, 280)
  c.fillStyle = '#adbddd'
  c.font = '19px Arial'
  c.fillText('B A R A    S T U D I O      +      M O T I O N', 65, 340)
  writeFileSync(out, surface.toBuffer('image/png'), { flag: 'wx' })
}
