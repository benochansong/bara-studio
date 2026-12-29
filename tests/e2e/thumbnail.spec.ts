import { evidencePath } from './evidence'
import { test, expect } from '@playwright/test'
import { readFile, readdir, mkdir, cp } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { imageSize } from 'image-size'
import { setup, picker, quit } from './studio'
import { launch } from './helpers'
const shots = resolve(evidencePath('verification/thumbnail49')),
  movie = resolve('test-output/Shorts48/Delivery/Videos/Shorts_Ranking.mp4')
const photo = resolve(
  'test-output/BARA_IMAGE_38/Generated/Images/d7cb08c72d8f7ab2/Chapter_001/Scene_002/Shot_001/v1_fe4bcfec-7b82-46b5-97d5-42a0f8fc07b9.png'
)
test('video to editable designs and verified PNG and JPEG', async ({}, info) => {
  test.setTimeout(360000)
  test.skip(!existsSync(movie) || !existsSync(photo), 'Local fixtures')
  await mkdir(shots, { recursive: true })
  const root = info.outputPath('썸네일'),
    { app, page, errors, path } = await setup(root, 'Studio49', [movie])
  const ui = (k: string) => page.getByTestId('th-' + k)
  page.on('dialog', (d) => d.accept())
  try {
    const original = await readFile(path)
    await page.setViewportSize({ width: 1520, height: 950 })
    await page.keyboard.press('Control+Alt+Shift+t')
    await ui('media').selectOption({ index: 1 })
    await ui('scan').click()
    await expect(ui('option')).toHaveCount(5, { timeout: 120000 })
    await ui('option').first().click()
    await expect(ui('row')).toHaveCount(1, { timeout: 20000 })
    await ui('Mask').click()
    await ui('ellipse').click()
    const r = (await ui('art').boundingBox())!
    await page.mouse.move(r.x + r.width * 0.2, r.y + r.height * 0.12)
    await page.mouse.down()
    await page.mouse.move(r.x + r.width * 0.77, r.y + r.height * 0.88, { steps: 10 })
    await page.mouse.up()
    await expect(page.getByText('Steps · 1')).toBeVisible()
    await page.getByText('Finish editing').click()
    await picker(app, [photo])
    await ui('pick').click()
    await ui('rights').check()
    await ui('title').fill('50대에 새롭게 준비할 수 있는 기술직 TOP 10')
    await ui('Design').click()
    await ui('layout').click()
    await ui('generate').click()
    await expect(ui('row').filter({ hasText: 'Shorts_Ranking.mp4' })).toHaveCount(0)
    await expect(ui('variant')).toHaveCount(4)
    await ui('Style').click()
    await ui('text').fill('50대의 도전')
    await ui('textStyle').selectOption('Extrude')
    await ui('arrow').click()
    await page.keyboard.press('Control+z')
    await page.keyboard.press('Control+y')
    await ui('variant').nth(2).click()
    await ui('row').filter({ hasText: 'Headline' }).first().click()
    await expect(ui('text')).not.toHaveValue('50대의 도전')
    await ui('compare').click()
    await expect(page.locator('.th-compare img')).toHaveCount(3)
    await page.screenshot({ path: join(shots, 'Compare.png') })
    await page.locator('.th-compare button').first().click()
    await ui('mode').selectOption('Mobile')
    await ui('Review').click()
    await page.waitForTimeout(650)
    await page.screenshot({ path: join(shots, 'Mobile.png') })
    await picker(app, [root])
    await ui('save').click()
    await expect(ui('status')).toContainText('Thumbnail_Project.json', { timeout: 20000 })
    const file = join(root, 'Thumbnail_Project.json')
    const saved = JSON.parse(await readFile(file, 'utf8'))
    expect(saved.rasterAssets).toHaveLength(2)
    await picker(app, [file])
    await ui('open').click()
    await expect(ui('variant')).toHaveCount(4)
    await ui('row').filter({ hasText: 'Headline' }).first().click()
    await ui('Style').click()
    await expect(ui('text')).toHaveValue('50대의 도전')
    await ui('text').fill('50대 기술직')
    await ui('output').click()
    await picker(app, [root])
    for (const format of ['png', 'jpeg']) {
      await ui('format').selectOption(format)
      await ui('export').click()
      await expect
        .poll(async () => (await readdir(root)).filter((x) => x.startsWith('Thumbnail_Production_')).length, {
          timeout: 30000
        })
        .toBe(format === 'png' ? 1 : 2)
      await expect(page.locator('.th-busy')).toHaveCount(0, { timeout: 30000 })
      await expect(ui('error')).toBeEmpty()
    }
    const files = (await readdir(root, { recursive: true })).filter(
      (x) => x.includes('01_Final') && /\.(png|jpg)$/.test(x)
    )
    expect(files).toHaveLength(2)
    for (const f of files) {
      expect(imageSize(await readFile(join(root, f))).width).toBe(1920)
    }
    await picker(
      app,
      files.map((f) => join(root, f))
    )
    await ui('Source').click()
    await ui('pick').click()
    await expect(page.locator('.th-tiles img')).toHaveCount(4)
    expect(await readFile(path)).toEqual(original)
    expect(errors).toEqual([])
  } catch (e) {
    console.log(errors, (await page.locator('body').innerText()).slice(-1200))
    await page.screenshot({ path: join(shots, 'Failure.png') })
    throw e
  } finally {
    await quit(app)
  }
})
test('Korean home, templates and brand', async ({}, info) => {
  test.setTimeout(100000)
  const { app, page, errors } = await launch(info.outputPath('한국어'))
  try {
    await mkdir(shots, { recursive: true })
    test.skip(!existsSync(photo), 'Local image fixture')
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.locator('nav').getByRole('button', { name: 'Home' }).click()
    await page.keyboard.press('Control+,')
    await page.getByRole('dialog').getByLabel('Language').selectOption('ko')
    await page.keyboard.press('Escape')
    await page.getByTestId('home-thumbnail').click()
    await picker(app, [photo])
    await page.getByTestId('th-pick').click()
    await page.getByTestId('th-title').fill('산업안전기사 기계안전 핵심 개념 정리')
    await page.getByTestId('th-Templates').click()
    await page.getByRole('button', { name: /43 핵심 개념/ }).click()
    await page.getByTestId('th-row').filter({ hasText: '산업안전' }).first().click()
    await page.getByTestId('th-art').locator('img').waitFor()
    await page.waitForTimeout(850)
    await page.screenshot({ path: join(shots, 'Korean.png') })
    await page.getByTestId('th-Brand').click()
    await page.getByTestId('th-close').click()
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})

test('verified Creator 47 completion opens reviewable thumbnails', async ({}, info) => {
  test.setTimeout(180000)
  const root = info.outputPath('Receipt')
  const folder = resolve(
    '.tools/ui47b/creator-Generate-Video-·-offline-MP4-and-editable-sequence/한글 제작 공간/production47'
  )
  test.skip(!existsSync(folder), 'Local Creator 47 fixture')
  await cp(folder, join(root, 'production47'), { recursive: true })
  const { app, page, errors } = await launch(root)
  try {
    await page.setViewportSize({ width: 1512, height: 950 })
    await page.keyboard.press('Control+Alt+Shift+v')
    page.on('response', (r) => {
      if (r.status() >= 400) console.log(r.status(), r.url().split('?')[0])
    })
    await page.getByTestId('oc-Queue').click()
    await page.getByTestId('oc-job').first().getByRole('button', { name: 'Review' }).click()
    await page.getByTestId('oc-thumbnail').click()
    await expect(page.getByTestId('th-variant')).toHaveCount(3, { timeout: 95000 })
    await expect(page.getByTestId('th-error')).toBeEmpty()
    await expect(page.getByTestId('th-art').locator('img')).toBeVisible()
    await page.screenshot({ path: join(shots, 'Creator.png') })
    expect(errors).toEqual([])
  } catch (e) {
    console.log(errors, (await page.locator('body').innerText()).slice(-760))
    throw e
  } finally {
    await quit(app)
  }
})

test('recover autosaved title after closing the window without saving', async ({}, info) => {
  test.setTimeout(140000)
  const dir = info.outputPath('Recovery'),
    a = await launch(dir)
  try {
    await a.page.keyboard.press('Control+Alt+Shift+t')
    await a.page.getByTestId('th-addtext').click()
    await a.page.getByTestId('th-text').fill('복구 제목 · BARA')
    await expect
      .poll(
        async () => {
          try {
            return (await readFile(join(dir, 'ThumbnailStudio', 'Recovery.json'), 'utf8')).includes(
              '복구 제목'
            )
          } catch {
            return false
          }
        },
        { timeout: 25000 }
      )
      .toBe(true)
  } finally {
    await quit(a.app)
  }
  const b = await launch(dir)
  try {
    await b.page.keyboard.press('Control+Alt+Shift+t')
    await b.page.getByTestId('th').getByRole('button', { name: 'Recover', exact: true }).click()
    await b.page.getByTestId('th-row').first().click()
    await expect(b.page.getByTestId('th-text')).toHaveValue('복구 제목 · BARA')
    expect(b.errors).toEqual([])
  } finally {
    await quit(b.app)
  }
})
