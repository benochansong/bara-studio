import { test, expect } from 'vitest'
import { example } from './examplePipeline'
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { active } from '../src/shared/project'
import { defaults } from '../src/shared/time/model'
import { freshGrade } from '../src/shared/color/model'
import { knots } from '../src/shared/color/mask'
import { standard } from '../src/shared/transitions/registry'
import { cuts, place } from '../src/shared/transitions/timing'
import { titleClip } from '../src/shared/titles/plan'
import { template } from '../src/shared/titles/templates'
const name = 'BARA_STUDIO_MASK_TEST'
test('moving redaction, blur, key, dissolve, titles, mosaic', async () => {
  const dir = resolve('test-output', name, 'Media')
  mkdirSync(dir, { recursive: true })
  for (const f of ['Motion.mp4']) {
    if (!existsSync(join(dir, f)))
      copyFileSync(resolve('test-output/BARA_TIME_REMAP_DEMO/Media', f), join(dir, f))
  }
  const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
  const key = join(dir, 'Key.mp4')
  if (!existsSync(key))
    execFileSync(
      ff,
      [
        '-v',
        'error',
        '-n',
        '-f',
        'lavfi',
        '-i',
        'color=c=0x00FF00:s=640x360:r=30:d=3,drawbox=x=240:y=100:w=160:h=160:color=orange:t=fill',
        '-c:v',
        'libx264',
        key
      ],
      { windowsHide: true }
    )
  await example(
    name,
    (put) => {
      const c = put('Motion', 'V1', 0, 3)
      c.remap = { ...defaults(90), reverse: true }
      const point = (i: number) => ({ time: i / 30, x: (64 + 4 * i) / 640, y: 208 / 360, w: 0.16, h: 0.5 })
      const g = freshGrade(c.id)
      const base = { x: 0.5, y: 0.5, w: 1, h: 1, invert: false, opacity: 1, feather: 0, reviewed: true }
      g.mask = { ...base, kind: 'tracking', operation: 'cover', positions: [point(0), point(89)] }
      c.grades = [g]
      for (let i = 0; i < 3; i++) {
        const c = put('Motion', 'V1', 3 + 3 * i, 3)
        const g = freshGrade(c.id)
        if (i === 0)
          g.mask = {
            ...base,
            kind: 'ellipse',
            w: 0.46,
            h: 0.7,
            invert: true,
            operation: 'blur',
            feather: 0.16
          }
        if (i === 1) g.mask = { ...base, kind: 'bezier', knots, operation: 'mosaic', size: 0.6 }
        c.grades = [g]
      }
      const k = put('Key', 'V2', 9, 3)
      const m = freshGrade(k.id)
      m.mask = { ...base, kind: 'rectangle', operation: 'key', keyColor: '#00ff00', tolerance: 0.2 }
      k.grades = [m]
    },
    [[name, { width: 640, height: 360, fps: '30', crf: 14 }, 360]],
    false,
    (p) => {
      const s = active(p)
      s.tracks.find((t) => t.id === 'V4')!.clips.push(titleClip(template(1, '배경 흐림'), 'V4', 90, 90))
      s.transitions = cuts(s, true)
        .filter((v) => v.track.id === 'V2' && v.into)
        .map((v) => place(p, v, standard(9, 30)))
      return p
    }
  )
  const path = resolve('test-output', name, 'Exports', name + '.mp4')
  const raw = execFileSync(
    ff,
    ['-v', 'error', '-xerror', '-i', path, '-frames:v', '90', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'],
    { windowsHide: true, maxBuffer: 30000000 }
  )
  const frames = []
  for (let i = 0; i < 90; i++) {
    const n = 89 - i,
      x = 64 + 4 * n,
      y = 208 + Math.sin(n / 28) * 40
    let peak = 0
    for (let v = Math.floor(y - 28); v <= y + 28; v++)
      for (let u = x - 28; u <= x + 28; u++)
        if ((u - x) ** 2 + (v - y) ** 2 <= 28 ** 2) peak = Math.max(peak, raw[640 * (i * 360 + v) + u])
    frames.push(peak)
  }
  writeFileSync('verification/phase2/cover.json', JSON.stringify(frames))
  execFileSync(
    ff,
    [
      '-y',
      '-v',
      'error',
      '-i',
      path,
      '-vf',
      "select='eq(n,0)+eq(n,47)+eq(n,89)+eq(n,134)+eq(n,225)+eq(n,325)',scale=480:270,tile=2x3",
      '-frames:v',
      '1',
      'verification/phase2/cover.png'
    ],
    { windowsHide: true }
  )
  expect(Math.max(...frames)).toBeLessThan(10)
}, 300000)
