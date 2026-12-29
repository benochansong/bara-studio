import { evidencePath } from './evidence'
import { test, expect } from '@playwright/test'
import { resolve, join } from 'node:path'
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { setup, picker, quit } from './studio'
import { launch } from './helpers'
import { decode, encode, rebase } from '../../src/main/services/files'
import { active, contentLength } from '../../src/shared/project'
const screens = resolve(evidencePath('verification/shorts48'))
const sensor = resolve('test-output/Camera42/Source/Sensor.mp4')
const shortcut = 'Control+Alt+Shift+s'
test('MP4 batch, recover candidates, independent edits, undo and reopen', async ({}, info) => {
  test.setTimeout(900000)
  test.skip(!existsSync(sensor), 'Camera test source required')
  await mkdir(screens, { recursive: true })
  const root = info.outputPath('쇼츠 작업'),
    { app, page, errors, path } = await setup(root, 'Shorts Lab', [sensor])
  page.on('dialog', (d) => d.accept())
  const ui = (k: string) => page.getByTestId('ss-' + k)
  let file = '',
    name = ''
  try {
    const before = await readFile(path, 'utf8')
    await page.setViewportSize({ width: 1480, height: 950 })
    await page.keyboard.press(shortcut)
    await ui('asset').selectOption({ index: 1 })
    await ui('rights').check()
    await ui('count').fill('2')
    await ui('duration').fill('15')
    await ui('width').fill('720')
    await ui('height').fill('1280')
    await ui('analyze').click()
    await expect(ui('candidate')).toHaveCount(2, { timeout: 75000 })
    await ui('title').fill('Sensor study')
    await ui('hook').fill('Watch the moving center')
    await ui('focusX').fill('0.43')
    await ui('layout').selectOption('Subject')
    await page.getByText('Captions, graphics & motion', { exact: true }).click()
    await ui('caption').selectOption('6')
    await ui('keywords').fill('sensor,center')
    await ui('graphicY').fill('0.42')
    await page.getByText('Segments & captions', { exact: false }).click()
    await page.locator('.ss-right textarea').first().fill('Watch the center')
    await page.getByRole('button', { name: 'Compare', exact: true }).click()
    await expect(ui('player')).toBeVisible()
    await expect(ui('before')).toBeVisible()
    await page.waitForTimeout(1200)
    await page.screenshot({ path: join(screens, 'Review.png') })
    await ui('close').click()
    await page.keyboard.press(shortcut)
    await expect(ui('title')).toHaveValue('Sensor study', { timeout: 20000 })
    await ui('export').click()
    await expect(ui('report')).toBeVisible({ timeout: 300000 })
    await expect(ui('output')).toHaveCount(2)
    await page.screenshot({ path: join(screens, 'Batch.png') })
    const report = JSON.parse(
      await readFile(join(await ui('report').innerText(), 'Shorts_Production_Report.json'), 'utf8')
    )
    expect(report).toHaveLength(2)
    file = report[0].files[0]
    const q = decode(await readFile(file, 'utf8'))
    name = q.name
    expect(contentLength(active(q))).toBe(450)
    expect(active(q).shorts?.candidate.title).toBe('Sensor study')
    expect(existsSync(report[1].files[1])).toBe(true)
    expect(await readFile(path, 'utf8')).toBe(before)
    await ui('insert').click()
    await expect(page.getByTestId('ss')).toHaveCount(0)
    async function count(n: number) {
      await page.keyboard.press('Control+s')
      await expect
        .poll(async () => decode(await readFile(path, 'utf8')).sequences.length, { timeout: 20000 })
        .toBe(n)
    }
    await count(3)
    await page.keyboard.press('Control+z')
    await count(1)
    await page.keyboard.press('Control+y')
    await count(3)
    expect(errors).toEqual([])
  } catch (e) {
    console.log(errors, (await page.locator('body').innerText()).slice(-1700))
    await page.screenshot({ path: join(screens, 'Failure.png') })
    throw e
  } finally {
    await quit(app)
  }
  const open = await launch(root)
  try {
    await picker(open.app, [file])
    await open.page.keyboard.press('Control+o')
    await expect(open.page.getByText(name, { exact: true }).first()).toBeVisible({ timeout: 60000 })
    await open.page.screenshot({ path: join(screens, 'Reopen.png') })
    expect(open.errors).toEqual([])
  } finally {
    await quit(open.app)
  }
})
test('Korean studio and installed Whisper Small on a flattened video', async ({}, info) => {
  test.setTimeout(480000)
  const movie = resolve('test-output/BARA_SPEECH_RECOGNITION_DEMO/Exports/BARA_SPEECH_RECOGNITION_DEMO.mp4')
  test.skip(
    !existsSync(movie) || !existsSync('.tools/speech/models/small/model.bin'),
    'Local speech demo and model required'
  )
  await mkdir(screens, { recursive: true })
  const { app, page, errors } = await setup(info.outputPath('국어'), '로컬 전사', [movie])
  const ui = (k: string) => page.getByTestId('ss-' + k)
  try {
    await page.keyboard.press('Control+,')
    await page.getByRole('dialog').getByLabel('Language').selectOption('ko')
    await page.keyboard.press('Escape')
    await page.keyboard.press(shortcut)
    await ui('asset').selectOption({ index: 1 })
    await ui('rights').check()
    // Changing the UI language must preserve the English project language.
    const language = page.getByTestId('ss').locator('select:has(option[value="ko"]):has(option[value="en"])')
    await expect(language).toHaveValue('en')
    await language.selectOption('ko')
    await expect(language).toHaveValue('ko')
    await page.getByLabel('로컬 Whisper Small 분석').check()
    await ui('layout').selectOption('Fit')
    await ui('analyze').click()
    await expect(ui('analyze')).toBeEnabled({ timeout: 380000 })
    await expect(ui('candidate').first()).toBeVisible()
    await expect(ui('keywords')).toHaveValue(/[가-힣]/)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.waitForTimeout(1000)
    await page.screenshot({ path: join(screens, 'Korean.png') })
    expect(errors).toEqual([])
  } catch (e) {
    console.log(errors, (await page.locator('body').innerText()).slice(-1100))
    throw e
  } finally {
    await quit(app)
  }
})

test('Long form ranking series, locked editing, session restart and original preservation', async ({}, info) => {
  test.setTimeout(360000)
  const id = 'OneClick_Career_TOP10',
    master = resolve('test-output/OneClick47', id, '01_Project', id + '.barastudio')
  test.skip(!existsSync(master), 'Ranking master required')
  const root = info.outputPath('Long form')
  await mkdir(root, { recursive: true })
  await mkdir(screens, { recursive: true })
  const original = await readFile(master, 'utf8'),
    p = decode(original),
    file = join(root, 'Top10.barastudio')
  await mkdir(join(root, 'Media'))
  for (const m of p.mediaAssets) {
    const to = join(root, 'Media', m.id + m.extension)
    await copyFile(m.absolutePath, to, 1)
    m.absolutePath = to
  }
  await writeFile(file, encode(rebase(p, file)), { flag: 'wx' })
  for (const round of [0, 1]) {
    const { app, page, errors } = await launch(root)
    page.on('dialog', (d) => d.accept())
    const ui = (k: string) => page.getByTestId('ss-' + k)
    try {
      await page.setViewportSize({ width: 1600, height: 970 })
      await app.evaluate(({ dialog }) => {
        dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
      })
      await picker(app, [file])
      await page.keyboard.press('Control+o')
      await expect(page.getByTestId('duration')).toContainText('00:15:00', { timeout: 60000 })
      await page.keyboard.press(shortcut)
      if (!round) {
        await ui('rights').check()
        await page.getByLabel('Label fictional data').check()
        await page.getByLabel('Content language').selectOption('ko')
        await ui('series').click()
        await expect(ui('candidate')).toHaveCount(12)
        await ui('hook').fill('10위부터 살펴봅니다')
        await page.getByRole('button', { name: 'Lock', exact: true }).click()
        await page.getByRole('button', { name: 'Check selected', exact: true }).click()
        await expect(ui('close')).toBeEnabled({ timeout: 90000 })
        await page.waitForTimeout(1300)
        await page.screenshot({ path: join(screens, 'Ranking.png') })
        await ui('close').click()
      } else {
        await expect(ui('candidate')).toHaveCount(12)
        await expect(ui('hook')).toHaveValue('10위부터 살펴봅니다')
        await expect(ui('hook')).toBeDisabled()
        await expect(ui('player')).toBeVisible()
      }
      expect(errors).toEqual([])
    } catch (e) {
      console.log(errors, (await page.locator('body').innerText()).slice(-750))
      throw e
    } finally {
      await quit(app)
    }
  }
  expect(await readFile(master, 'utf8')).toBe(original)
})

test('packaged sample opens with authorized local media and editable timeline', async ({}, info) => {
  test.setTimeout(160000)
  const f = resolve('test-output/Shorts48/Delivery/Shorts_Sample_Project.barastudio')
  test.skip(!existsSync(f), 'Package required')
  const { app, page, errors } = await launch(info.outputPath('delivery'))
  try {
    const before = await readFile(f, 'utf8')
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    await picker(app, [f])
    await page.keyboard.press('Control+o')
    await expect(page.getByTestId('duration')).toContainText('00:01:00', { timeout: 50000 })
    await expect(page.getByRole('button', { name: 'Ignore All' })).toHaveCount(0)
    await page.waitForTimeout(1800)
    await page.screenshot({ path: join(screens, 'Sample.png') })
    expect(await readFile(f, 'utf8')).toBe(before)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
test('cancel decoder and pause render, then retry the same draft', async ({}, info) => {
  test.setTimeout(300000)
  test.skip(!existsSync(sensor), 'Camera source required')
  const root = info.outputPath('retry'),
    { app, page, errors } = await setup(root, 'Pause', [sensor])
  page.on('dialog', (d) => d.accept())
  const ui = (k: string) => page.getByTestId('ss-' + k)
  try {
    await page.keyboard.press(shortcut)
    await ui('asset').selectOption({ index: 1 })
    await ui('rights').check()
    await ui('analyze').click()
    await ui('cancel').click()
    await expect(ui('analyze')).toBeEnabled({ timeout: 40000 })
    await ui('duration').fill('15')
    await ui('mode').selectOption('Manual')
    await ui('width').fill('540')
    await ui('height').fill('960')
    await ui('find').click()
    await expect(ui('candidate')).toHaveCount(1)
    await ui('export').click()
    await expect(ui('candidate')).toContainText('Rendering', { timeout: 40000 })
    await page.getByRole('button', { name: 'Pause', exact: true }).last().click()
    await expect(ui('candidate')).toContainText('Paused', { timeout: 70000 })
    await expect(ui('export')).toBeEnabled()
    await ui('export').click()
    await expect(ui('output')).toHaveCount(1, { timeout: 120000 })
    await expect(ui('report')).toBeVisible()
    expect(errors).toEqual([])
  } catch (e) {
    console.log(errors, (await page.locator('body').innerText()).slice(-800))
    throw e
  } finally {
    await quit(app)
  }
})
