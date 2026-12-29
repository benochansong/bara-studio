import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { launch } from './helpers'
import { picker, quit } from './studio'
test('WebGL2 stack agrees with Canvas for opacity, crop, anchoring, rotation and mixed media', async ({}, info) => {
  test.setTimeout(360000)
  const project = resolve('test-output/BARA_STUDIO_TRANSFORM_TEST/BARA_STUDIO_TRANSFORM_TEST.barastudio')
  test.skip(!existsSync(project), 'Transform project required')
  const source = await readFile(project)
  const { page, app, errors, button } = await launch(info.outputPath('profile'))
  try {
    await picker(app, [project])
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async (_w, opts?: Electron.MessageBoxOptions) => {
        if (opts?.buttons?.[1] !== 'Allow and Remember') throw Error('Unexpected dialog')
        return { response: 1, checkboxChecked: false }
      }
    })
    await page.keyboard.press('Control+o')
    await expect(page.getByTestId('duration')).toContainText('00:01:00:00', { timeout: 60000 })
    const monitor = page.locator('#program-monitor')
    const canvas = monitor.locator('[data-testid=canvas] canvas')
    const frames = [210, 360, 510, 660, 810, 960, 1500]
    const capture = async (n: number) => {
      await monitor.getByRole('button', { name: 'Current Timecode' }).click()
      await monitor
        .getByRole('textbox')
        .fill('00:00:' + String(Math.floor(n / 30)).padStart(2, '0') + ':' + String(n % 30).padStart(2, '0'))
      await page.keyboard.press('Enter')
      await page.locator('#timeline').focus()
      await expect(canvas).toHaveAttribute('data-presented-frame', String(n), { timeout: 30000 })
      return canvas.evaluate((c: HTMLCanvasElement) => {
        const copy = document.createElement('canvas')
        copy.width = 320
        copy.height = 180
        const ctx = copy.getContext('2d')!
        ctx.drawImage(c, 0, 0, 320, 180)
        return {
          engine: c.dataset.layerEngine,
          bytes: btoa(
            Array.from(ctx.getImageData(0, 0, 320, 180).data, (x) => String.fromCharCode(x)).join('')
          )
        }
      })
    }
    const reference = new Map<number, Buffer>()
    for (const n of frames) {
      const s = await capture(n)
      expect(s.engine).toBe('Canvas')
      reference.set(n, Buffer.from(s.bytes, 'base64'))
    }
    await page.keyboard.press('Control+,')
    await button('Performance & Hardware').click()
    const enable = page.getByLabel('WebGL 2 layer preview (experimental)')
    test.skip(!(await enable.isEnabled()), 'WebGL 2 hardware required')
    await enable.click()
    await expect(enable).toBeChecked()
    await page.keyboard.press('Escape')
    const rows = []
    for (const n of frames) {
      const s = await capture(n)
      const a = reference.get(n)!,
        b = Buffer.from(s.bytes, 'base64')
      const mae = a.reduce((sum, x, i) => sum + Math.abs(x - b[i]), 0) / a.length
      rows.push({ n, engine: s.engine, mae })
      console.log(rows.at(-1))
    }
    await writeFile('reports/layers51.json', JSON.stringify(rows, null, 2))
    expect(rows.every((r) => r.mae < 3 && r.engine === 'WebGL2')).toBe(true)
    expect(errors).toEqual([])
    expect((await readFile(project)).equals(source)).toBe(true)
  } finally {
    await quit(app)
  }
})
