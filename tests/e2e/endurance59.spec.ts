import { test, expect } from '@playwright/test'
import { mkdir, appendFile, mkdtemp, copyFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { setup, quit, picker } from './studio'
test('editing, history, workspace, language, library and repeated saves', async () => {
  test.skip(process.env.BARA_EDIT !== '1', 'Opt-in 30-minute editing test')
  test.setTimeout(4200000)
  const dir = resolve('qa-results/performance')
  await mkdir(dir, { recursive: true })
  const root = await mkdtemp(join(dir, 'Editing-'))
  const img = join(root, 'Review.png')
  await copyFile(resolve('tests/fixtures/alpha.png'), img)
  const { app, page, button, errors, path } = await setup(root, 'Consistency', [img])
  const key = (k: string) => page.keyboard.press(k)
  const start = Date.now()
  const clips = page.locator('#timeline [data-clip]')
  const log = join(root, 'editing.jsonl')
  const monitor = async (i: number) => {
    const metrics = await app.evaluate(({ app }) =>
      app.getAppMetrics().map((m) => ({ type: m.type, kb: m.memory.workingSetSize }))
    )
    const heap = await page.evaluate(
      () => (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize
    )
    await appendFile(
      log,
      JSON.stringify({ seconds: (Date.now() - start) / 1000, i, heap, metrics, errors: errors.length }) + '\n'
    )
    expect(metrics.reduce((sum, m) => sum + m.kb, 0)).toBeLessThan(5 * 1024 * 1024)
  }
  try {
    await monitor(0)
    let i = 0
    do {
      if (i < 50)
        for (const name of ['Media', 'Edit']) {
          const tab = page.locator('nav').getByRole('button', { name, exact: true })
          await tab.click()
          await expect(tab).toHaveAttribute('aria-pressed', 'true')
        }
      if (i < 25) {
        await key('Control+,')
        for (const lang of ['ko', 'en']) {
          await page.getByTestId('locale-choice').selectOption(lang)
          await expect(page.locator('html')).toHaveAttribute('lang', lang === 'ko' ? 'ko-KR' : 'en-US')
        }
        await key('Escape')
      }
      await button('Review.png').click({ button: 'right' })
      await button('Add at Playhead').click()
      await expect(clips).toHaveCount(1)
      await key('Control+z')
      await expect(clips).toHaveCount(0)
      await key('Control+y')
      await expect(clips).toHaveCount(1)
      await clips.first().click()
      await key('Delete')
      await expect(clips).toHaveCount(0)
      if (i < 100) {
        await button('Review.png').click()
        await key('Delete')
        await button('Remove from Project').click()
        await expect(button('Review.png')).toHaveCount(0)
        await picker(app, [img])
        await key('Control+i')
        await page.getByRole('dialog').getByRole('button', { name: 'Import Media' }).click()
        await expect(page.getByTestId('progress')).toContainText('Completed', { timeout: 45000 })
        await button('Close').click()
      }
      await key('Control+s')
      await expect(page.getByText('Saved', { exact: true }).first()).toBeAttached()
      if (i < 30) {
        await picker(app, [path])
        await key('Control+o')
        await expect(button('Review.png')).toBeVisible()
        await page.waitForTimeout(900)
      }
      await monitor(++i)
      await page.waitForTimeout(2000)
    } while (i < 100 || Date.now() - start < 1800000)
    expect(errors).toEqual([])
  } catch (e) {
    await page.screenshot({ path: join(root, 'failure.png') })
    console.log(root, errors, (await page.locator('body').innerText()).slice(-380))
    throw e
  } finally {
    await quit(app)
  }
})
