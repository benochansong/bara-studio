import { test, expect } from '@playwright/test'
import { launch } from './helpers'

test('demo, clip transforms, panel persistence, menu keys and preview fullscreen', async ({}, info) => {
  const profile = info.outputPath('workspace')
  const { app, page, button, errors } = await launch(profile)
  try {
    await page.setViewportSize({ width: 1366, height: 768 })
    await page.getByRole('menuitem', { name: 'View' }).click()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('library')).toBeHidden()
    await button('Media Panel').click()
    await expect(page.getByTestId('library')).toBeVisible()
    await button('Home').click()
    await page.getByRole('button', { name: /^Demo Project/ }).click()
    await page.locator('[data-track=V4] button').filter({ hasText: 'BARA STUDIO' }).click()
    await page.getByRole('spinbutton', { name: /Scale X/ }).fill('125')
    await expect(page.getByRole('spinbutton', { name: /Scale Y/ })).toHaveValue('125')
    const head = page.getByTestId('playhead')
    const rect = (await head.boundingBox())!
    await page.mouse.move(rect.x + 6, rect.y + 12)
    await page.mouse.down()
    await page.mouse.move(rect.x + 200, rect.y + 12, { steps: 4 })
    await page.mouse.up()
    await expect(page.locator('footer time')).not.toHaveText('00:00:00:00')
    await button('Fullscreen Preview').click()
    await expect(page.locator('footer')).toBeHidden()
    await page.keyboard.press('Escape')
    await expect(page.locator('footer')).toBeVisible()
    await page.keyboard.press('Control+,')
    await page.getByLabel('Language').selectOption('ko')
    await page.keyboard.press('Escape')
    await page.screenshot({ path: 'test-results/korean.png' })
    await page.keyboard.press('Control+w')
    await button('저장 안 함').click()
    await page.locator('nav').getByRole('button', { name: '편집', exact: true }).click()
    await button('속성').click()
    await expect(page.getByTestId('rightWidth')).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    await app
      .evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
      .catch(() => {})
    await app.close().catch(() => {})
  }
  const second = await launch(profile)
  try {
    await expect(second.page.getByTestId('rightWidth')).toHaveCount(0)
    await second.button('레이아웃 초기화').click()
    await expect(second.page.getByTestId('rightWidth')).toHaveCount(1)
  } finally {
    await second.app.close()
  }
})
