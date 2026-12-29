import { test, expect } from '@playwright/test'
import { join, resolve } from 'node:path'
import { mkdir, readdir, readFile } from 'node:fs/promises'
import { launch } from './helpers'
import { picker, quit } from './studio'
import { decode } from '../../src/main/services/files'

test('60 • open a local lesson, context help and bilingual startup', async ({}, info) => {
  test.setTimeout(180000)
  const dir = info.outputPath('Studio60')
  const shots = resolve('reports/screenshots/Studio60')
  await mkdir(shots, { recursive: true })
  const { app, page, errors, button } = await launch(dir)
  const key = (name: string) => page.keyboard.press(name)
  const shot = (name: string) => page.screenshot({ path: join(shots, name + '.png') })
  try {
    await page.setViewportSize({ width: 1440, height: 900 })
    const first = page.getByTestId('example-Welcome')
    if (!(await first.isVisible())) await button('Home').click()
    await expect(page.locator('#startup')).toHaveCount(0, { timeout: 30000 })
    await expect
      .poll(() =>
        page
          .locator('[data-testid^=example-] img')
          .evaluateAll((imgs) => imgs.filter((i) => (i as HTMLImageElement).naturalWidth > 0).length)
      )
      .toBe(6)
    await shot('HomeEN')
    await key('F1')
    const guide = page.getByTestId('manual60')
    await expect(guide.locator('section h2')).toContainText('05')
    await expect(guide.locator('aside button')).toHaveCount(27)
    await shot('ManualEN')
    await guide.getByText('Quick Start Guide', { exact: true }).first().click()
    await expect(guide.locator('section')).toContainText('14.')
    await guide.getByText('Diagnostics', { exact: true }).click()
    await page.locator('.diag60').getByText('About BARA STUDIO').click()
    const about = page.getByTestId('about60')
    await expect(about).toContainText('0.10.0-alpha.0')
    await expect(about).toContainText('x64')
    await shot('About')
    await key('Escape')
    await key('Control+,')
    await page.getByTestId('locale-choice').selectOption('ko')
    await key('Escape')
    await expect(page.locator('html')).toHaveAttribute('lang', 'ko-KR')
    await shot('HomeKO')
    await key('F1')
    await expect(guide.locator('section h2')).toContainText('05')
    await shot('ManualKO')
    await key('Escape')
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    await picker(app, [dir])
    await first.click()
    await expect(page.locator('#timeline [data-clip]').first()).toBeAttached({ timeout: 40000 })
    await expect(page.locator('#program-monitor [data-testid=canvas] canvas')).toHaveAttribute(
      'data-presented-frame',
      '0',
      { timeout: 40000 }
    )
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await shot('EditKO')
    await key('F1')
    await expect(guide.locator('section h2')).toContainText('07')
    await key('Escape')
    const source = (await readdir(dir)).find((name) => name.startsWith('BARA-Welcome-'))!
    const copy = join(dir, source, 'Welcome.barastudio')
    const p = decode(await readFile(copy, 'utf8'))
    expect(p.mediaAssets.every((a) => a.absolutePath.startsWith(join(dir, source, 'Media')))).toBe(true)
    expect(errors).toEqual([])
  } catch (e) {
    console.log(errors, (await page.locator('body').innerText()).slice(-450))
    await shot('Failure')
    throw e
  } finally {
    await quit(app)
  }
})
