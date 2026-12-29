import { evidencePath } from './evidence'
import { test, expect } from '@playwright/test'
import { join, resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { mkdir, copyFile, readFile, writeFile } from 'node:fs/promises'
import { launch } from './helpers'
import { setup, quit, picker } from './studio'
import { active } from '../../src/shared/project'
import { decode, encode, rebase } from '../../src/main/services/files'
test('Graphics • video, template, Korean, edit, undo, save, reopen and export', async ({}, info) => {
  test.setTimeout(520000)
  const root = info.outputPath('graphic'),
    src = resolve('test-output/Camera42/Source/Cycle.mp4'),
    shot = resolve(evidencePath('verification/graphics43'))
  test.skip(!existsSync(src), 'Camera plate fixture needed')
  await mkdir(root, { recursive: true })
  await mkdir(shot, { recursive: true })
  const media = join(root, 'Plate.mp4')
  await copyFile(src, media)
  const { app, page, path, button, errors } = await setup(root, 'Broadcast', [media])
  const ui = (k: string) => page.getByTestId('gc-' + k)
  page.on('dialog', (dlg) => dlg.accept())
  try {
    await page.setViewportSize({ width: 1560, height: 960 })
    await button('Plate.mp4').click({ button: 'right' })
    await button('Add at Playhead').click()
    await page.keyboard.press('Control+Alt+Shift+g')
    await expect(ui('canvas')).toBeVisible()
    await ui('category').selectOption('2')
    await ui('g24').click()
    await ui('text').fill('산업용 표적 A-07')
    await ui('layer-effect').selectOption('Word Reveal')
    await page.locator('.gc-lane button').filter({ hasText: 'Edit this description' }).first().click()
    await ui('text').fill('위치와 이동 방향을 확인합니다')
    const saveTo = async (filePath: string) =>
      app.evaluate(({ dialog }, filePath) => {
        dialog.showSaveDialog = async () => ({ filePath, canceled: false })
      }, filePath)
    const temp = join(root, 'Graphic.json'),
      png = join(root, 'Graphic.png')
    await saveTo(temp)
    await button('Save template').click()
    await expect.poll(() => existsSync(temp)).toBe(true)
    await page.locator('.gc-lane button').filter({ hasText: '산업용 표적 A-07' }).click()
    await ui('text').fill('Temporary')
    await picker(app, [temp])
    await page.locator('.gc-library').getByRole('button', { name: 'Open', exact: true }).click()
    await expect(ui('text')).toHaveValue('산업용 표적 A-07')
    await saveTo(png)
    await ui('export').click()
    await expect.poll(() => existsSync(png)).toBe(true)
    await button('Elements').click()
    await ui('shape-6').click()
    await ui('key').click()
    await button('Brand').click()
    await ui('brand').selectOption('brand-4')
    await ui('space').selectOption('source')
    await page.screenshot({ path: join(shot, 'Composer-en.png') })
    await ui('play').click()
    await page.waitForTimeout(560)
    await ui('play').click()
    await ui('apply').click()
    await expect(ui('status')).toContainText('Applied')
    await ui('close').click()
    await page.keyboard.press('Control+z')
    await expect(page.locator('[data-graphic]')).toHaveCount(0)
    await page.keyboard.press('Control+y')
    await expect(page.locator('[data-graphic]')).toHaveCount(1)
    await page.keyboard.press('Control+s')
    await expect
      .poll(
        async () =>
          active(decode(await readFile(path, 'utf8')))
            .tracks.flatMap((t) => t.clips)
            .some(
              (c) =>
                c.type === 'text' && c.text.motionGraphic?.layers.some((x) => x.text === '산업용 표적 A-07')
            ),
        { timeout: 40000 }
      )
      .toBe(true)
    await page.keyboard.press('Control+,')
    await page.getByRole('dialog').getByLabel('Language').selectOption('ko')
    await page.keyboard.press('Escape')
    await page.locator('[data-graphic]').dblclick()
    await expect(ui('text')).toHaveValue('산업용 표적 A-07')
    await page.waitForTimeout(800)
    await page.screenshot({ path: join(shot, 'Composer-ko.png') })
    await ui('close').click()
    expect(errors).toEqual([])
  } catch (e) {
    console.log(errors)
    await page.screenshot({ path: join(shot, 'debug.png') })
    throw e
  } finally {
    await quit(app)
  }
  const second = await launch(root)
  try {
    await picker(second.app, [path])
    const p = second.page
    await p.keyboard.press('Control+o')
    await expect(p.locator('[data-graphic]')).toBeVisible({ timeout: 45000 })
    await p.keyboard.press('Control+m')
    const render = p.getByTestId('render-now')
    await expect(render).toBeEnabled({ timeout: 45000 })
    await render.click()
    await expect(p.locator('[data-job][aria-pressed=true]')).toHaveAttribute('data-status', 'completed', {
      timeout: 210000
    })
    expect(second.errors).toEqual([])
  } finally {
    await quit(second.app)
  }
})
test('Graphics • tracked source, rule suggestions and review', async ({}, info) => {
  const root = info.outputPath('review'),
    dir = resolve('test-output/Camera42/Camera_Tracking')
  const src = join(dir, 'Camera_Tracking.barastudio')
  test.skip(!existsSync(src), 'Tracking fixture needed')
  await mkdir(join(root, 'Media'), { recursive: true })
  const p = decode(await readFile(src, 'utf8'))
  p.scriptScenes = [{ id: 'sample', script: '센서 위치를 확인합니다.', durationFrames: 300 }]
  for (const media of p.mediaAssets) {
    const path = join(root, 'Media', media.originalName)
    await copyFile(media.absolutePath, path)
    media.absolutePath = path
  }
  const file = join(root, 'Review.barastudio')
  await writeFile(file, encode(rebase(p, file)))
  const { page, app, errors } = await launch(root)
  const ui = (k: string) => page.getByTestId('gc-' + k)
  try {
    await picker(app, [file])
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async (_w, opts?: Electron.MessageBoxOptions) => {
        if (opts?.buttons?.[1] !== 'Allow and Remember') throw Error('Unexpected permission')
        return { response: 1, checkboxChecked: false }
      }
    })
    await page.setViewportSize({ width: 1560, height: 960 })
    await page.keyboard.press('Control+o')
    await expect(page.locator('[data-clip]').first()).toBeVisible({ timeout: 40000 })
    await page.keyboard.press('Control+Alt+Shift+g')
    await ui('review').click()
    await ui('run').click()
    const item = page.locator('.gc-review article').first()
    await expect(item).toContainText('센서 위치를 확인합니다.')
    await item.getByRole('button', { name: 'Preview / edit' }).click()
    await expect(ui('space')).toHaveValue('subject')
    await page.waitForTimeout(800)
    await page.screenshot({ path: evidencePath('verification/graphics43/Tracked.png') })
    await page.getByRole('button', { name: 'Return to review' }).click()
    await item.getByRole('button', { name: 'Accept' }).click()
    await page.getByRole('button', { name: /Apply approved/ }).click()
    await expect(ui('status')).toContainText('Applied')
    await ui('close').click()
    await expect(page.locator('[data-graphic]')).toHaveCount(1)
    await page.keyboard.press('Control+s')
    await expect
      .poll(async () =>
        active(decode(await readFile(file, 'utf8')))
          .tracks.flatMap((t) => t.clips)
          .some((c) => c.type === 'text' && c.text.motionGraphic?.subject)
      )
      .toBe(true)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
