import { test, expect } from '@playwright/test'
import { join, resolve } from 'node:path'
import { mkdir, readFile, writeFile, copyFile, cp } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { launch } from './helpers'
import { picker, quit } from './studio'
import { active, type Project } from '../../src/shared/project'
const out = resolve('verification/library'),
  bank = resolve('test-output/BARA_SOUND_BANK')
test('library import, audition, synthesis and placement', async ({}, info) => {
  test.setTimeout(200000)
  test.skip(!existsSync(bank))
  await mkdir(out, { recursive: true })
  const { app, page: p, errors } = await launch(info.outputPath('profile'))
  const shot = (name: string) => p.screenshot({ path: join(out, name + '.png') })
  const press = (v: string) => p.keyboard.press(v),
    id = (v: string) => p.getByTestId('sl-' + v),
    panel = p.getByTestId('sounds')
  try {
    await p.setViewportSize({ width: 1600, height: 960 })
    await press('Control+Shift+a')
    await p.getByTestId('open-sounds').click()
    await expect(panel).toBeVisible()
    await picker(app, [join(bank, 'Music')])
    await id('Import').click()
    await panel.getByLabel('Type', { exact: true }).selectOption('Music')
    await id('register').click()
    await expect(panel).toContainText('Added 10', { timeout: 30000 })
    await panel.getByText('Rescan', { exact: true }).click()
    await expect(panel).toContainText('duplicates 10', { timeout: 15000 })
    await id('search').fill('차분한 피아노')
    await expect(panel.locator('.sl-list')).toContainText('Piano')
    await panel.locator('.sl-list .sl-item').filter({ hasText: 'Minimal Piano' }).first().click()
    await id('Info').click()
    await id('analysis').click()
    await expect(panel.locator('.sl-scrub .sl-wave')).toBeVisible({ timeout: 30000 })
    const watchPlayback = () =>
      id('play').evaluate((button) => {
        delete button.dataset.firstMove
        button.addEventListener(
          'click',
          () => {
            const t = performance.now()
            const timer = window.setInterval(() => {
              const cursor = button.closest('footer')?.querySelector<HTMLInputElement>('.sl-seek')
              if (cursor && cursor.valueAsNumber > 0) {
                button.dataset.firstMove = String(performance.now() - t)
                window.clearInterval(timer)
              }
            }, 15)
            window.setTimeout(() => window.clearInterval(timer), 12000)
          },
          { once: true }
        )
      })
    await watchPlayback()
    const t = performance.now()
    await id('play').click()
    await expect
      .poll(() => panel.locator('footer time').innerText(), { timeout: 12000 })
      .toMatch(/0:0[01]\.[1-9]/)
    const ms = performance.now() - t
    await expect(id('play')).toHaveAttribute('data-first-move', /\d+/)
    const firstMovementMs = Number(await id('play').getAttribute('data-first-move'))
    await panel.getByTitle('Stop', { exact: true }).click()
    await expect(panel.locator('.sl-seek')).toHaveValue('0')
    await watchPlayback()
    await id('play').click()
    await expect(id('play')).toHaveAttribute('data-first-move', /\d+/)
    const replayMs = Number(await id('play').getAttribute('data-first-move'))
    await press('i')
    await p.waitForTimeout(750)
    await press('o')
    await id('play').click()
    await press('f')
    await expect(panel.locator('[data-current=true] button.gold')).toBeVisible()
    await id('Beats').click()
    await expect(panel.locator('article')).toContainText('Estimated')
    await panel.getByLabel('BPM', { exact: true }).fill('72')
    await panel.getByLabel('BPM', { exact: true }).press('Enter')
    await shot('beats')
    await panel.getByRole('button', { name: 'Grid from I' }).click()
    await panel.getByRole('button', { name: 'Save beat edits' }).click()
    await expect(panel.locator('.sl-status')).toContainText('Saved')
    await id('sync').click()
    await expect(panel.locator('.sl-status')).toContainText('Applied')
    await id('search').fill('')
    await id('Info').click()
    await panel.getByLabel('Audio title').fill('Quiet Piano')
    await id('save-info').click()
    await expect(panel.locator('.sl-list')).toContainText('Quiet Piano')
    await shot('workspace')
    await id('add').click()
    await expect(id('apply')).toBeVisible({ timeout: 12000 })
    await id('apply').click()
    // The timeline already renders staged clips during the asynchronous Main-side media check.
    await expect(panel.locator('.sl-status')).toContainText('Placed 1', { timeout: 30000 })
    await expect(id('apply')).toHaveCount(0)
    await expect(p.locator('[data-clip]').first()).toBeAttached({ timeout: 12000 })
    await press('Control+z')
    await expect(p.locator('[data-clip]')).toHaveCount(0)
    await press('Control+y')
    await expect(p.locator('[data-clip]').first()).toBeAttached()
    await id('Rights').click()
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath })
    }, info.outputPath('license.csv'))
    await id('csv').click()
    await expect.poll(() => existsSync(info.outputPath('license.csv'))).toBe(true)
    await shot('license')
    await id('Make').click()
    await shot('generator')
    await id('create').click()
    await expect(panel.locator('.sl-list')).toContainText('Soft Click', { timeout: 20000 })
    await id('Sets').click()
    await panel.getByPlaceholder('Collection name').fill('테스트 모음')
    await panel.getByRole('button', { name: /^New ·/ }).click()
    await expect(panel.locator('nav')).toContainText('테스트 모음')
    await p.setViewportSize({ width: 1280, height: 720 })
    await press('Control+,')
    await p.getByLabel('Language').selectOption('ko')
    await press('Escape')
    await panel.locator('nav').getByText('전체 음원').click()
    await id('search').fill('Soft Click')
    await panel.locator('.sl-item').first().click()
    await id('Info').click()
    await shot('ko')
    await id('add').click()
    await expect(id('apply')).toBeVisible({ timeout: 12000 })
    await shot('small')
    await writeFile(join(out, 'listen.json'), JSON.stringify({ ms, firstMovementMs, replayMs, errors }))
    expect(errors).toEqual([])
  } catch (e) {
    console.log('LIBRARY', errors, await panel.locator('.sl-status').allTextContents())
    await shot('failure')
    throw e
  } finally {
    await quit(app)
  }
})
test('long sound plan and project round trip', async ({}, info) => {
  test.setTimeout(350000)
  const name = 'BARA_AUTO_SOUND_DESIGN_TEST',
    source = resolve('test-output', name, name + '.barastudio')
  test.skip(!existsSync(source))
  const data = JSON.parse(await readFile(source, 'utf8')) as { project: Project },
    s = active(data.project)
  for (const t of s.tracks) if (['A2', 'A3', 'A4'].includes(t.id)) t.clips = []
  const file = info.outputPath('Sound.barastudio')
  await mkdir(out, { recursive: true })
  await mkdir(info.outputPath(), { recursive: true })
  await cp(resolve('test-output', name, 'Media'), info.outputPath('Media'), { recursive: true })
  await writeFile(file, JSON.stringify(data))
  const { app, page: p, errors } = await launch(info.outputPath('profile'))
  const shot = (name: string) => p.screenshot({ path: join(out, name + '.png') })
  const press = (v: string) => p.keyboard.press(v),
    id = (v: string) => p.getByTestId('sl-' + v),
    panel = p.getByTestId('sounds')
  const read = async () => active((JSON.parse(await readFile(file, 'utf8')) as { project: Project }).project)
  const count = async () =>
    (await read()).tracks
      .filter((t) => ['A2', 'A3', 'A4'].includes(t.id))
      .reduce((n, t) => n + t.clips.length, 0)
  try {
    await p.setViewportSize({ width: 1920, height: 1080 })
    await picker(app, [file])
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    await press('Control+o')
    await expect(p.getByTestId('duration')).toContainText('00:15:00', { timeout: 40000 })
    await press('Control+Shift+a')
    await press('Alt+l')
    await id('Make').click()
    await panel.getByRole('button', { name: 'All 90', exact: true }).click()
    await expect(panel).toContainText('Added 90', { timeout: 125000 })
    await panel.getByLabel('View', { exact: true }).selectOption('Card')
    await shot('bank')
    await id('Plan').click()
    await expect(panel.locator('article')).toContainText('Music ranking')
    await shot('ranking')
    await panel.getByText('Ambient layers', { exact: true }).click()
    await panel.getByLabel('Random start').scrollIntoViewIfNeeded()
    await shot('layers')
    await panel.getByText('Ambient layers', { exact: true }).click()
    await id('auto-All').click()
    await expect(id('review')).toBeVisible({ timeout: 150000 })
    await id('review').click()
    await expect(id('review')).toHaveText('Pause')
    await p.waitForTimeout(3100)
    await shot('plan')
    await id('review').click()
    await id('apply').click()
    await expect(id('apply')).toHaveCount(0)
    await p.waitForTimeout(1200)
    const save = async () => {
      await press('Control+s')
      await expect(
        p
          .locator('small')
          .filter({ hasText: /^Saved$/ })
          .first()
      ).toBeVisible({ timeout: 20000 })
    }
    await save()
    await expect.poll(count, { timeout: 30000 }).toBeGreaterThan(100)
    const placed = await count()
    await press('Control+z')
    await p.waitForTimeout(1200)
    await save()
    await expect.poll(count, { timeout: 30000 }).toBe(0)
    await press('Control+y')
    await p.waitForTimeout(1200)
    await save()
    await expect.poll(count, { timeout: 30000 }).toBe(placed)
    const after = await read()
    expect(after.tracks.find((t) => t.id === 'A1')?.clips).toEqual(s.tracks.find((t) => t.id === 'A1')?.clips)
    expect(after.captions).toEqual(s.captions)
    await copyFile(file, info.outputPath('Reopen.barastudio'))
    await picker(app, [info.outputPath('Reopen.barastudio')])
    await press('Control+o')
    await expect(p.getByTestId('duration')).toContainText('00:15:00')
    await p.waitForTimeout(1800)
    await shot('reopened')
    await writeFile(
      join(out, 'roundtrip.json'),
      JSON.stringify({ placed, tracks: after.tracks.map((t) => [t.id, t.clips.length]), errors })
    )
    expect(errors).toEqual([])
  } catch (e) {
    console.log('LIBRARY', errors, await panel.locator('.sl-status').allTextContents())
    console.log('SAVE', await p.locator('dialog details, [role=dialog] details').allTextContents())
    await shot('longError')
    throw e
  } finally {
    await quit(app)
  }
})
