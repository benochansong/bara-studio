import { createCanvas } from '@napi-rs/canvas'
import { join } from 'node:path'
import { mkdirSync, existsSync, writeFileSync } from 'node:fs'
const charts = 'verification/color/charts'
mkdirSync(charts, { recursive: true })
const save = (path, data) => {
  if (!existsSync(path)) writeFileSync(path, data, { flag: 'wx' })
}
const bars = [
  [255, 255, 255],
  [255, 255, 0],
  [0, 255, 255],
  [0, 255, 0],
  [255, 0, 255],
  [255, 0, 0],
  [0, 0, 255],
  [0, 0, 0]
]
const mono = (v) => [v, v, v]
const samples = {
  bars: (x) => bars[x >> 5],
  gray: (x) => mono(x),
  bw: (x) => mono(x < 128 ? 0 : 255),
  primary: (x) => [bars[5], bars[3], bars[6]][Math.floor((x * 3) / 256)],
  secondary: (x) => bars[[1, 2, 4][Math.floor((x * 3) / 256)]],
  saturation: (x, y) =>
    bars[1 + Math.floor((y * 6) / 128)].map((v) => Math.round(128 + ((v - 128) * x) / 255)),
  exposure: (x) => mono(Math.min(255, Math.round(46 * 2 ** ((x >> 5) - 4)))),
  temperature: (x) => [255 - x, 127, x],
  shadow: (x) => mono(x >> 3),
  highlight: (x) => mono(224 + (x >> 3)),
  alpha: (x) => [250, 160, 60, x],
  banding: (x) => [x, Math.floor(x / 2), 255 - x]
}
for (const [k, f] of Object.entries(samples)) {
  const c = createCanvas(256, 128),
    ctx = c.getContext('2d'),
    img = ctx.createImageData(256, 128)
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 256; x++) {
      const v = f(x, y)
      img.data.set([...v.slice(0, 3), v[3] ?? 255], 4 * (y * 256 + x))
    }
  ctx.putImageData(img, 0, 0)
  save(join(charts, k + '.png'), c.toBuffer('image/png'))
}
