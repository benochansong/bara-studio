import { evidencePath } from './evidence'
import { test, expect } from '@playwright/test'
import { join, resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { setup, quit, picker } from './studio'
import { launch } from './helpers'
import { xlsx } from '../../src/main/services/sheet'
import { active } from '../../src/shared/project'
import { decode } from '../../src/main/services/files'
test('Data • sheet, recommend, animated counter, timeline, update, reopen and render', async ({}, info) => {
  test.setTimeout(550000)
  const root = info.outputPath('data'),
    shots = resolve(evidencePath('verification/data44')),
    src = resolve('test-output/Camera42/Source/Cycle.mp4')
  test.skip(!existsSync(src), 'Requires the camera media test fixture')
  await mkdir(root, { recursive: true })
  await mkdir(shots, { recursive: true })
  const csv = join(root, 'Sample.csv'),
    book = join(root, 'Sample.xlsx')
  await writeFile(csv, '직업,연봉\n직업 A,35000000\n직업 B,42000000')
  await writeFile(
    book,
    xlsx(
      JSON.stringify([
        ['직업', '연봉'],
        ['직업 A', '35000000'],
        ['직업 B', '42000000'],
        ['직업 C', '51000000'],
        ['직업 D', '63000000'],
        ['직업 E', '72000000']
      ]),
      'Data'
    )
  )
  const { page, app, errors, path } = await setup(root, 'Figures', [src])
  const ui = (key: string) => page.getByTestId('dv-' + key)
  page.on('dialog', (d) => d.accept())
  try {
    await page.setViewportSize({ width: 1560, height: 960 })
    await page.keyboard.press('Control+Alt+Shift+d')
    await expect(ui('canvas')).toBeVisible()
    for (const [i, file] of [csv, book].entries()) {
      await picker(app, [file])
      await ui('import').click()
      await expect(ui('sheet')).toBeVisible()
      if (i) await ui('sheet').selectOption('0')
      await ui('accept').click()
      await expect(ui('cell-' + (i ? 4 : 1) + '-1')).toHaveValue(i ? '72000000' : '42000000')
    }
    await ui('cell-0-1').fill('36500000')
    await ui('tab-Charts').click()
    await ui('rec-Horizontal').click()
    await ui('title').fill('직업별 연봉 비교')
    await ui('subtitle').fill('가상 자료   /   연간 세전 금액')
    await ui('unit').fill('원')
    await page.locator('.dv-right').getByRole('button', { name: 'Source', exact: true }).click()
    await ui('status').selectOption('Sample')
    await ui('tab-Motion').click()
    await ui('span').fill('75')
    await ui('sync').click()
    await ui('play').click()
    await page.waitForTimeout(500)
    await ui('play').click()
    await page.screenshot({ path: join(shots, 'Editor-en.png') })
    await ui('tab-Charts').click()
    await page.getByRole('button', { name: 'Add counter' }).click()
    await ui('title').fill('직업 A')
    await ui('unit').fill('원')
    await ui('apply').click()
    await expect(ui('message')).toContainText('Applied')
    await ui('close').click()
    await page.keyboard.press('Control+z')
    await expect(page.locator('[data-graphic]')).toHaveCount(0)
    await page.keyboard.press('Control+y')
    await expect(page.locator('[data-graphic]')).toHaveCount(1)
    await page.keyboard.press('Control+,')
    await page.getByRole('dialog').getByLabel('Language').selectOption('ko')
    await page.keyboard.press('Escape')
    await page.locator('[data-graphic]').dblclick()
    await ui('cell-0-1').fill('38000000')
    await ui('tab-Styles').click()
    await page.locator('.dv-right input[type=checkbox]').last().check()
    await page.locator('.dv-controls input[type=range]').fill('239')
    await page.waitForTimeout(350)
    await page.screenshot({ path: join(shots, 'Editor-ko.png') })
    await ui('apply').click()
    await expect(ui('message')).toContainText('적용')
    await ui('close').click()
    await page.keyboard.press('Control+s')
    await expect
      .poll(async () =>
        active(decode(await readFile(path, 'utf8')))
          .tracks.flatMap((t) => t.clips)
          .some(
            (c) => c.type === 'text' && c.text.motionGraphic?.visualization?.data.rows[0][1] === '38000000'
          )
      )
      .toBe(true)
    expect(errors).toEqual([])
  } catch (e) {
    console.log(errors)
    await page.screenshot({ path: join(shots, 'Failure.png') })
    throw e
  } finally {
    await quit(app)
  }
  const second = await launch(root)
  try {
    await picker(second.app, [path])
    await second.page.keyboard.press('Control+o')
    await expect(second.page.locator('[data-graphic]')).toBeVisible({ timeout: 40000 })
    await second.page.locator('[data-graphic]').dblclick()
    await expect(second.page.getByTestId('dv-cell-0-1')).toHaveValue('38000000')
    await second.page.getByTestId('dv-close').click()
    await second.page.keyboard.press('Control+m')
    const render = second.page.getByTestId('render-now')
    await expect(render).toBeEnabled({ timeout: 45000 })
    await render.click()
    await expect(second.page.locator('[data-job][aria-pressed=true]')).toHaveAttribute(
      'data-status',
      'completed',
      { timeout: 220000 }
    )
    expect(second.errors).toEqual([])
  } finally {
    await quit(second.app)
  }
})
