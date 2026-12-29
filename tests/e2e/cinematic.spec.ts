import { evidencePath } from './evidence'
import { test, expect } from '@playwright/test'
import { join, resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { readFile, mkdir, copyFile } from 'node:fs/promises'
import { setup, quit, picker } from './studio'
import { launch } from './helpers'
import { active, sequenceSettings } from '../../src/shared/project'
import { decode } from '../../src/main/services/files'
test('Camera Director • image, path, undo, reframe, save, reopen, export', async ({}, info) => {
  test.setTimeout(420000)
  const root = info.outputPath('camera'),
    src = resolve('test-output/Camera42/Source/Stage.png')
  test.skip(!existsSync(src), 'Create the Camera42 fixtures first')
  const shot = resolve(evidencePath('verification/ai'))
  await mkdir(shot, { recursive: true })
  const { app, page, button, path, errors } = await setup(root, 'Cinematic', [src]),
    ui = (key: string) => page.getByTestId('cc-' + key)
  const press = (v: string) => page.keyboard.press(v)
  try {
    await page.setViewportSize({ width: 1560, height: 960 })
    await button('Stage.png').click({ button: 'right' })
    await button('Add at Playhead').click()
    await expect(page.locator('[data-track=V1] [data-clip]')).toHaveCount(1)
    await press('Control+Alt+d')
    await ui('open').click()
    await ui('analyze').click()
    await expect(ui('approve')).toBeEnabled({ timeout: 45000 })
    await ui('Subject').click()
    const box = await ui('screen').boundingBox()
    if (!box) throw Error('canvas')
    await page.mouse.move(box.x + box.width * 0.424, box.y + box.height * 0.323)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.576, box.y + box.height * 0.597, { steps: 7 })
    await page.mouse.up()
    await page.locator('.cc summary').filter({ hasText: 'Depth & parallax' }).click()
    await button('Use regions').click()
    await ui('Depth').click()
    await expect(page.locator('.cc-stage canvas')).toHaveAttribute('width', '640')
    await button('Reset depth').click()
    await ui('group').selectOption('1')
    await ui('route-10').click()
    await ui('Camera').click()
    await ui('key-x').fill('12')
    await expect(ui('key-x')).toHaveValue('12')
    await ui('play').click()
    await page.waitForTimeout(600)
    await ui('play').click()
    await page.screenshot({ path: join(shot, 'Camera42-en.png') })
    await ui('Compare').click()
    await expect(page.locator('.cc-stage canvas')).toHaveCount(2)
    await ui('approve').click()
    await ui('apply').click()
    await expect(ui('message')).toContainText('Applied')
    await ui('close').click()
    await press('Control+z')
    await press('Control+y')
    await press('Control+s')
    const saved = async () => decode(await readFile(path, 'utf8'))
    await expect
      .poll(async () => active(await saved()).tracks.flatMap((t) => t.clips)[0]?.camera?.poses[0].x, {
        timeout: 40000
      })
      .toBe(12)
    await press('Control+,')
    await page.getByRole('dialog').getByLabel('Language').selectOption('ko')
    await press('Escape')
    await ui('open').click()
    await page.getByRole('button', { name: '저장본 편집' }).click()
    await page.locator('.cc summary').filter({ hasText: '자동 리프레임' }).click()
    await ui('reframe').click()
    await ui('Compare').click()
    await page.screenshot({ path: join(shot, 'Camera42-ko.png') })
    await ui('approve').click()
    await ui('apply').click()
    await expect(ui('message')).toContainText('적용됨')
    await ui('close').click()
    await press('Control+s')
    await expect.poll(async () => (await saved()).sequences.length, { timeout: 30000 }).toBe(2)
    const a = await saved()
    expect(sequenceSettings(a).width).toBe(1080)
    expect(
      a.sequences[0].tracks.flatMap((t) => t.clips)[0]?.camera?.direction?.subjects.some((s) => s.selected)
    ).toBe(true)
    expect(errors).toEqual([])
  } catch (e) {
    console.log(
      errors,
      await ui('message')
        .textContent({ timeout: 1000 })
        .catch(() => '')
    )
    await page.screenshot({ path: join(shot, 'Camera42-debug.png') })
    throw e
  } finally {
    await quit(app)
  }
  const { app: second, page: edit, errors: logs } = await launch(root)
  try {
    await picker(second, [path])
    await edit.keyboard.press('Control+o')
    await expect(edit.locator('[data-clip]').first()).toBeVisible({ timeout: 45000 })
    await edit.keyboard.press('Control+m')
    const render = edit.getByTestId('render-now')
    await expect(render).toBeEnabled({ timeout: 45000 })
    await render.click()
    const job = edit.locator('[data-job][aria-pressed=true]')
    await expect(job).toHaveAttribute('data-status', 'completed', { timeout: 150000 })
    expect(logs).toEqual([])
  } catch (e) {
    console.log(logs)
    await edit.screenshot({ path: join(shot, 'Camera42-export-debug.png') })
    throw e
  } finally {
    await quit(second)
  }
})
test('video subject tracking uses local media', async ({}, info) => {
  test.setTimeout(240000)
  const root = info.outputPath('tracking'),
    src = resolve('test-output/Camera42/Source/Cycle.mp4')
  test.skip(!existsSync(src), 'Create Camera42 fixtures first')
  await mkdir(root, { recursive: true })
  const path = join(root, 'Sensor.mp4')
  await copyFile(src, path)
  const { app, page, button, errors } = await setup(root, 'Camera tracking', [path]),
    ui = (key: string) => page.getByTestId('cc-' + key)
  try {
    await button('Sensor.mp4').click({ button: 'right' })
    await button('Add at Playhead').click()
    await page.keyboard.press('Control+Alt+d')
    await ui('open').click()
    await ui('Subject').click()
    await expect(page.locator('.cc-stage canvas')).toBeVisible()
    const b = await ui('screen').boundingBox()
    if (!b) throw Error('canvas')
    await page.mouse.move(b.x + b.width * 0.185, b.y + b.height * 0.33)
    await page.mouse.down()
    await page.mouse.move(b.x + b.width * 0.335, b.y + b.height * 0.59)
    await page.mouse.up()
    await button('Track regions from this frame').click()
    await expect(page.locator('.cc-right')).toContainText('101 samples', { timeout: 150000 })
    await ui('Camera').click()
    await ui('play').click()
    await page.waitForTimeout(900)
    await ui('play').click()
    await page.screenshot({ path: evidencePath('verification/ai/Camera42-tracking.png') })
    expect(errors).toEqual([])
  } catch (e) {
    console.log(errors)
    await page.screenshot({ path: evidencePath('verification/ai/Camera42-track-debug.png') })
    throw e
  } finally {
    await quit(app)
  }
})

test('Depth map and style file dialogs use checked Main IPC', async ({}, info) => {
  test.setTimeout(240000)
  const root = info.outputPath('maps'),
    src = resolve('test-output/Camera42/Source/Stage.png')
  test.skip(!existsSync(src), 'Create Camera42 fixtures first')
  await mkdir(root, { recursive: true })
  const { createCanvas, loadImage } = await import('@napi-rs/canvas')
  const { writeFile } = await import('node:fs/promises')
  const map = join(root, 'Mask.png'),
    png = join(root, 'Result.png'),
    style = join(root, 'Style.json')
  const c = createCanvas(128, 72),
    g = c.getContext('2d')
  g.fillStyle = '#000000'
  g.fillRect(0, 0, 128, 72)
  g.fillStyle = '#ffffff'
  g.fillRect(46, 25, 36, 22)
  await writeFile(map, c.toBuffer('image/png'))
  const { app, page, button, errors, path } = await setup(root, 'Camera files', [src, map])
  const ui = (key: string) => page.getByTestId('cc-' + key)
  const saveTo = async (filePath: string) =>
    app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ filePath, canceled: false })
    }, filePath)
  try {
    await button('Stage.png').click({ button: 'right' })
    await button('Add at Playhead').click()
    await page.keyboard.press('Control+Alt+d')
    await ui('open').click()
    await ui('route-3').click()
    const pane = page.locator('.cc-right details').filter({ hasText: 'Depth & parallax' })
    await pane.locator('summary').click()
    await pane.locator('select').selectOption({ label: 'Mask.png' })
    await pane.getByRole('button', { name: 'Import', exact: true }).click()
    await ui('Depth').click()
    await saveTo(png)
    await pane.getByRole('button', { name: 'Export PNG' }).click()
    await expect(ui('message')).toContainText('Map saved')
    const out = await loadImage(png)
    expect([out.width, out.height]).toEqual([64, 36])
    const left = page.locator('.cc-left')
    await left.getByPlaceholder('Style name').fill('Layer Study')
    await saveTo(style)
    await left.getByRole('button', { name: 'Export', exact: true }).click()
    await expect(ui('message')).toContainText('Style saved')
    await picker(app, [style])
    await left.getByRole('button', { name: 'Import', exact: true }).click()
    await expect(left.getByRole('button', { name: 'Layer Study' })).toBeVisible()
    await ui('Camera').click()
    await ui('approve').click()
    await ui('apply').click()
    await expect(ui('message')).toContainText('Applied')
    await ui('close').click()
    await page.keyboard.press('Control+s')
    await expect
      .poll(
        async () =>
          active(decode(await readFile(path, 'utf8'))).tracks.flatMap((t) => t.clips)[0]?.camera?.direction
            ?.depth?.kind,
        { timeout: 40000 }
      )
      .toBe('Map')
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
