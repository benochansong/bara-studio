import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { launch } from './helpers'
import { picker, quit } from './studio'
test('100 tracks and 10000 clips, viewport and search', async ({}, info) => {
  test.setTimeout(360000)
  const stage = process.env.BARA_BASELINE === '1' ? 'before' : 'after'
  const label = process.env.BARA_REPEAT === '1' ? stage + '-repeat' : stage
  const { app, page, errors } = await launch(info.outputPath('large'))
  try {
    await page.setViewportSize({ width: 1920, height: 1080 })
    await picker(app, [resolve('test-output/Phase53/' + stage + '/Large_Project_10000_Clips.barastudio')])
    const start = performance.now()
    await page.keyboard.press('Control+o')
    const lane = page.getByTestId('timeline-scroll')
    await expect(lane.locator('[data-clip="c0"]')).toBeAttached({ timeout: 90000 })
    const open = performance.now() - start
    const result = await lane.evaluate(async (el) => {
      const wait = () => new Promise<number>((r) => requestAnimationFrame(r))
      const measure = () => [
        el.querySelectorAll('[data-row]').length,
        el.querySelectorAll('[data-clip]').length
      ]
      const initial = measure(),
        samples = []
      for (let i = 0; i < 32; i++) {
        const start = await wait()
        el.scrollTop = i * 185
        await wait()
        samples.push((await wait()) - start)
      }
      el.scrollTop = 0
      await wait()
      await wait()
      return { initial, samples, final: measure(), px: el.dataset.px }
    })
    console.log(open, result, errors.slice(-3))
    expect(result.initial[0]).toBeLessThan(100)
    expect(result.initial[1]).toBeLessThan(10000)
    await mkdir('reports/screenshots/Large', { recursive: true })
    await page.screenshot({ path: 'reports/screenshots/Large/' + stage + '.png' })
    await writeFile(
      'reports/timeline-' + label + '.json',
      JSON.stringify({ open, ...result, errors }, null, 2)
    )
    if (stage === 'after') {
      await page.getByRole('button', { name: 'Project performance', exact: true }).click()
      await page.getByTestId('large-search').fill('Segment 9999')
      await page.getByTestId('large-result').first().click()
      await expect(page.locator('[data-clip="c9999"]')).toHaveAttribute('aria-pressed', 'true', {
        timeout: 30000
      })
      await page.getByRole('button', { name: 'Project performance', exact: true }).click()
      await page.screenshot({ path: 'reports/screenshots/Large/Panel.png' })
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: 'Timeline Navigator', exact: true }).click()
      await expect(page.getByRole('slider', { name: 'Timeline Navigator' })).toBeVisible()
      await page.getByRole('button', { name: 'Project performance', exact: true }).click()
      const dialog = page.getByTestId('large-tools')
      await dialog.getByRole('button', { name: 'Chapters', exact: true }).click()
      await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Late cut')
      await dialog.getByRole('button', { name: 'Add / rename here' }).click()
      await expect(dialog.locator('textarea')).toHaveValue(/Late cut/)
      await page.keyboard.press('Escape')
      await page.keyboard.press('Control+z')
      await page.keyboard.press('Control+y')
      await page.screenshot({ path: 'reports/screenshots/Large/Navigator.png' })
      expect(errors).toHaveLength(0)
    }
  } finally {
    await quit(app)
  }
})
