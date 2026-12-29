import { test, expect, type Page } from '@playwright/test'
import { launch } from './helpers'
import { resolve, join } from 'node:path'
import { mkdir, copyFile, writeFile, readFile } from 'node:fs/promises'
import { encode, decode } from '../../src/main/services/files'
import { newProject } from '../../src/shared/project'
async function drop(page: Page, files: string[]) {
  await page.evaluate(() => {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = true
    input.hidden = true
    input.id = 'test-native-files'
    document.body.append(input)
  })
  await page.locator('#test-native-files').setInputFiles(files)
  await page.evaluate(() => {
    const input = document.getElementById('test-native-files') as HTMLInputElement
    const dataTransfer = new DataTransfer()
    Array.from(input.files!).forEach((file) => dataTransfer.items.add(file))
    window.dispatchEvent(new DragEvent('dragover', { dataTransfer, cancelable: true }))
    window.dispatchEvent(new DragEvent('drop', { dataTransfer, cancelable: true }))
    input.remove()
  })
}
test('drop mixed files, copy, multiselect, cancel and guard project switches', async ({}, info) => {
  const root = info.outputPath('drag')
  await mkdir(root, { recursive: true })
  const target = join(root, 'drop.barastudio')
  await writeFile(target, encode(newProject('Drop test')))
  const file = resolve('tests/fixtures/bars.png'),
    other = resolve('tests/fixtures/chart.png')
  const bad = join(root, 'damaged.png')
  await writeFile(bad, 'broken image')
  const { app, page, button, errors } = await launch(root)
  try {
    await drop(page, [target, file])
    await expect(page.getByRole('dialog')).toContainText('Choose what to open')
    await page.getByRole('dialog').getByRole('button', { name: 'Open Project' }).click()
    await button('drop.barastudio').click()
    await expect(page.getByText('Drop test', { exact: true })).toBeVisible()
    await drop(page, [file, other, bad])
    await page.getByLabel('Import Mode').selectOption('copy')
    await page.getByRole('dialog').getByRole('button', { name: 'Import Media' }).click()
    const job = page.getByTestId('progress')
    await expect(job).toContainText('Completed')
    await expect(job).toContainText('Failed 1')
    await expect(job).toContainText('Imported 2')
    expect(await readFile(join(root, 'Media', 'Images', 'bars.png'))).toEqual(await readFile(file))
    await button('Close').click()
    await button('bars.png').click()
    await page.keyboard.press('Control+a')
    await expect(page.locator('[data-asset][aria-pressed=true]')).toHaveCount(2)
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-asset][aria-pressed=true]')).toHaveCount(0)
    await page.keyboard.press('Control+s')
    await expect(page.getByText('Saved', { exact: true })).toBeAttached()
    await page.keyboard.press('Control+,')
    await button('Media Cache').click()
    await button('Clear Thumbnail Cache').click()
    await expect(page.getByRole('dialog')).toContainText('0 B')
    await button('Regenerate Thumbnails').click()
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-asset] img')).toHaveCount(2)
    const folder = join(root, 'many')
    await mkdir(folder)
    await Promise.all(
      Array.from({ length: 60 }, (_, i) => copyFile(file, join(folder, 'Image ' + i + '.png')))
    )
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () => ({ filePaths: [path], canceled: false })
    }, folder)
    await page.keyboard.press('Control+Shift+i')
    await page.getByRole('dialog').getByRole('button', { name: 'Import Media' }).click()
    await expect(job).toContainText('60')
    await job.getByRole('button', { name: 'Cancel' }).click()
    await expect(job).toContainText('Cancelled')
    await page.keyboard.press('Control+Shift+i')
    await page.getByRole('dialog').getByRole('button', { name: 'Import Media' }).click()
    await expect(job).toContainText('60')
    await page.keyboard.press('Control+w')
    if (await page.getByRole('dialog').isVisible()) await button("Don't Save").click()
    await expect(page.locator('nav [aria-label="Home"]')).toHaveAttribute('aria-pressed', 'true')
    await page.locator('nav').getByRole('button', { name: 'Media', exact: true }).click()
    await expect(page.getByTestId('library')).toContainText('0 items')
    expect(decode(await readFile(target, 'utf8')).mediaAssets).toHaveLength(2)
    expect(errors).toEqual([])
  } finally {
    await app
      .evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
      .catch(() => {})
    await app.close().catch(() => {})
  }
})
