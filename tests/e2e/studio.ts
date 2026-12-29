import { expect, type ElectronApplication } from '@playwright/test'
import { join } from 'node:path'
import { launch } from './helpers'
export async function picker(app: ElectronApplication, paths: string[]) {
  await app.evaluate(({ dialog }, filePaths) => {
    dialog.showOpenDialog = async () => ({ filePaths, canceled: false })
  }, paths)
}
export async function setup(root: string, name: string, files: string[]) {
  const result = await launch(root),
    { app, page, button } = result
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.keyboard.press('Control+n')
  await button('Browse').click()
  await page.getByLabel('Project Name').fill(name)
  await button('Create').click()
  await expect(page.getByText(name, { exact: true })).toBeVisible()
  await picker(app, files)
  await page.keyboard.press('Control+i')
  await page.getByRole('dialog').getByRole('button', { name: 'Import Media' }).click()
  await expect(page.getByTestId('progress')).toContainText('Completed', { timeout: 35000 })
  await button('Close').click()
  await page.keyboard.press('Control+s')
  await expect(page.getByText('Saved', { exact: true })).toBeAttached()
  return { ...result, path: join(root, name + '.barastudio') }
}
export async function quit(app: ElectronApplication) {
  await app
    .evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
    .catch(() => {})
  await app.close().catch(() => {})
}
