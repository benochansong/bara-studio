import { test, expect } from '@playwright/test'
import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { picker, quit } from './studio'
import { launch } from './helpers'
import { previewRGB } from './rgb'
for (const name of [
  'BarChart',
  'LineChart',
  'DonutChart',
  'NumberCounter',
  'Infographic',
  'MapVisualization'
]) {
  test('Chart preview vs encoded frames • ' + name, async ({}, info) => {
    test.setTimeout(200000)
    const id = 'Data_' + name,
      dir = resolve('test-output/Data44', id)
    const movie = join(dir, 'Exports', id + '.mp4')
    test.skip(!existsSync(movie), 'Run the graphics export cases first')
    const { app, page, errors } = await launch(info.outputPath('graphic-pixels'))
    const frames = name === 'Shorts' ? [0, 17, 75, 335, 660, 1799] : [0, 12, 25, 66, 136, 151, 205, 294, 299]
    const tall = name === 'Shorts',
      w = tall ? 180 : 320,
      h = tall ? 320 : 180,
      size = w * h * 3,
      results = []
    try {
      await picker(app, [join(dir, id + '.barastudio')])
      await app.evaluate(({ dialog }) => {
        dialog.showMessageBox = async (_w, opts?: Electron.MessageBoxOptions) => {
          if (opts?.buttons?.[1] !== 'Allow and Remember') throw Error('Unexpected dialog')
          return { response: 1, checkboxChecked: false }
        }
      })
      await page.setViewportSize({ width: 1740, height: 980 })
      await page.keyboard.press('Control+o')
      await expect(page.locator('[data-graphic]').first()).toBeVisible({ timeout: 35000 })
      await page.waitForTimeout(1100)
      const buffer = execFileSync(
        resolve('resources/ffmpeg/win32-x64/ffmpeg.exe'),
        [
          '-v',
          'error',
          '-i',
          movie,
          '-vf',
          "select='" +
            frames.map((n) => 'eq(n,' + n + ')').join('+') +
            "',scale=" +
            w +
            ':' +
            h +
            ':flags=bicubic',
          '-fps_mode',
          'passthrough',
          '-pix_fmt',
          'rgb24',
          '-f',
          'rawvideo',
          '-'
        ],
        { windowsHide: true, maxBuffer: 20000000 }
      )
      expect(buffer.length).toBe(size * frames.length)
      for (const [i, n] of frames.entries()) {
        const panel = page.locator('#program-monitor')
        await panel.getByRole('button', { name: 'Current Timecode' }).click()
        await panel
          .getByRole('textbox')
          .fill(
            '00:00:' + String(Math.floor(n / 30)).padStart(2, '0') + ':' + String(n % 30).padStart(2, '0')
          )
        await page.keyboard.press('Enter')
        await page.locator('#timeline').focus()
        const canvas = page.locator('[data-testid=canvas] canvas')
        await expect(canvas).toHaveAttribute('data-presented-frame', String(n), { timeout: 18000 })
        const pic = await canvas.evaluate(
          (c: HTMLCanvasElement, [w, h]) => {
            const b = document.createElement('canvas')
            b.width = w
            b.height = h
            const ctx = b.getContext('2d')!
            ctx.imageSmoothingQuality = 'high'
            ctx.drawImage(c, 0, 0, w, h)
            return b.toDataURL('image/png').split(',')[1]
          },
          [w, h]
        )
        const rgb = await previewRGB(pic),
          target = buffer.subarray(i * size, (i + 1) * size)
        const mae = rgb.reduce((sum, v, i) => sum + Math.abs(v - target[i]), 0) / size
        results.push({ n, mae })
      }
      await writeFile(join(dir, 'Reports', 'ChartPreview.json'), JSON.stringify(results, null, 2))
      console.log(name, results)
      expect(Math.max(...results.map((r) => r.mae))).toBeLessThan(9)
      expect(errors).toEqual([])
    } finally {
      await quit(app)
    }
  })
}
