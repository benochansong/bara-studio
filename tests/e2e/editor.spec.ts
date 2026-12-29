import { evidencePath } from './evidence'
import { test, expect } from '@playwright/test'
import { launch } from './helpers'
test('editor, panels, workspaces, playback, keyboard and preferences', async ({}, info) => {
  const profile = info.outputPath('profile')
  const { page, app, button, errors } = await launch(profile)
  try {
    for (const [width, height] of [
      [1280, 720],
      [1366, 768],
      [2560, 1440],
      [3840, 2160],
      [1920, 1080],
      [1600, 900]
    ]) {
      await page.setViewportSize({ width, height })
      await expect(page.getByTestId('canvas')).toBeVisible()
      await page.waitForTimeout(180)
      const box = (await page.getByTestId('canvas').boundingBox())!
      expect(box.width / box.height).toBeCloseTo(16 / 9, 1)
      await page.screenshot({ path: evidencePath('test-results/edit-') + width + '.png' })
      await expect(page.locator('[data-track]')).toHaveCount(8)
    }
    for (const id of ['leftWidth', 'rightWidth', 'height']) {
      const el = page.getByTestId(id)
      const b = (await el.boundingBox())!
      await page.mouse.move(b.x + 2, b.y + 2)
      await page.mouse.down()
      await page.mouse.move(b.x + 30, b.y + 30, { steps: 5 })
      await page.mouse.up()
      const after = (await el.boundingBox())!
      expect(id === 'height' ? after.y : after.x).toBeGreaterThan(id === 'height' ? b.y : b.x)
      await button('Reset Layout').click()
      await expect.poll(async () => (await el.boundingBox())!.x).toBe(b.x)
    }
    for (const space of ['Script', 'Media', 'Motion', 'Audio', 'AI Director', 'Export', 'Home', 'Edit']) {
      const target = page.locator('nav').getByRole('button', { name: space, exact: true })
      await target.click()
      await expect(target).toHaveAttribute('aria-pressed', 'true')
    }
    await page.getByRole('menuitem', { name: 'File', exact: true }).click()
    await expect(page.getByRole('menu')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toBeHidden()
    await button('Next Frame').click()
    await expect(page.locator('footer time')).toHaveText('00:00:00:01')
    await page.keyboard.press('ArrowLeft')
    await expect(page.locator('footer time')).toHaveText('00:00:00:00')
    await page.getByTestId('ruler').click({ position: { x: 260, y: 12 } })
    const tc = page.locator('footer time')
    await expect(tc).not.toHaveText('00:00:00:00')
    const before = await tc.innerText()
    await page.keyboard.press('Space')
    await expect(tc).not.toHaveText(before)
    await page.keyboard.press('Space')
    await expect(page.getByRole('status')).toHaveText('Paused')
    await page.keyboard.press('=')
    await expect(page.locator('footer')).toContainText('125%')
    await page.keyboard.press('c')
    await expect(button('Razor Tool')).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Control+n')
    await button('Browse').click()
    await page.getByLabel('Project Name').fill('Vertical Test')
    await page.getByLabel('Aspect Ratio').selectOption('9:16')
    await button('Create').click()
    await expect(page.getByText('Vertical Test', { exact: true })).toBeVisible()
    const canvas = (await page.getByTestId('canvas').boundingBox())!
    expect(canvas.width / canvas.height).toBeCloseTo(9 / 16, 1)
    await page.keyboard.press('Control+,')
    await page.getByLabel('Language').selectOption('ko')
    await expect(page.getByText('화면 배율', { exact: true })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(page.locator('nav')).toContainText('편집')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
  const next = await launch(profile)
  try {
    await expect(next.page.locator('nav')).toContainText('편집')
    await next.page.evaluate(() => localStorage.setItem('bara.preferences', '{'))
    await next.page.reload()
    await expect(next.page.locator('nav')).toContainText('Edit')
  } finally {
    await next.app.close()
  }
})
