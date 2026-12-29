import { test, expect } from '@playwright/test'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { mkdir, copyFile, readdir, writeFile, stat } from 'node:fs/promises'
import { launch } from './helpers'
import { drag, lane } from './pointer'
import { quit, picker } from './studio'
const out = resolve('verification/library'),
  base = resolve('.tools/library-metrics')
for (const size of [100, 1000, 10000])
  test('virtualized sound catalog ' + size, async ({}, info) => {
    test.setTimeout(120000)
    test.skip(!existsSync(base))
    const sources = []
    for (const dir of await readdir(base)) {
      const path = join(base, dir, String(size), 'library-v1.json')
      if (dir.startsWith('profile-') && existsSync(path))
        sources.push({ path, time: (await stat(path)).mtimeMs })
    }
    test.skip(!sources.length)
    const profile = info.outputPath('profile'),
      dir = join(profile, 'AudioLibrary')
    await mkdir(dir, { recursive: true })
    await mkdir(out, { recursive: true })
    await copyFile(sources.sort((a, b) => b.time - a.time)[0].path, join(dir, 'library-v1.json'))
    const { app, page: p, errors } = await launch(profile)
    const panel = p.getByTestId('sounds'),
      rows = panel.locator('.sl-item'),
      search = p.getByTestId('sl-search')
    const metrics = () =>
      app.evaluate(({ app }) =>
        app
          .getAppMetrics()
          .map((m) => ({ type: m.type, KiB: m.memory.workingSetSize, cpu: m.cpu.percentCPUUsage }))
      )
    try {
      await p.setViewportSize({ width: 1600, height: 950 })
      await p.keyboard.press('Control+Shift+a')
      await p.getByTestId('open-sounds').waitFor()
      const before = await metrics()
      const now = performance.now()
      await p.keyboard.press('Alt+l')
      await expect(rows.first()).toBeVisible({ timeout: 40000 })
      const ready = performance.now() - now,
        after = await metrics(),
        mounted = await rows.count()
      expect(mounted).toBeLessThan(35)
      await expect(panel).toContainText('Results ' + size + ' / Library ' + size)
      const t = performance.now()
      await search.fill('시그널 ' + (size - 1) + '.wav')
      await expect(rows).toHaveCount(1, { timeout: 20000 })
      const filtered = performance.now() - t
      await search.fill('공장')
      await expect(panel).toContainText('Results ' + size + ' / Library ' + size)
      await rows.first().click()
      await expect(panel.locator('.sl-scrub .sl-wave')).toBeVisible({ timeout: 18000 })
      await p.screenshot({ path: join(out, 'scale' + size + '.png') })
      if (size === 100) {
        await drag(p, rows.first(), 'A2', 20, '', true)
        await p.getByTestId('sl-apply').click()
        await expect(p.getByTestId('sl-apply')).toHaveCount(0)
        await expect(lane(p, 'A2')).toHaveAttribute('data-frame', '20')
        await p.screenshot({ path: join(out, 'dropped.png') })
      }
      await writeFile(
        join(out, 'ui-' + size + '.json'),
        JSON.stringify({ size, mounted, ready, filtered, before, after, errors })
      )
      expect(errors).toEqual([])
    } catch (err) {
      await p.screenshot({ path: join(out, 'scaleError' + size + '.png') })
      console.log('SCALE', errors, await panel.locator('.sl-status').allTextContents())
      throw err
    } finally {
      await quit(app)
    }
  })
test('folder watcher, metadata collection and source relink', async ({}, info) => {
  test.setTimeout(120000)
  const dir = info.outputPath('개인 폴더'),
    profile = info.outputPath('profile')
  await mkdir(dir, { recursive: true })
  const src = resolve('tests/fixtures/tone.wav')
  await copyFile(src, join(dir, '시작.wav'))
  const { app, page: p, errors } = await launch(profile)
  const panel = p.getByTestId('sounds'),
    id = (s: string) => p.getByTestId('sl-' + s)
  try {
    await p.setViewportSize({ width: 1600, height: 950 })
    await p.keyboard.press('Control+Shift+a')
    await p.getByTestId('open-sounds').click()
    await picker(app, [dir])
    await id('Import').click()
    await panel.getByLabel('Type', { exact: true }).selectOption('Sound Effects')
    await panel.getByLabel('Watch registered folder').check()
    await id('register').click()
    await expect(panel).toContainText('Added 1')
    await copyFile(resolve('tests/fixtures/tone.mp3'), join(dir, '추가.mp3'))
    await expect(panel.locator('.sl-list')).toContainText('추가.mp3', { timeout: 15000 })
    await p.screenshot({ path: join(out, 'folders.png') })
    await panel.getByText('Unregister', { exact: true }).click()
    await expect(panel.getByText('Unregister', { exact: true })).toHaveCount(0)
    await panel.locator('.sl-item').filter({ hasText: '시작.wav' }).click()
    await id('Info').click()
    await picker(app, [src])
    await panel.getByRole('button', { name: 'Relink' }).click()
    await expect(panel.locator('.sl-list')).toContainText('tone.wav')
    await id('Sets').click()
    await panel.getByPlaceholder('Collection name').fill('재사용')
    await panel.getByRole('button', { name: /New ·/ }).click()
    await expect(panel.locator('nav')).toContainText('재사용')
    const json = info.outputPath('collection.json')
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath })
    }, json)
    await panel.getByText('Export JSON').click()
    await expect.poll(() => existsSync(json)).toBe(true)
    await picker(app, [json])
    await panel.getByText('Import JSON').click()
    await expect(panel).toContainText('Unmatched 0')
    await expect(panel.locator('nav').getByText('재사용')).toHaveCount(2)
    await id('Plan').click()
    await panel.getByLabel('Range', { exact: true }).selectOption('Custom')
    await panel
      .locator('summary')
      .filter({ hasText: /^Sound effects$/ })
      .click()
    await panel.getByLabel('Density', { exact: true }).fill('1')
    await panel.getByLabel('Density', { exact: true }).press('Enter')
    await id('auto-Effects').click()
    await expect(id('apply')).toBeVisible({ timeout: 20000 })
    await id('apply').click()
    await expect(lane(p, 'A3')).toHaveCount(1)
    await id('Rights').click()
    await expect(panel.locator('article')).toContainText('Unknown')
    const credits = info.outputPath('public.csv')
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath })
    }, credits)
    await id('public').click()
    await expect.poll(() => existsSync(credits)).toBe(true)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
