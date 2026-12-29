import { test, expect } from '@playwright/test'
import { resolve, join } from 'node:path'
import { existsSync } from 'node:fs'
import { readFile, mkdir } from 'node:fs/promises'
import { active } from '../../src/shared/project'
import { decode } from '../../src/main/services/files'
import { compareOutput } from './compareOutput'
import { launch } from './helpers'
import { quit, picker } from './studio'
test('Review Auto Sync, compare actual export, cancel, apply, undo and redo', async ({}, info) => {
  test.setTimeout(420000)
  const id = 'BARA_AUTO_SYNC_PRODUCTION_DEMO',
    dir = resolve('test-output', id),
    file = join(dir, id + '.barastudio'),
    movie = join(dir, 'Exports', id + '.mp4'),
    out = resolve('verification/sync')
  test.skip(!existsSync(movie), 'Real sync output required')
  await mkdir(out, { recursive: true })
  const before = await readFile(file, 'utf8'),
    s = active(decode(before))
  const { page: p, app, errors } = await launch(info.outputPath('session'))
  try {
    await picker(app, [file])
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    await p.setViewportSize({ width: 1680, height: 1000 })
    await p.keyboard.press('Control+o')
    const el = (key: string) => p.getByTestId(key)
    await expect(el('duration')).toContainText('00:03:00', { timeout: 60000 })
    await p.locator('#timeline').focus()
    await p.keyboard.press('Control+Shift+y')
    await expect(el('sync')).toBeVisible()
    await el('sy-analyze').click()
    await expect(el('sy-tab-0')).toContainText('7', { timeout: 30000 })
    await p.screenshot({ path: join(out, 'Scenes.png') })
    await el('sy-plan').click()
    await expect(el('sy-apply')).toBeEnabled({ timeout: 30000 })
    await p.screenshot({ path: join(out, 'Plan.png') })
    await el('sy-view-2').click()
    await expect(p.locator('.sy-compare canvas')).toBeVisible()
    await el('sy-view-1').click()
    if (!process.env.BARA_UI_FAST) {
      const frames = [
        ...new Set([
          ...s.sync!.scenes.flatMap((a) => [
            a.start,
            a.start + 10,
            Math.floor((a.start + a.end) / 2),
            a.end - 1
          ]),
          ...s.tracks
            .find((t) => t.id === 'V1')!
            .clips.filter((c) => c.type === 'video')
            .flatMap((c) => [c.startFrame + 20, c.startFrame + 90]),
          ...s
            .captions!.tracks[0].cues.filter((_, i) => i % 4 === 0)
            .flatMap((c) => [c.startFrame, c.endFrame - 1])
        ])
      ].sort((a, b) => a - b)
      await compareOutput(p, movie, frames, join(out, 'comparison.json'))
    }
    await p.locator('.sy-settings summary').filter({ hasText: 'Music, beats & effects' }).click()
    await el('sy-music').click()
    await expect(p.locator('.sy-settings')).toContainText('Confidence', { timeout: 120000 })
    await p.screenshot({ path: join(out, 'Music.png') })
    await el('sy-cancel').click()
    await expect(el('sy-apply')).toBeDisabled()
    await el('sy-analyze').click()
    await el('sy-tab-0').click()
    await p.locator('.sy-list input').first().check()
    await p.getByLabel('Scope', { exact: true }).selectOption('selected')
    await p.getByPlaceholder('Title', { exact: true }).fill('Sync test')
    await el('sy-plan').click()
    await expect(el('sy-apply')).toBeEnabled({ timeout: 30000 })
    await el('sy-apply').click()
    const title = p.getByPlaceholder('Title', { exact: true })
    async function check(name: string) {
      await el('sy-analyze').click()
      await expect(title).toHaveValue(name, { timeout: 30000 })
      await p.locator('#subtitle-timeline').focus()
    }
    await check('Sync test')
    await p.keyboard.press('Control+z')
    await check('산업 기술')
    await p.keyboard.press('Control+y')
    await check('Sync test')
    await p.keyboard.press('Control+z')
    await p.keyboard.press('Control+,')
    await p.getByRole('dialog').getByLabel('Language').selectOption('ko')
    await p.keyboard.press('Escape')
    await p.setViewportSize({ width: 1380, height: 920 })
    await expect(el('sy-analyze')).toContainText('분석')
    await el('sy-plan').click()
    await expect(el('sy-apply')).toBeEnabled({ timeout: 30000 })
    await el('sy-tab-2').click()
    await p.screenshot({ path: join(out, 'Korean.png') })
    expect(errors).toEqual([])
  } catch (e) {
    console.log(errors, (await p.locator('body').innerText()).slice(-1250))
    await p.screenshot({ path: join(out, 'Failure.png') })
    throw e
  } finally {
    await quit(app)
  }
  expect(await readFile(file, 'utf8')).toBe(before)
})
