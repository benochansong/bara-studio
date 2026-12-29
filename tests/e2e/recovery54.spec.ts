import { test, expect } from '@playwright/test'
import { resolve, join } from 'node:path'
import { mkdir, readFile, copyFile, cp } from 'node:fs/promises'
import { launch } from './helpers'
import { quit, picker } from './studio'
test('auto save, process termination, recover as a copy, save and clean restart', async ({}, info) => {
  test.setTimeout(480000)
  const profile = info.outputPath('recovery'),
    dest = info.outputPath('fixture')
  const proof = 'reports/screenshots/Recovery'
  await mkdir(proof, { recursive: true })
  await mkdir(dest, { recursive: true })
  const name = 'Newssue_Economic_Test',
    source = resolve('test-output/Phase53', name)
  const file = join(dest, name + '.barastudio'),
    copy = join(dest, 'Restored.barastudio')
  await copyFile(join(source, name + '.barastudio'), file)
  await cp(join(source, 'Media'), join(dest, 'Media'), { recursive: true, preserveTimestamps: true })
  const bytes = await readFile(file)
  const first = await launch(profile)
  let killed = false
  try {
    const { app, page, button } = first
    await page.setViewportSize({ width: 1920, height: 1080 })
    await page.keyboard.press('Control+,')
    await button('Auto Save & Recovery').click()
    await page.getByTestId('recovery-interval').selectOption('custom')
    const input = page.getByRole('spinbutton', { name: 'Custom seconds' })
    await input.fill('5')
    await input.blur()
    await page.screenshot({ path: proof + '/Settings.png' })
    await page.keyboard.press('Escape')
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    await picker(app, [file])
    await page.keyboard.press('Control+o')
    await expect(page.locator('#timeline [data-clip]').first()).toBeAttached({ timeout: 90000 })
    await page.keyboard.press('Escape')
    await button('Project performance').click()
    const tools = page.getByTestId('large-tools')
    await tools.getByRole('button', { name: 'Chapters', exact: true }).click()
    await tools.getByLabel('Name', { exact: true }).fill('복구 검증 54')
    await tools.getByRole('button', { name: 'Add / rename here' }).click()
    await expect(tools.locator('textarea')).toHaveValue(/복구 검증 54/)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('recovery-status')).toContainText('Recovery copy saved', { timeout: 25000 })
    await expect(page.getByLabel('Unsaved changes', { exact: true }).first()).toBeAttached()
    expect(await readFile(file)).toEqual(bytes)
    const child = app.process()
    const ended = new Promise<void>((ok) => child.once('exit', () => ok()))
    const processId = await app.evaluate(({ app }, expected) => {
      if (app.getPath('userData') !== expected) throw Error('Unexpected test profile')
      return process.pid
    }, resolve(profile))
    killed = process.kill(processId, 'SIGKILL')
    expect(killed).toBe(true)
    await ended
  } finally {
    if (!killed) await quit(first.app)
  }
  const second = await launch(profile)
  try {
    const { app, page, button } = second
    const center = page.getByTestId('recovery-center')
    await expect(center).toBeVisible({ timeout: 30000 })
    await expect(center).toContainText(name)
    await expect(center).toContainText('Interrupted')
    await button('Preview and verify').click()
    await expect(center).toContainText('Verified')
    await page.screenshot({ path: proof + '/Center.png' })
    for (const format of ['json', 'txt']) {
      const report = join(dest, 'Check.' + format)
      await app.evaluate(({ dialog }, filePath) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath })
      }, report)
      await button(format.toUpperCase()).click()
      await expect
        .poll(() => readFile(report, 'utf8').catch(() => ''), { timeout: 20000 })
        .toContain('revision')
      const details = await readFile(report, 'utf8')
      expect(details).not.toContain(name)
      expect(details).not.toContain('Users')
      if (format === 'json') expect(JSON.parse(details)).toMatchObject({ revision: 1, missing: 0 })
    }
    await button('Pin').click()
    await expect(button('Unpin')).toBeEnabled()
    await app.evaluate(({ dialog }, file) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: file })
    }, copy)
    await page.getByTestId('restore-copy').click()
    await expect(center).toHaveCount(0)
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+s')
    await expect(page.getByText('Saved', { exact: true })).toBeVisible({ timeout: 30000 })
    const raw = JSON.parse(await readFile(copy, 'utf8')).project
    expect(raw.id).not.toBe(JSON.parse(bytes.toString()).project.id)
    expect(raw.sequences[0].chapters[0].name).toBe('복구 검증 54')
    expect(await readFile(file)).toEqual(bytes)
    await page.keyboard.press('Control+Alt+Shift+F7')
    await expect(center).toBeVisible()
    await page.keyboard.press('Escape')
    expect(second.errors).toEqual([])
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close()).catch(() => {})
    await page.waitForEvent('close', { timeout: 15000 }).catch(() => {})
  } finally {
    await quit(second.app)
  }
  const third = await launch(profile)
  try {
    await picker(third.app, [copy])
    await third.page.keyboard.press('Control+o')
    await expect(third.page.locator('#timeline [data-clip]').first()).toBeAttached({ timeout: 90000 })
    await expect(third.page.getByTestId('recovery-center')).toHaveCount(0)
  } finally {
    await quit(third.app)
  }
})
