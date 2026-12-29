import { test, expect } from 'vitest'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { resolve, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, existsSync, readdirSync } from 'node:fs'
import { decode } from '../src/main/services/files'
import { active } from '../src/shared/project'
import { alphaSupport, exportGraphic } from '../src/main/render/graphics'
import { ff } from './fixtures/cameraPlate'
const dir = resolve('test-output/Graphics43/Transparent')
test.runIf(process.env.BARA_GRAPHICS === '1')(
  'Transparent PNG, SVG, PNG sequence and alpha codec',
  async () => {
    mkdirSync(dir, { recursive: true })
    const p = decode(
      readFileSync('test-output/Graphics43/Graphics_LowerThird/Graphics_LowerThird.barastudio', 'utf8')
    )
    const c = active(p)
      .tracks.flatMap((t) => t.clips)
      .find((c) => c.type === 'text')!
    if (c.type !== 'text') throw Error()
    const d = c.text.motionGraphic!
    expect(await alphaSupport(ff)).toBe(true)
    for (const format of ['png', 'svg', 'sequence', 'mov'] as const) {
      const name = join(dir, 'Graphics_Transparent.' + format)
      if (!existsSync(name))
        await exportGraphic(
          format === 'sequence' ? { ...d, endFrame: d.startFrame + 12 } : d,
          name,
          format,
          format === 'sequence' ? 0 : 58,
          new Map(),
          ff
        )
    }
    const img = await loadImage(join(dir, 'Graphics_Transparent.png')),
      ctx = createCanvas(d.width, d.height).getContext('2d')
    ctx.drawImage(img, 0, 0)
    const data = ctx.getImageData(0, 0, d.width, d.height).data
    expect(data[3]).toBe(0)
    let visible = 0
    for (let i = 3; i < data.length; i += 4) if (data[i] > 200) visible++
    expect(visible).toBeGreaterThan(20000)
    expect(readFileSync(join(dir, 'Graphics_Transparent.svg'), 'utf8')).toContain('<path')
    expect(readdirSync(join(dir, 'Graphics_Transparent.sequence'))).toHaveLength(12)
    const mov = join(dir, 'Graphics_Transparent.mov')
    const info = JSON.parse(
      execFileSync(
        ff.replace('ffmpeg.exe', 'ffprobe.exe'),
        ['-v', 'error', '-show_streams', '-of', 'json', mov],
        { encoding: 'utf8', windowsHide: true }
      )
    )
    expect(info.streams[0].pix_fmt).toMatch(/^yuva/)
    const plane = execFileSync(
      ff,
      [
        '-v',
        'error',
        '-ss',
        '2',
        '-i',
        mov,
        '-frames:v',
        '1',
        '-vf',
        'alphaextract,format=gray',
        '-f',
        'rawvideo',
        'pipe:1'
      ],
      { windowsHide: true, maxBuffer: 5000000 }
    )
    expect(plane[0]).toBeLessThan(5)
    expect(plane.some((x) => x > 235)).toBe(true)
    console.log({ visible, fmt: info.streams[0].pix_fmt, frames: info.streams[0].nb_frames })
  },
  220000
)
