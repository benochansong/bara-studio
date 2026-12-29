// Procedural test assets for the editor. Final assembly runs through the app's own render pipeline.
import { createRequire } from 'node:module'
import { writeFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
const require = createRequire(import.meta.url)
const { createCanvas } = require(resolve('.tools/graphics/node_modules/@napi-rs/canvas'))
export function studioArt(root) {
  const pi = Math.PI,
    tau = pi * 2,
    { sin, cos } = Math
  const white = '#f1f6ff',
    blue = '#578fff',
    mint = '#5ee6d0'
  function gradient(c, x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, '#00000000')
    c.fillStyle = g
    c.fillRect(0, 0, 1920, 1080)
  }
  function backdrop(c, k = 0) {
    c.fillStyle = '#080e1d'
    c.fillRect(0, 0, 1920, 1080)
    gradient(c, 1370, 530, 1080, k ? '#0c4857' : '#142d65')
    gradient(c, 430, 960, 800, '#0c1e42')
    c.lineWidth = 1
    c.strokeStyle = '#9abaff10'
    c.beginPath()
    for (let i = 0; i < 2000; i += 60) {
      c.moveTo(i, 0)
      c.lineTo(i, 1080)
      c.moveTo(0, i)
      c.lineTo(1920, i)
    }
    c.stroke()
  }
  function type(c, text, x, y, size, color = white, bold = true, align = 'left') {
    c.fillStyle = color
    c.textAlign = align
    c.font = (bold ? 'bold ' : '') + size + 'px "Segoe UI", Arial'
    c.fillText(text, x, y)
  }
  function mark(c, x, y, s) {
    c.save()
    c.translate(x, y)
    c.scale(s, s)
    c.fillStyle = white
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(64, 0)
    c.bezierCurveTo(104, 0, 108, 34, 84, 49)
    c.bezierCurveTo(111, 65, 104, 100, 64, 100)
    c.lineTo(0, 100)
    c.lineTo(0, 81)
    c.lineTo(61, 81)
    c.bezierCurveTo(83, 81, 83, 59, 61, 59)
    c.lineTo(42, 59)
    c.lineTo(42, 41)
    c.lineTo(61, 41)
    c.bezierCurveTo(83, 41, 83, 19, 61, 19)
    c.lineTo(0, 19)
    c.closePath()
    c.fill()
    c.fillStyle = blue
    c.beginPath()
    c.moveTo(0, 25)
    c.lineTo(39, 50)
    c.lineTo(0, 75)
    c.fill()
    c.restore()
  }
  function png(name, fn, w = 1920, h = 1080) {
    const file = join(root, name + '.png')
    if (existsSync(file)) return
    const canvas = createCanvas(w, h),
      c = canvas.getContext('2d')
    c.scale(w / 1920, h / 1080)
    fn(c)
    writeFileSync(file, canvas.toBuffer('image/png'), { flag: 'wx' })
  }
  return { png, backdrop, mark, type, gradient, white, blue, mint, pi, tau, sin, cos, createCanvas }
}
