import { existsSync, copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { createCanvas } from '@napi-rs/canvas'
import { join } from 'node:path'
mkdirSync('verification/subtitles', { recursive: true })
for (const name of ['DEMO', 'SHORTS', 'LONGFORM', 'STRESS_TEST']) {
  const root = join('test-output', 'BARA_SUBTITLE_' + name, 'Media')
  mkdirSync(root, { recursive: true })
  if (name === 'DEMO') {
    for (const file of [
      'Music.wav',
      'Narration Test.wav',
      'Study0.png',
      'Study1.png',
      'Study2.png',
      'Study3.png'
    ]) {
      if (!existsSync(join(root, file)))
        copyFileSync(join('test-output/BARA_TITLE_DESIGN_DEMO/Media', file), join(root, file))
    }
  }
  if (name === 'SHORTS') {
    for (let j = 0; j < 3; j++) {
      const dest = join(root, 'Plate' + j + '.png')
      if (existsSync(dest)) continue
      const s = createCanvas(1080, 1920),
        c = s.getContext('2d')
      const g = c.createLinearGradient(0, 0, 810, 1920)
      g.addColorStop(0, ['#065d76', '#563782', '#7d362a'][j])
      g.addColorStop(1, '#070e1e')
      c.fillStyle = g
      c.fillRect(0, 0, 1080, 1920)
      c.strokeStyle = '#ffffff25'
      c.lineWidth = 2
      for (let k = 0; k < 34; k++) {
        c.beginPath()
        c.ellipse(500 + 9 * k, 658, 360, 90 + k * 6, Math.PI * (k / 110 - 0.25), 0, 2 * Math.PI)
        c.stroke()
      }
      c.fillStyle = '#d8f9ff'
      c.font = 'bold 26px Segoe UI'
      c.fillText('B A R A    /    C A P T I O N S', 100, 230)
      c.font = 'bold 172px Segoe UI'
      c.fillText('0' + (j + 1), 100, 472)
      c.font = '26px Malgun Gothic'
      c.fillText('자막 디자인 테스트    ·    추정 시간', 100, 1650)
      writeFileSync(dest, s.toBuffer('image/png'), { flag: 'wx' })
    }
  }
}
