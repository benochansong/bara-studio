import { test, expect } from '@playwright/test'
import { mkdir, copyFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { launch } from './helpers'

test('folder scan and virtual grid at 100, 500 and 1000 PNG files', async ({}, info) => {
  test.setTimeout(240000)
  const root = info.outputPath('load')
  const { app, page, button, errors } = await launch(root)
  try {
    await page.setViewportSize({ width: 1600, height: 900 })
    await page.locator('nav').getByRole('button', { name: 'Media', exact: true }).click()
    let previous = 0
    const rows = []
    for (const total of [100, 500, 1000]) {
      const folder = join(root, 'media ' + total)
      await mkdir(folder)
      const batch = total - previous
      for (let n = previous; n < total; n += 25)
        await Promise.all(
          Array.from({ length: Math.min(25, total - n) }, (_, i) =>
            copyFile('tests/fixtures/bars.png', join(folder, 'Scene ' + (i + n) + '.png'))
          )
        )
      await app.evaluate(({ dialog }, dir) => {
        dialog.showOpenDialog = async () => ({ filePaths: [dir], canceled: false })
      }, folder)
      const stamp = performance.now()
      await page.keyboard.press('Control+Shift+i')
      const dlg = page.getByRole('dialog')
      await expect(dlg).toContainText(batch + ' items', { timeout: 15000 })
      const scanned = performance.now()
      await dlg.getByLabel('Preserve folder structure').uncheck()
      const start = performance.now()
      await dlg.getByRole('button', { name: 'Import Media' }).click()
      const progress = page.getByTestId('progress')
      if (total === 500) await page.screenshot({ path: 'test-results/progress.png' })
      await expect(progress).toContainText('Completed', { timeout: 125000 })
      const elapsed = Math.round(performance.now() - start)
      await expect(progress).toContainText('Imported ' + batch)
      await expect(progress).toContainText('Failed 0')
      await button('Close').click()
      await expect(page.getByTestId('library')).toContainText(total + ' items')
      const painted = await page.locator('[data-asset]').count()
      expect(painted).toBeLessThan(90)
      const list = page.getByTestId('media-viewport')
      await list.evaluate((el) => (el.scrollTop = el.scrollHeight))
      await expect(page.getByRole('button', { name: 'Scene 0.png', exact: true })).toBeVisible()
      await list.evaluate((el) => (el.scrollTop = 0))
      await button('List View').click()
      const listed = await page.locator('[data-asset]').count()
      expect(listed).toBeLessThan(50)
      await button('Grid View').click()
      const row = {
        total,
        batch,
        scanAndDialogMs: Math.round(scanned - stamp),
        importMs: elapsed,
        painted,
        listed
      }
      rows.push(row)
      console.log('LOAD', row)
      previous = total
    }
    await writeFile('test-results/benchmark.json', JSON.stringify(rows, null, 2))
    expect(errors).toEqual([])
  } finally {
    await app
      .evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
      .catch(() => {})
    await app.close().catch(() => {})
  }
})
