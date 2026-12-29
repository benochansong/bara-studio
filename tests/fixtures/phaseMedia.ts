import { createCanvas } from '@napi-rs/canvas'
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync, constants } from 'node:fs'
import { resolve, join } from 'node:path'
import { chapters, topics } from './phaseScript'
export function phaseMedia(dir: string, big: boolean) {
  mkdirSync(dir, { recursive: true })
  function copy(from: string, name: string) {
    if (!existsSync(join(dir, name))) copyFileSync(join(from, name), join(dir, name), constants.COPYFILE_EXCL)
  }
  const source = resolve('test-output/BARA_AUTO_SYNC_PRODUCTION_DEMO/Media')
  for (const name of readdirSync(source)) if (!big || !name.endsWith('.png')) copy(source, name)
  copy(resolve('test-output/BARA_SOUND_BANK/Ambient'), 'Room Tone.wav')
  if (!big) return
  topics.forEach(([topic, ...lines], i) => {
    const file = join(dir, 'Topic' + i + '.png')
    if (existsSync(file)) return
    const c = createCanvas(1920, 1080),
      g = c.getContext('2d'),
      number = (i: number) => String(i + 1).padStart(2, '0')
    const chapter = Math.ceil(i / 3),
      accent = ['#7ff7dc', '#adc4ff', '#ffbd8d'][chapter % 3]
    const bg = g.createLinearGradient(0, 0, 1850, 910)
    bg.addColorStop(0, '#0a151f')
    bg.addColorStop(1, '#16354a')
    g.fillStyle = bg
    g.fillRect(0, 0, 1920, 1080)
    g.strokeStyle = '#c7ffee1f'
    g.lineWidth = 2
    for (let k = 0; k < 7; k++) {
      g.beginPath()
      g.arc(1530, 510, 130 + k * 60, 0, 2 * Math.PI)
      g.stroke()
      for (let j = 0; j < 6; j++) {
        const a = ((j * 60 + k * 9 + i * 15) * Math.PI) / 180
        g.fillStyle = (k + i) % 3 === 0 ? accent : '#c7ffee52'
        g.beginPath()
        g.arc(
          1530 + Math.cos(a) * (130 + k * 60),
          510 + Math.sin(a) * (130 + k * 60),
          k % 3 === 0 ? 11 : 6,
          0,
          2 * Math.PI
        )
        g.fill()
      }
    }
    const label = (x: number, y: number, size: number, s: string, color: string) => {
      g.font = 'bold ' + size + 'px "Malgun Gothic"'
      g.fillStyle = color
      g.fillText(s, x, y, 1160)
    }
    label(148, 146, 32, 'BARA    /    FIELD NOTES      +      ' + number(i) + '   OF   20', accent)
    label(148, 338, 40, 'CH ' + number(chapter) + '     ' + chapters[chapter], accent)
    label(140, 485, 102, topic, '#ffffff')
    label(148, 600, 44, lines[0], '#dae9fa')
    label(1430, 566, 134, number(i), accent)
    for (let j = 0; j < 20; j++) {
      g.fillStyle = j <= i ? accent : '#85a6ae55'
      g.fillRect(150 + j * 81, 762, 70, 6)
    }
    writeFileSync(file, c.toBuffer('image/png'), { flag: 'wx' })
  })
}
