import { test, expect } from '@playwright/test'
import { readFile, copyFile, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { launch } from './helpers'
import { picker, quit } from './studio'
import { active } from '../../src/shared/project'
import { sample } from '../fixtures/imageGen'
import { inspectMedia } from '../../src/main/media/analysis'
import { encode, decode, rebase } from '../../src/main/services/files'
test('Stock · actual local search, preview, review, link, overlay and history', async ({}, info) => {
  test.setTimeout(330000)
  const root = info.outputPath('profile'),
    file = join(root, 'StockUI.barastudio'),
    dir = join(root, 'Media')
  await mkdir(dir, { recursive: true })
  const { p } = sample()
  p.name = 'BARA stock test'
  p.ai!.storyboard!.scenes[0].shots[0].visual = 'Real Video'
  for (const name of ['Motion1.mp4', 'Field2.png']) {
    const dest = join(dir, name)
    await copyFile('test-output/Production_Demo_03M/Media/' + name, dest)
    const asset = await inspectMedia(dest)
    asset.tags = ['책상', 'open book']
    p.mediaAssets.push(asset)
  }
  await writeFile(file, encode(rebase(p, file)))
  const load = async () => decode(await readFile(file, 'utf8'))
  const { app, page, errors } = await launch(root)
  const st = (k: string) => page.getByTestId('st-' + k)
  try {
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    await page.setViewportSize({ width: 1560, height: 960 })
    await picker(app, [file])
    await page.keyboard.press('Control+o')
    await expect(page.getByText(p.name, { exact: true }).first()).toBeVisible()
    await page.keyboard.press('Control+Alt+o')
    await expect(st('query')).toBeVisible({ timeout: 60000 })
    for (const k of ['Services', 'Coverage', 'Credits', 'Downloads', 'Collections', 'History', 'Matches'])
      await st(k).click()
    await st('build').click()
    await st('Search').click()
    await st('query').fill('책상')
    await st('find').click()
    await expect(st('card')).toHaveCount(2)
    await st('card').filter({ hasText: 'Motion1' }).click()
    await expect
      .poll(() => st('video').evaluate((v) => (v as HTMLVideoElement).videoWidth))
      .toBeGreaterThan(100)
    await st('video').evaluate((v) => (v as HTMLVideoElement).play())
    await expect
      .poll(() => st('video').evaluate((v) => (v as HTMLVideoElement).currentTime))
      .toBeGreaterThan(0.1)
    await page.screenshot({ path: 'verification/ai/Stock39.png' })
    await st('decision').selectOption('Confirmed for Intended Use')
    await st('review').click()
    await st('link').click()
    await st('plan').click()
    await st('apply').click()
    const clips = async () => active(await load()).tracks.flatMap((t) => t.clips).length
    await page.keyboard.press('Control+s')
    await expect.poll(clips, { timeout: 30000 }).toBe(1)
    await st('Credits').click()
    await expect(page.getByText('Timeline sources · 1')).toBeVisible()
    await page.keyboard.press('Control+z')
    await expect(page.getByText('Timeline sources · 0')).toBeVisible()
    await page.keyboard.press('Control+s')
    await expect.poll(clips).toBe(0)
    await page.keyboard.press('Control+y')
    await expect(page.getByText('Timeline sources · 1')).toBeVisible()
    await page.keyboard.press('Control+s')
    await expect.poll(clips).toBe(1)
    await page.keyboard.press('Control+,')
    await page.getByRole('dialog').getByLabel('Language').selectOption('ko')
    await page.keyboard.press('Escape')
    await expect(st('Search')).toContainText('검색')
    await page.screenshot({ path: 'verification/ai/Stock39-ko.png' })
    expect((await load()).ai?.stock?.links[0].media).toBe(p.mediaAssets[0].id)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
  const next = await launch(root)
  try {
    await picker(next.app, [file])
    await next.page.keyboard.press('Control+o')
    await expect(next.page.getByText(p.name, { exact: true }).first()).toBeVisible()
    await next.page.keyboard.press('Control+Alt+o')
    await next.page.getByTestId('st-Credits').click({ timeout: 60000 })
    await expect(next.page.locator('.st-panel')).toContainText('Motion1.mp4')
    expect(next.errors).toEqual([])
  } finally {
    await quit(next.app)
  }
})
