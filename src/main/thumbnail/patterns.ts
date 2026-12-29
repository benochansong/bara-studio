import { Path2D, type SKRSContext2D as C } from '@napi-rs/canvas'
import type { L } from '../../shared/thumbnail/model'
function worker(c: C, color: string) {
  const path = (ink: string, p: string) => {
    c.fillStyle = ink
    c.fill(new Path2D(p))
  }
  const blue = '#10294a',
    mid = '#21517b',
    white = '#fafaf5',
    skin = '#eba784',
    deep = '#b65f47'
  path(blue, 'M10 500L21 421 Q23 390 50 373L146 328 146 255H246V332L354 375Q381 390 387 426L400 500Z')
  path(skin, 'M151 250H239V343L200 407 145 330Z')
  path(deep, 'M151 255L240 269V301L161 357 151 337Z')
  path(mid, 'M120 337L198 425 269 337 345 374 330 500H82L59 375Z')
  path(blue, 'M141 309L199 415 250 307 276 335 247 395 211 437V500H181V436L137 393 117 338Z')
  path(color, 'M108 344L60 369 87 500H151ZM279 343L333 363 303 500H240Z')
  path(white, 'M92 351L76 360 108 500H130ZM295 350L315 357 283 500H262Z')
  path(blue, 'M87 148 Q80 33 210 41 Q333 44 305 175L278 226 119 240Z')
  path(
    skin,
    'M107 146L104 204Q77 169 86 214 Q94 247 115 239 L128 265 Q195 342 236 299 L285 235 297 141 224 101Z'
  )
  path(deep, 'M115 166L148 218L150 255 199 310 167 294 122 256Z')
  path(blue, 'M108 156L156 149 141 196 127 238 112 221Z')
  path(
    blue,
    'M116 173L187 167 240 170 308 157 299 204 284 218 251 218 238 189 232 191 219 219 167 219 151 190 116 188Z'
  )
  path('#8be2ed', 'M160 182L221 181 212 207 177 207ZM251 180L295 171 283 206 259 205Z')
  path(white, 'M179 182L191 182 177 205 166 192ZM272 177L282 176 268 205 259 204Z')
  path(deep, 'M236 202L255 238 229 238Z')
  path(blue, 'M204 257Q226 261 249 250 Q244 271 211 264Z')
  path(color, 'M77 146Q68 24 178 15L204 4 252 14 244 25Q301 40 310 121L345 132 345 146 86 164 58 160 60 144Z')
  path('#e2811c', 'M75 139Q84 54 145 40 Q117 68 115 126L309 118 313 129ZM166 24L182 112 159 112 144 38Z')
  path('#fff9c9', 'M187 21L214 16 227 109 201 109ZM245 38Q288 51 299 104L281 104Z')
}
export function pattern(c: C, l: L, w: number, h: number) {
  const p = l.pattern
  if (p === 'None') return
  c.save()
  if (p === 'Technician') {
    c.scale(w / 400, h / 500)
    worker(c, l.fill)
    c.restore()
    return
  }
  c.globalAlpha = l.intensity
  c.fillStyle = c.strokeStyle = l.glowColor
  c.lineWidth = w / 550
  let seed = l.seed
  const rng = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const tau = Math.PI * 2
  if (['Radial', 'Linear', 'Light', 'Vignette', 'Split'].includes(p)) {
    const g =
      p === 'Linear' || p === 'Split'
        ? c.createLinearGradient(0, 0, w, h)
        : c.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.53)
    g.addColorStop(0, p === 'Vignette' ? l.shade + '00' : l.glowColor)
    g.addColorStop(p === 'Split' ? 0.5 : 1, p === 'Vignette' ? l.shade : l.glowColor + '00')
    if (p === 'Split') g.addColorStop(0.499, l.glowColor)
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
  } else if (p === 'Grid' || p === 'Stripes' || p === 'Dots') {
    const step = Math.max(1, Math.max(w, h) / 26)
    for (let x = -h; x <= w; x += step) {
      if (p === 'Dots') {
        for (let y = 0; y < h; y += step) {
          c.beginPath()
          c.arc(x, y, step * 0.068, 0, tau)
          c.fill()
        }
      } else {
        c.beginPath()
        c.moveTo(x, 0)
        c.lineTo(x + (p === 'Grid' ? 0 : h), h)
        c.stroke()
      }
    }
    if (p === 'Grid') for (let y = 0; y < h; y += step) c.fillRect(0, y, w, c.lineWidth)
  } else if (p === 'Orbits') {
    c.translate(w / 2, h / 2)
    const r = 0.438 * Math.min(w, h)
    c.shadowColor = l.glowColor
    c.shadowBlur = w * 0.024
    for (let j = 0; j < 3; j++) {
      c.rotate(Math.PI / 3)
      c.beginPath()
      c.ellipse(0, 0, r, 0.36 * r, 0, 0, tau)
      c.lineWidth = w * 0.009
      c.stroke()
      c.beginPath()
      c.arc(r, 0, r * 0.061, 0, tau)
      c.fill()
    }
    c.beginPath()
    c.arc(0, 0, r * 0.127, 0, tau)
    c.fill()
  } else if (p === 'Rays' || p === 'Speed') {
    c.translate(w / 2, h / 2)
    for (let j = 0; j < 38; j++) {
      c.rotate(tau / 38)
      c.beginPath()
      c.moveTo(p === 'Speed' ? w * (0.2 + rng() * 0.25) : 0, 0)
      c.lineTo(w + h, 0)
      c.lineTo(w + h, (w + h) * (p === 'Speed' ? 0.019 : 0.074))
      c.fill()
    }
  } else
    for (let i = 0; i < (p === 'Bokeh' ? 45 : 9000); i++) {
      c.globalAlpha = l.intensity * rng() * 0.48
      if (p === 'Bokeh') {
        c.beginPath()
        c.arc(rng() * w, rng() * h, rng() * w * 0.082, 0, tau)
        c.fill()
      } else c.fillRect(rng() * w, rng() * h, w * (p === 'Paper' ? 0.01 : 0.002), h * 0.002)
    }
  c.restore()
}
