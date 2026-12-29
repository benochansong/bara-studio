import { resolve, join } from 'node:path'
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const dir = resolve('test-output/BARA_STUDIO_PRODUCTION_DEMO')
const script = join(dir, 'Script')
const media = join(dir, 'Media')
mkdirSync(media, { recursive: true })
const tool = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const hz = 48000,
  T = 2 * Math.PI
const lines = readFileSync('tests/fixtures/narration.ko.txt', 'utf8').trim().split(/\r?\n/)
function write(name, data) {
  const dest = join(media, name + '.wav')
  if (!existsSync(dest))
    execFileSync(
      tool,
      [
        '-v',
        'error',
        '-n',
        '-f',
        'f32le',
        '-ar',
        '48000',
        '-ac',
        '1',
        '-i',
        'pipe:0',
        '-c:a',
        'pcm_s16le',
        dest
      ],
      { input: Buffer.from(data.buffer), windowsHide: true }
    )
}
const newAudio = () => new Float32Array(hz * 180),
  voice = newAudio(),
  notes = newAudio(),
  air = newAudio(),
  fx = newAudio(),
  blocks = []
const stamp = (s) => new Date(s * 1000).toISOString().slice(11, 23)
for (let i = 0; i < lines.length; i++) {
  const line = execFileSync(
    tool,
    [
      '-v',
      'error',
      '-i',
      join(script, 'line' + i + '.wav'),
      '-af',
      'atempo=1.05',
      '-ac',
      '1',
      '-ar',
      '48000',
      '-f',
      'f32le',
      'pipe:1'
    ],
    { windowsHide: true }
  )
  const pcm = new Float32Array(line.buffer, line.byteOffset, line.length / 4)
  const sec = i * 5 + 0.38
  if (pcm.length > hz * 4.6) throw Error(lines[i])
  let peak = 0.001
  for (const x of pcm) peak = Math.max(peak, Math.abs(x))
  const gain = Math.min(2.6, 0.62 / peak)
  for (let j = 0; j < pcm.length; j++) voice[Math.round(sec * hz) + j] = pcm[j] * gain
  blocks.push({ start: sec, duration: pcm.length / hz, text: lines[i] })
}
for (const [name, data] of Object.entries({
  'script.json': JSON.stringify(blocks, null, 2),
  'Narration.ko.srt': lines
    .map((s, i) =>
      [i + 1, stamp(i * 5 + 0.3).replace('.', ',') + ' --> ' + stamp(i * 5 + 4.8).replace('.', ','), s].join(
        '\n'
      )
    )
    .join('\n\n')
})) {
  const path = join(script, name)
  if (!existsSync(path)) writeFileSync(path, data, { flag: 'wx' })
}
write('Narration', voice)
const chords = [
  [38, 57, 60, 65, 69],
  [34, 53, 57, 62, 65],
  [41, 57, 60, 64, 67],
  [36, 55, 60, 62, 67],
  [31, 53, 58, 62, 69],
  [34, 53, 57, 60, 65],
  [38, 57, 62, 65, 72],
  [36, 55, 60, 64, 67]
]
let seed = 477,
  noise = 0
function tone(start, len, n, v, fall, atk = 0.035) {
  const f = 440 * 2 ** ((n - 69) / 12)
  for (let j = 0, i = Math.round(start * hz); i < notes.length && j < len * hz; i++, j++) {
    const t = j / hz
    notes[i] +=
      v *
      Math.min(1, t / atk, (len - t) * 5) *
      Math.exp(-t * fall) *
      (Math.sin(T * f * t) + 0.13 * Math.sin(T * 2 * f * t) + 0.06 * Math.sin(T * 3.001 * f * t))
  }
}
for (let i = 0; i < 72; i++) {
  const start = 2.5 * i,
    chord = chords[i % 8]
  chord.forEach((n, k) => tone(start + k * 0.018, 3.4, n, k ? 0.013 : 0.041, 0.43, 0.24))
  const melody = [4, 3, 2, 1, 3, 2, 4, 3]
  for (let k = 0; k < 8; k++)
    if ((k % 2 === 0 || i % 4 === 3) && i < 71)
      tone(
        start + k * 0.3125,
        1.31,
        chord[melody[(k + Math.floor(i / 4)) % 8]] + (k === 6 ? 12 : 0),
        0.022,
        3.2,
        0.007
      )
  if (i > 3 && i < 64)
    for (let k = 0; k < 4; k++)
      for (let j = 0; j < hz * 0.21; j++) {
        const t = j / hz
        notes[Math.round((start + k * 0.625) * hz) + j] +=
          0.035 * Math.sin(T * (48 * t + 2 * (1 - Math.exp(-t * 38)))) * Math.exp(-18 * t)
      }
}
for (let i = 0; i < air.length; i++) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  noise = 0.975 * noise + 0.025 * (seed / 2147483648 - 1)
  const t = i / hz
  air[i] = noise * 0.035 * (0.8 + 0.2 * Math.sin(t))
  for (const cut of [10, 40, 55, 70, 100, 130, 160, 175])
    if (Math.abs(t - cut) < 0.65) {
      const d = t - cut
      fx[i] +=
        0.27 * noise * Math.exp(-Math.abs(d) * 6) +
        (d >= 0 ? 0.04 * Math.sin(T * 523.25 * d) * Math.exp(-d * 12) : 0)
    }
}
write('BackgroundMusic', notes)
write('SoundEffects', fx)
write('Ambient', air)
console.log(blocks.length, 'lines. Longest', Math.max(...blocks.map((x) => x.duration)))
