import { createCanvas } from '@napi-rs/canvas'
import { resolve, join } from 'node:path'
import { mkdirSync, existsSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const root = resolve('test-output'),
  ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const demo = join(root, 'BARA_AUDIO_EFFECTS_DEMO/Media'),
  voice = join(root, 'BARA_VOICE_ENHANCEMENT_TEST/Media'),
  tmp = join(root, 'fx-inputs')
for (const dir of [demo, voice, tmp]) mkdirSync(dir, { recursive: true })
function make(dir, file, args, input) {
  const path = join(dir, file)
  if (!existsSync(path))
    execFileSync(ff, ['-nostdin', '-n', '-v', 'error', ...args, path], { input, windowsHide: true })
}
const hz = 48000
let seed = 39
const noise = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2147483648 - 1
const sine = (t) => Math.sin(t * Math.PI * 2)
const samples = new Float32Array(10 * hz)
for (let i = 0; i < samples.length; i++) {
  const t = i / hz,
    k = Math.floor(t),
    f = t - k
  const tone = 143 * t + 0.3 * sine(t * 1.5)
  const env = f > 0.11 && f < 0.88 && k > 0 ? Math.sin((Math.PI * (f - 0.11)) / 0.77) ** 2 : 0
  const value =
    env *
    ((k === 5 ? 0.07 : k === 6 ? 0.66 : 0.34) *
      (sine(tone) + 0.32 * sine(2 * tone) + 0.16 * sine(7 * tone) + 0.12 * sine(21 * tone)) +
      (f > 0.46 && f < 0.64 ? (k === 4 ? 0.32 : 0.07) * sine(6500 * t) : 0))
  samples[i] =
    value +
    (k === 1
      ? 0
      : noise() * (k === 3 ? 0.04 : 0.012) +
        sine(60 * t) * (k === 2 ? 0.064 : 0.013) +
        sine(315 * t) * (k === 3 ? 0.039 : 0.004))
}
for (const dir of [demo, voice])
  make(
    dir,
    'Speech.wav',
    ['-f', 'f32le', '-ar', '48000', '-ac', '1', '-i', 'pipe:0', '-c:a', 'pcm_s24le'],
    Buffer.from(samples.buffer)
  )
for (const [name, expr] of [
  ['Music', '.034*sin(2*PI*110*t)|.032*sin(2*PI*165*t)'],
  ['Sync', 'if(lt(mod(n,48000),960),.52*cos(2*PI*1000*t),0)'],
  ['Air', '.005*sin(2*PI*330*t)+.006*sin(2*PI*233*t)']
])
  make(demo, name + '.wav', [
    '-f',
    'lavfi',
    '-i',
    'aevalsrc=' + expr.replaceAll(',', '\\,') + ':s=48000:d=120',
    '-c:a',
    'pcm_s24le'
  ])
const rows = [
  'Original audio|Unprocessed input',
  'Parametric EQ|250 Hz   −6 dB     /     3.2 kHz   +4 dB',
  'Graphic EQ|10 bands     /     125 Hz   +4 dB     /     4 kHz   −5 dB',
  'Compressor|−23 dB     /     4:1     /     15 ms attack',
  'Limiter|−10 dB ceiling     /     3 ms lookahead',
  'Noise gate|−29 dB threshold     /     24 dB range',
  'Noise reduction|1,024 FFT     /     12 dB reduction     /     sampled profile',
  'De-esser|6.5 kHz     /     split band     /     10 dB range',
  'Reverb|2.1 s decay     /     36% wet',
  'Delay|240 ms L     /     365 ms R     /     36% feedback',
  'Creative voice|Telephone     /     350 Hz – 3.4 kHz     /     tube',
  'Voice enhancement|75 Hz high pass     /     EQ     /     3:1     /     de-esser     /     −1 dB'
]
for (const [i, row] of rows.entries()) {
  const c = createCanvas(1920, 1080),
    g = c.getContext('2d'),
    hue = ['#72adff', '#71e4bc', '#ffbf64', '#cfadff'][i % 4]
  const bg = g.createLinearGradient(0, 0, 1750, 1250)
  bg.addColorStop(0, '#101622')
  bg.addColorStop(1, '#19293e')
  g.fillStyle = bg
  g.fillRect(0, 0, 1920, 1080)
  function label(text, x, y, size, color = '#e7efff') {
    g.fillStyle = color
    g.font = 'bold ' + size + 'px Arial'
    g.fillText(text, x, y)
  }
  label('BARA    /    STUDIO', 120, 122, 32)
  label('AUDIO FX     •     48 kHz     /     STEREO', 1130, 122, 24, '#a7b7ce')
  label(String(i + 1).padStart(2, '0') + '     /     12', 120, 312, 38, hue)
  label(row.split('|')[0], 112, 464, 119)
  label(row.split('|')[1], 120, 555, 42, hue)
  for (let j = 0; j < 420; j++) {
    let peak = 0
    for (let k = 0; k < 1100; k++) peak = Math.max(peak, Math.abs(samples[j * 1142 + k]))
    g.fillStyle = hue
    g.fillRect(120 + j * 4, 745 - peak * 144, 2, 288 * peak + 1)
  }
  label('SYNTHETIC SPEECH     /     INPUT WAVEFORM', 120, 962, 26, '#a7b7ce')
  for (let j = 0; j < 12; j++) {
    g.fillStyle = j <= i ? hue : '#3c4f65'
    g.fillRect(1140 + j * 55, 945, 48, 12)
  }
  writeFileSync(join(tmp, 'card' + i + '.png'), c.toBuffer('image/png'))
}
make(demo, 'Reference.mp4', [
  '-framerate',
  '1/10',
  '-i',
  join(tmp, 'card%d.png'),
  '-vf',
  "fps=30,drawbox=x=1740:y=78:w=62:h=62:c=white:t=fill:enable='eq(mod(n,30),0)',format=yuv420p",
  '-t',
  '120',
  '-c:v',
  'libx264',
  '-preset',
  'veryfast',
  '-crf',
  '16',
  '-g',
  '30'
])
