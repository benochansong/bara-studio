import { evidencePath } from './evidence'
import { test, expect } from '@playwright/test'
import { join, resolve } from 'node:path'
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises'
import { setup, quit, picker } from './studio'
import { launch } from './helpers'
import { decode } from '../../src/main/services/files'
import { active } from '../../src/shared/project'
import { xlsx } from '../../src/main/services/sheet'
import { plate } from '../fixtures/rankingArt'
test('Ranking · workbook to speech, chapters, partial change, history, reopen and export', async ({}, info) => {
  test.setTimeout(650000)
  const root = info.outputPath('ranking'),
    shots = resolve(evidencePath('verification/ranking45'))
  await Promise.all([root, shots].map((p) => mkdir(p, { recursive: true })))
  const image = join(root, '기술A.png'),
    file = join(root, 'Rank.xlsx')
  await writeFile(image, plate(1))
  await writeFile(
    file,
    xlsx(
      JSON.stringify([
        ['직업', '가상 점수', '접근성', '출처', '검증'],
        ['기술A', '31', '30', '시험', 'Sample'],
        ['기술B', '48', '42', '시험', 'Sample'],
        ['기술C', '81', '80', '시험', 'Sample']
      ]),
      'Data'
    )
  )
  const { page, app, errors, path } = await setup(root, 'Ranks', [image])
  const ui = (k: string) => page.getByTestId('rk-' + k),
    step = (n: number) => ui('step-' + n).click()
  page.on('dialog', (d) => d.accept())
  try {
    await page.setViewportSize({ width: 1560, height: 955 })
    await page.keyboard.press('Control+Alt+Shift+r')
    await ui('topic').fill('기술 분야 순위 시험')
    await ui('language').selectOption('ko')
    await step(1)
    await ui('count').fill('3')
    await step(2)
    await picker(app, [file])
    await ui('import').click()
    await ui('accept').click()
    await expect(ui('name-0')).toHaveValue('기술A')
    await step(3)
    await ui('mode').selectOption('Weighted')
    await ui('weight-0').fill('60')
    await ui('weight-1').fill('40')
    await page.screenshot({ path: join(shots, 'Criteria.png') })
    await step(5)
    await ui('duration').fill('55')
    await step(7)
    await ui('voice').selectOption('Local')
    await step(8)
    await ui('allow-image').first().check()
    await ui('start').click()
    await expect(ui('apply')).toBeEnabled({ timeout: 175000 })
    await ui('row-3').click()
    await expect(ui('script')).toHaveValue(/기술A/)
    await page.screenshot({ path: join(shots, 'Production.png') })
    await ui('title').fill('기술A 개정')
    await ui('regen-Selected').click()
    await expect(ui('apply')).toBeEnabled({ timeout: 90000 })
    await expect(ui('script')).toHaveValue(/기술A 개정/)
    await ui('apply').click()
    await expect(ui('message')).toContainText('Applied', { timeout: 40000 })
    await ui('close').click()
    await page.keyboard.press('Control+z')
    await expect(page.locator('[data-graphic]')).toHaveCount(0)
    await page.keyboard.press('Control+y')
    await expect(page.locator('[data-graphic]').first()).toBeVisible()
    await page.keyboard.press('Control+s')
    await expect
      .poll(async () => active(decode(await readFile(path, 'utf8'))).ranking?.status, { timeout: 30000 })
      .toBe('Applied')
    const seq = active(decode(await readFile(path, 'utf8')))
    expect(seq.ranking?.snapshot[2].title).toBe('기술A 개정')
    expect(seq.tracks.find((t) => t.id === 'V1')?.clips[0].camera?.direction).toBeTruthy()
    expect(seq.tracks.find((t) => t.id === 'A1')?.clips.length).toBeGreaterThan(2)
    expect(seq.captions?.tracks[0].cues.length).toBeGreaterThan(3)
    expect(
      seq.tracks.flatMap((t) => t.clips).some((c) => c.type === 'text' && c.text.motionGraphic?.visualization)
    ).toBe(true)
    expect(errors).toEqual([])
  } catch (e) {
    console.log(
      errors,
      await ui('message')
        .textContent({ timeout: 1000 })
        .catch(() => '')
    )
    await page.screenshot({ path: join(shots, 'Failure.png') })
    throw e
  } finally {
    await quit(app)
  }
  const second = await launch(root)
  try {
    const page = second.page
    await picker(second.app, [path])
    await page.keyboard.press('Control+o')
    await expect(page.locator('[data-graphic]').first()).toBeVisible({ timeout: 40000 })
    await page.keyboard.press('Control+,')
    await page.getByRole('dialog').getByLabel('Language').selectOption('ko')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+Alt+Shift+r')
    await expect(page.getByTestId('rk-preview')).toBeVisible()
    await page.screenshot({ path: join(shots, 'Review-ko.png') })
    await page.getByTestId('rk-close').click()
    await page.keyboard.press('Control+m')
    const render = page.getByTestId('render-now')
    await expect(render).toBeEnabled({ timeout: 180000 })
    await render.click()
    await expect(page.locator('[data-job][aria-pressed=true]')).toHaveAttribute('data-status', 'completed', {
      timeout: 320000
    })
    expect((await readdir(root, { recursive: true })).some((f) => f.endsWith('.mp4'))).toBe(true)
    expect(second.errors).toEqual([])
  } catch (e) {
    console.log(second.errors, (await page.locator('body').innerText()).slice(-1200))
    await page.screenshot({ path: join(shots, 'Export-error.png') })
    throw e
  } finally {
    await quit(second.app)
  }
})
