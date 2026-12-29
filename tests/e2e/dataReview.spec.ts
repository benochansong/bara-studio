import { test, expect } from '@playwright/test'
import { join, resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { mkdir, readFile, copyFile, writeFile } from 'node:fs/promises'
import { decode, encode, rebase } from '../../src/main/services/files'
import { launch } from './helpers'
import { picker, quit } from './studio'
test('Data review • compare numeric evidence and apply approved scene', async ({}, info) => {
  test.setTimeout(200000)
  const root = info.outputPath('review'),
    src = resolve('test-output/Camera42/Camera_Tracking/Camera_Tracking.barastudio')
  test.skip(!existsSync(src), 'Camera fixture needed')
  await mkdir(join(root, 'Media'), { recursive: true })
  const p = decode(await readFile(src, 'utf8'))
  p.scriptScenes = [{ id: 'sample', script: '표적 A의 이동 기록은 35개입니다.', durationFrames: 300 }]
  for (const media of p.mediaAssets) {
    const path = join(root, 'Media', media.originalName)
    await copyFile(media.absolutePath, path)
    media.absolutePath = path
  }
  const file = join(root, 'DataReview.barastudio')
  await writeFile(file, encode(rebase(p, file)))
  const { page, app, errors } = await launch(root)
  const ui = (k: string) => page.getByTestId('dv-' + k)
  page.on('dialog', (d) => d.accept())
  try {
    await picker(app, [file])
    await app.evaluate(({ dialog }) => {
      const showMessageBox = dialog.showMessageBox
      dialog.showMessageBox = async (_win, opts?: Electron.MessageBoxOptions) => {
        dialog.showMessageBox = showMessageBox
        if (opts?.buttons?.[1] === 'Allow and Remember') return { response: 1, checkboxChecked: false }
        throw Error('Unexpected media dialog')
      }
    })
    await page.setViewportSize({ width: 1560, height: 960 })
    await page.keyboard.press('Control+o')
    await expect(page.locator('[data-clip]').first()).toBeVisible({ timeout: 40000 })
    await page.keyboard.press('Control+Alt+Shift+d')
    await ui('cell-0-0').fill('표적 A')
    await ui('cell-0-1').fill('34')
    await ui('kind').selectOption('Counter')
    await ui('title').fill('이동 기록 · 테스트')
    await ui('unit').fill('개')
    await page.locator('.dv-right').getByRole('button', { name: 'Source', exact: true }).click()
    await ui('status').selectOption('User')
    await ui('tab-Review').click()
    const analyze = page.getByRole('button', { name: /Analyze \/ resume/ }),
      accept = page.getByRole('button', { name: 'Accept', exact: true })
    await analyze.click()
    await expect(accept).toBeDisabled()
    await ui('cell-0-1').fill('35')
    await analyze.click()
    await expect(accept).toBeEnabled()
    await page.getByRole('button', { name: 'Retry', exact: true }).click()
    await accept.click()
    await page.screenshot({ path: 'verification/data44/Review.png' })
    await page.getByRole('button', { name: 'Apply approved' }).click()
    await expect(ui('message')).toContainText('Applied')
    await ui('close').click()
    await expect(page.locator('[data-graphic]')).toHaveCount(1)
    expect(errors).toEqual([])
  } catch (e) {
    console.log(errors)
    await page.screenshot({ path: 'verification/data44/ReviewFailure.png' })
    throw e
  } finally {
    await quit(app)
  }
})
