import { createCanvas } from '@napi-rs/canvas'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const root = resolve('test-output')
const mixer = process.argv.includes('--mixer')
const fixture = resolve('test-output', mixer ? 'mixer-fixtures' : 'audio-fixtures')
mkdirSync(fixture, { recursive: true })
function render(dir, name, args) {
  const f = join(dir, name)
  if (!existsSync(f)) execFileSync(ff, ['-nostdin', '-n', '-v', 'error', ...args, f], { windowsHide: true })
}
function sound(dir, name, expression, seconds = 2, hz = 48000, codec = 'pcm_s24le') {
  render(dir, name + '.wav', [
    '-f',
    'lavfi',
    '-i',
    expression.startsWith('anoise')
      ? expression + ':r=' + hz + ':d=' + seconds + ':seed=546'
      : "aevalsrc='" + expression + "':s=" + hz + ':d=' + seconds,
    '-c:a',
    codec
  ])
}
const signals = {
  silence: '0',
  impulse: 'if(eq(n,12345),.75,0)',
  tone: '.5*sin(2*PI*440*t)',
  stereo: '.5*sin(2*PI*1000*t)|.25*sin(2*PI*5000*t)',
  white: 'anoisesrc=color=white:a=.1',
  pink: 'anoisesrc=color=pink:a=.1',
  sweep: '.4*sin(2*PI*(100*t+1300*t*t))',
  left: '.25*sin(2*PI*100*t)|0',
  right: '0|.5*sin(2*PI*1000*t)',
  effect: 'exp(-12*t)*.5*sin(2*PI*440*t)',
  clock: 'if(eq(mod(n,48000),0),.5,0)',
  speech: 'if(between(t,1,3),0,.35*sin(2*PI*440*t))'
}
for (const [k, v] of Object.entries(signals)) sound(fixture, k, v, 4)
for (const rate of [8000, 16000, 22050, 32000, 44100, 48000, 88200, 96000, 192000])
  for (const codec of ['pcm_s16le', 'pcm_s24le', 'pcm_f32le'])
    sound(fixture, '시험 음원 ' + rate + ' ' + codec, signals.stereo, 2, rate, codec)
for (const ext of ['aac', 'm4a', 'aiff', 'wma', 'mp3', 'ogg', 'flac', 'opus'])
  render(fixture, 'Format.' + ext, ['-i', join(fixture, 'stereo.wav')])
render(fixture, 'dual.mkv', [
  '-f',
  'lavfi',
  '-i',
  'color=navy:r=30:d=4',
  '-i',
  join(fixture, 'left.wav'),
  '-i',
  join(fixture, 'right.wav'),
  '-map',
  '0:v',
  '-map',
  '1:a',
  '-map',
  '2:a',
  '-metadata:s:a:0',
  'language=kor',
  '-metadata:s:a:1',
  'language=eng',
  '-c:a',
  'flac'
])
writeFileSync(
  join(fixture, 'signals.json'),
  JSON.stringify(
    {
      signals,
      hz: 48000,
      impulse: 12345,
      peak: 0.75,
      stereoPeak: [0.5, 0.25],
      stereoRms: [0.5 / Math.SQRT2, 0.25 / Math.SQRT2]
    },
    null,
    2
  )
)
const captions = mixer
  ? [
      'Full mix',
      'Track fader',
      'Pan sweep',
      'Stereo width',
      'Mute & isolation',
      'Automation',
      'Voice bus',
      'Music bus',
      'Send & return',
      'Snapshot A / B',
      'Six channels',
      'Master fade'
    ]
  : [
      'Opening fade',
      'Reference pulse',
      'Music gain',
      'Sound effects',
      'Room tone',
      'Automation',
      'Crossfade',
      'Stereo balance',
      'Silence detection',
      'Normalization',
      'Together',
      'Fade out'
    ]
function card(index, long) {
  const c = createCanvas(1920, 1080),
    g = c.getContext('2d')
  const hue = ['#60a5fa', '#47e6a0', '#ffc25a', '#bc95ff'][index % 4]
  const bg = g.createRadialGradient(1460, 520, 0, 1380, 490, 1150)
  bg.addColorStop(0, hue + '34')
  bg.addColorStop(1, '#101520')
  g.fillStyle = '#0b1120'
  g.fillRect(0, 0, 1920, 1080)
  g.fillStyle = bg
  g.fillRect(0, 0, 1920, 1080)
  function label(str, x, y, size, col) {
    g.font = 'bold ' + size + 'px Arial'
    g.fillStyle = col
    g.fillText(str, x, y)
  }
  label('BARA   /   STUDIO', 120, 124, 31, '#ebf2ff')
  label(
    mixer ? 'MIXER     +     48 kHz      /      24 BIT' : 'SOUND LAB     +     48 kHz      /      24 BIT',
    1120,
    124,
    23,
    '#a3b6cf'
  )
  label(
    long
      ? '20   MINUTES      /      A–V SYNC'
      : '0' + Math.floor((index + 1) / 10) + ((index + 1) % 10) + '     /     012',
    120,
    295,
    35,
    hue
  )
  label(long ? 'Time reference' : captions[index], 112, 430, 124, '#f0f5ff')
  for (let i = 0; i < 210; i++) {
    const u = i / 210,
      v =
        15 +
        150 * Math.abs(Math.sin(Math.PI * 3 * u + index) * Math.sin(u * Math.PI) * Math.cos(44 * u + index))
    g.fillStyle = hue
    g.fillRect(120 + i * 8, 683 - v, 5, v * 2)
  }
  label('01    PULSE', 120, 968, 30, '#60a5fa')
  label('02    MUSIC', 558, 968, 30, '#47e6a0')
  label('03    EFFECTS', 980, 968, 30, '#ffc25a')
  label('04    AMBIENCE', 1420, 968, 30, '#bc95ff')
  return c.toBuffer('image/png')
}
for (const long of [false, true]) {
  const name = mixer
    ? long
      ? 'BARA_AUDIO_MIXER_LONGFORM'
      : 'BARA_AUDIO_MIXER_DEMO'
    : long
      ? 'BARA_AUDIO_LONGFORM_20MIN'
      : 'BARA_AUDIO_ENGINE_DEMO'
  const dir = join(root, name, 'Media'),
    d = long ? 1200 : 60
  mkdirSync(dir, { recursive: true })
  sound(
    dir,
    'Pulse',
    'if(lt(mod(n,48000),960),.62*cos(2*PI*1000*t),0)' +
      (long ? '' : '*between(t,5,54.99)*(1-between(t,41,44.99))'),
    d
  )
  sound(
    dir,
    'Music',
    '.085*(.65+.35*cos(PI*4*t))*sin(2*PI*110*t)+.032*sin(2*PI*165*t)+.018*sin(2*PI*220*t)',
    d + 4
  )
  sound(dir, 'Chime', '.24*exp(-6*t)*sin(2*PI*880*t)|.18*exp(-5*t)*sin(2*PI*1320*t)', 1)
  sound(dir, 'Air', 'anoisesrc=color=pink:a=0.04', d)
  for (let i = 0; i < (long ? 1 : 12); i++)
    writeFileSync(join(fixture, (long ? 'long' : 'card') + i + '.png'), card(i, long))
  const sec = long ? 1 : 60
  render(fixture, 'reel' + sec + '.mp4', [
    ...(long ? ['-loop', '1'] : []),
    '-framerate',
    long ? '30' : '1/5',
    '-i',
    join(fixture, long ? 'long0.png' : 'card%d.png'),
    '-vf',
    "fps=30,drawbox=x=1740:y=78:w=62:h=62:c=white:t=fill:enable='eq(mod(n,30),0)',format=yuv420p",
    '-t',
    String(sec),
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '16',
    '-g',
    '30'
  ])
  render(dir, 'Reference.mp4', [
    '-stream_loop',
    long ? '1199' : '0',
    '-i',
    join(fixture, 'reel' + sec + '.mp4'),
    '-c',
    'copy'
  ])
}
if (mixer) {
  const dir = join(root, 'BARA_AUDIO_ROUTING_TEST', 'Media')
  mkdirSync(dir, { recursive: true })
  for (const [i, v] of [
    '.1*sin(2*PI*220*t)',
    '.1*sin(2*PI*440*t)',
    '.1*sin(2*PI*880*t)',
    '.1*sin(2*PI*1000*t)',
    'if(eq(n,12345),.5,0)',
    '.1*sin(2*PI*160*t)|.1*sin(2*PI*320*t)',
    '.1*sin(2*PI*640*t)|0',
    '0|.1*sin(2*PI*1280*t)'
  ].entries())
    sound(dir, 'Sig' + (i + 1), v, 4)
} else sound(fixture, 'Hour', signals.tone, 3601, 16000, 'pcm_s16le')
