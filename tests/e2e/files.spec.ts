import { evidencePath } from './evidence'
import { test, expect } from '@playwright/test'
import { launch } from './helpers'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
test('create, save, restart, open recent, save as, guard close, recover and reopen Korean paths', async ({}, info) => {
  const profile = info.outputPath('한글 경로 with space')
  const name = 'BARA Documentary Test'
  const source = join(profile, name + '.barastudio')
  const korean = '기술직의 미래 7가지'
  const copy = join(profile, korean + '.barastudio')
  const first = await launch(profile)
  try {
    const { page, button } = first
    await page.setViewportSize({ width: 1600, height: 900 })
    await page.locator('nav').getByRole('button', { name: 'Home' }).click()
    await expect(page.getByText('Start your first video project.')).toBeVisible()
    await page.screenshot({ path: evidencePath('test-results/home.png') })
    await button('New Project').click()
    await page.getByLabel('Project Name').fill(name)
    await page.screenshot({ path: evidencePath('test-results/new.png') })
    await button('Browse').click()
    await page.getByLabel('Create Media Folders').check()
    await button('Create').click()
    await expect(page.getByText(name, { exact: true })).toBeVisible()
    await button('Lock V4').click()
    await button('Mute A2').click()
    await page.keyboard.press('Control+s')
    await expect(page.getByText('Saved', { exact: true })).toBeAttached()
    expect(JSON.parse(await readFile(source, 'utf8')).project.settings).toMatchObject({
      width: 1920,
      height: 1080,
      sampleRate: 48000,
      frameRate: { num: 30 }
    })
    expect(first.errors).toEqual([])
  } finally {
    await first.app.close()
  }
  const { app, page, button, errors } = await launch(profile)
  try {
    await page.setViewportSize({ width: 1600, height: 900 })
    await page.locator('nav').getByRole('button', { name: 'Home' }).click()
    await expect(button(name)).toBeVisible()
    await page.screenshot({ path: evidencePath('test-results/recent.png') })
    await button(name).click()
    await expect(button('Unlock V4')).toBeVisible()
    await expect(button('Unmute A2')).toBeVisible()
    await page.keyboard.press('Control+Alt+n')
    await expect(page.getByLabel('Project Name')).toHaveValue(name)
    await page.screenshot({ path: evidencePath('test-results/settings.png') })
    await page.getByLabel('Project Name').fill(korean)
    await button('Apply').click()
    const original = await readFile(source, 'utf8')
    await app.evaluate(({ dialog }) => {
      dialog.showSaveDialog = async () => ({ canceled: true, filePath: '' })
    })
    await page.keyboard.press('Control+Shift+s')
    await expect(page.getByText('Unsaved changes', { exact: true })).toBeAttached()
    await app.evaluate(
      ({ dialog }, filePath) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath })
      },
      copy.slice(0, -11)
    )
    await page.keyboard.press('Control+Shift+s')
    await expect(page.getByText('Saved', { exact: true })).toBeAttached()
    expect(JSON.parse(await readFile(copy, 'utf8')).project.name).toBe(korean)
    expect(await readFile(source, 'utf8')).toBe(original)
    await button('Unlock V4').click()
    await page.keyboard.press('Control+w')
    await expect(page.getByRole('dialog')).toContainText('Do you want to save changes before continuing?')
    await button('Cancel').click()
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
    await expect(page.getByRole('dialog')).toBeVisible()
    await button('Cancel').click()
    await page.keyboard.press('Control+w')
    await button("Don't Save").click()
    await button(korean).click()
    await expect(button('Unlock V4')).toBeVisible()
    await mkdir(join(profile, 'bad'), { recursive: true })
    const bad = join(profile, 'bad', 'broken.barastudio')
    await writeFile(bad, '{')
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ filePaths: [file], canceled: false })
    }, bad)
    await page.keyboard.press('Control+o')
    await expect(page.getByRole('alert')).toHaveText('Invalid Project File')
    await page.keyboard.press('Escape')
    await expect(page.getByText(korean, { exact: true })).toBeVisible()
    await page.locator('nav').getByRole('button', { name: 'Home' }).click()
    await button(name).click()
    await page.getByRole('menuitem', { name: 'File', exact: true }).click()
    await page.getByRole('menuitem', { name: 'View Backups' }).click()
    await button('Open Backup').click()
    await expect(button('Lock V4')).toBeVisible()
    expect(await readFile(source, 'utf8')).toBe(original)
    await page.keyboard.press('Control+w')
    await button("Don't Save").click()
    await expect(page.locator('nav')).toBeVisible()
    expect(errors).toEqual([])
  } finally {
    await app
      .evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
      .catch(() => {})
    await app.close().catch(() => {})
  }
})
