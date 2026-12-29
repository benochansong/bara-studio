import { expect, type Page } from '@playwright/test'
import { createCanvas } from '@napi-rs/canvas'
import { resolve, join } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { previewRGB } from './rgb'
export async function compareOutput(p: Page, movie: string, frames: number[], file: string, images?: string) {
  // FFmpeg select emits each match once in presentation order, even when
  // the monitor is being scrubbed backwards or one boundary is visited twice.
  const decoded = [...new Set(frames)].sort((a, b) => a - b)
  const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
  const buffer = execFileSync(
    ff,
    [
      '-v',
      'error',
      '-i',
      movie,
      '-vf',
      "select='" + decoded.map((n) => 'eq(n,' + n + ')').join('+') + "',scale=320:180:flags=bicubic",
      '-fps_mode',
      'passthrough',
      '-pix_fmt',
      'rgb24',
      '-f',
      'rawvideo',
      '-'
    ],
    { windowsHide: true, maxBuffer: 48 * 1024 ** 2 }
  )
  const size = 320 * 180 * 3
  expect(buffer.length).toEqual(size * decoded.length)
  const results = []
  for (const n of frames) {
    const i = decoded.indexOf(n)
    const panel = p.locator('#program-monitor')
    await panel.getByRole('button', { name: 'Current Timecode' }).click()
    await panel
      .getByRole('textbox')
      .fill(
        [Math.floor(n / 108000), Math.floor(n / 1800) % 60, Math.floor(n / 30) % 60, n % 30]
          .map((v) => String(v).padStart(2, '0'))
          .join(':')
      )
    await p.keyboard.press('Enter')
    const canvas = panel.locator('[data-testid=canvas] canvas')
    await expect(canvas).toHaveAttribute('data-presented-frame', String(n), { timeout: 20000 })
    const pic = await canvas.evaluate((c: HTMLCanvasElement) => {
      const b = document.createElement('canvas')
      b.width = 320
      b.height = 180
      const ctx = b.getContext('2d')!
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(c, 0, 0, 320, 180)
      return b.toDataURL('image/png').split(',')[1]
    })
    const rgb = await previewRGB(pic),
      target = buffer.subarray(i * size, (i + 1) * size)
    const diff = rgb.map((v, k) => Math.abs(v - target[k]))
    const mae = diff.reduce((sum, v) => sum + v, 0) / size
    const bottom = (diff.subarray((size * 2) / 3).reduce((sum, v) => sum + v, 0) * 3) / size
    if (images) {
      await writeFile(join(images, n + '-preview.png'), Buffer.from(pic, 'base64'))
      for (const [label, bytes] of [
        ['export', target],
        ['difference', diff]
      ] as const) {
        const ctx = createCanvas(320, 180).getContext('2d')
        const pixels = ctx.createImageData(320, 180)
        for (let k = 0; k < 320 * 180; k++) {
          for (let c = 0; c < 3; c++)
            pixels.data[4 * k + c] = bytes[3 * k + c] * (label === 'difference' ? 4 : 1)
          pixels.data[4 * k + 3] = 255
        }
        ctx.putImageData(pixels, 0, 0)
        await writeFile(join(images, n + '-' + label + '.png'), ctx.canvas.toBuffer('image/png'))
      }
    }
    results.push({ n, mae, bottom })
  }
  await writeFile(file, JSON.stringify(results, null, 2))
  expect(results.filter((x) => x.mae > 8 || x.bottom > 12)).toEqual([])
}
