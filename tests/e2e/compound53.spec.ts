import { test, expect } from '@playwright/test'
import { mkdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { picker, setup, quit } from './studio'
import { launch } from './helpers'
test('compound creation, safe save, verified archive and relaunch', async ({}, info) => {
  test.setTimeout(360000)
  const root = info.outputPath('profile')
  const dest = join(root, 'Archived')
  await mkdir(dest, { recursive: true })
  const source = resolve('test-output/Phase53/Large_Project_Archive_Test/Source0/same.mp4')
  const { app, button, page, path } = await setup(root, 'GroupTest', [source])
  let archived = ''
  try {
    await button('same.mp4').click({ button: 'right' })
    await button('Add at Playhead').click()
    await expect(page.locator('#timeline [data-clip]')).toHaveCount(2)
    await button('Project performance').click()
    const tools = page.getByTestId('large-tools')
    const hit = (name: string) => tools.getByRole('button', { name, exact: true }).click()
    await hit('Batch')
    await hit('Select all')
    await hit('Sequences')
    await tools.getByLabel('Name', { exact: true }).fill('첫 번째 장면')
    await tools.getByRole('button', { name: /Create compound clip/ }).click()
    await expect(tools.getByRole('button', { name: 'Break apart' })).toBeVisible()
    await page.screenshot({ path: 'reports/screenshots/Large/Compound.png' })
    await hit('Archive')
    await picker(app, [dest])
    await hit('Collect and verify project')
    await expect(tools.locator('output')).toContainText('.barastudio', { timeout: 60000 })
    archived = await tools.locator('output').innerText()
    expect(JSON.parse(await readFile(archived, 'utf8')).project.sequences).toHaveLength(2)
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+s')
    await expect(page.getByText('Saved', { exact: true })).toBeAttached()
    expect(JSON.parse(await readFile(path, 'utf8')).project.sequences[0].instances).toHaveLength(1)
  } finally {
    await quit(app)
  }
  const w = await launch(root)
  try {
    await picker(w.app, [path])
    await w.page.keyboard.press('Control+o')
    await expect(w.page.locator('#timeline [data-clip]')).toHaveCount(2)
    await w.button('Project performance').click()
    const tools = w.page.getByTestId('large-tools')
    await tools.getByRole('button', { name: 'Sequences' }).click()
    await tools.getByRole('button', { name: 'Break apart' }).click()
    await expect(tools.getByRole('button', { name: 'Break apart' })).toHaveCount(0)
  } finally {
    await quit(w.app)
  }
})
