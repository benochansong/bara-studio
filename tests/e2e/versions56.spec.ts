import { expect, test } from '@playwright/test'
import { mkdtemp, readFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { launch } from './helpers'
import { picker, quit } from './studio'
import { example } from './bilingual'
import { artwork } from '../exchangeFixture'
test('56 • change prompt, automatic update, undo, redo and stored version', async ({}, info) => {
  test.setTimeout(240000)
  const root = await mkdtemp(resolve('test-output/Versions56-'))
  const file = await example(root),
    manifest = await artwork(root)
  const { app, page, errors } = await launch(info.outputPath('profile'))
  const key = (k: string) => page.keyboard.press(k)
  const ui = (k: string) => page.getByTestId('canvas-' + k)
  try {
    await page.setViewportSize({ width: 1700, height: 960 })
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    await picker(app, [file])
    await key('Control+o')
    await expect(page.locator('#timeline [data-clip]').first()).toBeAttached({ timeout: 90000 })
    await picker(app, [manifest])
    await key('Control+Shift+j')
    await ui('import').click()
    await ui('commit').click()
    await expect(ui('row')).toHaveCount(1, { timeout: 30000 })
    await key('Escape')
    await artwork(root, true)
    await expect(ui('notice')).toBeVisible({ timeout: 30000 })
    await ui('notice').getByRole('button').first().click()
    await expect(ui('delta')).toHaveText('Update available', { timeout: 30000 })
    await ui('mode').selectOption('auto')
    await key('Escape')
    await artwork(root, true)
    const current = page.locator('.bxPair small').first()
    await key('Control+Shift+j')
    await expect(current).toContainText('· 2', { timeout: 30000 })
    await key('Escape')
    await key('Control+z')
    await key('Control+Shift+j')
    await expect(current).toContainText('· 1')
    await key('Escape')
    await key('Control+y')
    await key('Control+Shift+j')
    await expect(current).toContainText('· 2')
    await page.getByRole('button', { name: /Restore previous version/ }).click()
    await expect(current).toContainText('· 1')
    await expect(ui('mode')).toHaveValue('manual')
    expect(JSON.parse(await readFile(manifest, 'utf8')).sourceRevision).toBe('2')
    expect(errors).toEqual([])
  } catch (e) {
    console.log(root)
    console.log(
      await page
        .getByRole('dialog')
        .first()
        .innerText({ timeout: 1000 })
        .catch(() => 'no dialog')
    )
    await page.screenshot({ path: join(root, 'error.png') }).catch(() => {})
    throw e
  } finally {
    await quit(app)
  }
})
