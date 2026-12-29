import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { writeFileSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { createCanvas, loadImage } = require(resolve('.tools/graphics/node_modules/@napi-rs/canvas'))
const [
  folder = 'transform',
  id = 'BARA_STUDIO_TRANSFORM_TEST',
  list = '60,210,360,510,660,810,960,1200,1500,1710'
] = process.argv.slice(2)
const frames = list.split(',').map(Number)
const root = 'verification/' + folder,
  video = 'test-output/' + id + '/Exports/' + id + '.mp4'
const sheet = createCanvas(1100, frames.length * 285 + 108),
  c = sheet.getContext('2d')
c.fillStyle = '#121419'
c.fillRect(0, 0, sheet.width, sheet.height)
c.font = 'bold 25px "Segoe UI"'
c.fillStyle = '#eaf2ff'
c.fillText('BARA STUDIO    /    ' + folder.toUpperCase(), 32, 43)
c.fillStyle = '#68dec7'
c.font = 'bold 16px "Segoe UI"'
c.fillText('PROGRAM MONITOR', 98, 84)
c.fillText('MP4   /   DECODED', 598, 84)
for (const [i, n] of frames.entries()) {
  const pic = await loadImage(root + '/preview-' + n + '.png')
  const target = await loadImage(
    execFileSync(
      resolve('resources/ffmpeg/win32-x64/ffmpeg.exe'),
      [
        '-v',
        'error',
        '-ss',
        String(n / 30),
        '-i',
        video,
        '-frames:v',
        '1',
        '-vf',
        'scale=480:270',
        '-vcodec',
        'png',
        '-f',
        'image2pipe',
        '-'
      ],
      { windowsHide: true }
    )
  )
  const y = 100 + i * 285
  c.drawImage(pic, 98, y, 480, 270)
  c.drawImage(target, 598, y, 480, 270)
  c.fillStyle = '#afc7ee'
  c.fillText(+(n / 30).toFixed(2) + ' s', 26, y + 140)
}
writeFileSync(root + '/comparison.png', sheet.toBuffer('image/png'))
