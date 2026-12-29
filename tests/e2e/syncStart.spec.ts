import { test, expect } from '@playwright/test'
import { resolve, join } from 'node:path'
import { existsSync } from 'node:fs'
import { readFile, mkdir } from 'node:fs/promises'
import { active } from '../../src/shared/project'
import { decode } from '../../src/main/services/files'
import { launch } from './helpers'
import { quit, picker } from './studio'
import { compareOutput } from './compareOutput'
test('Generate from the real unsynced project, preview against the production movie and approve in one edit', async ({}, info) => {
  test.setTimeout(480000)
  const id = 'BARA_AUTO_SYNC_PRODUCTION_DEMO',
    dir = resolve('test-output', id),
    file = join(dir, 'Before.barastudio'),
    movie = join(dir, 'Exports', id + '.mp4'),
    out = resolve('verification/sync')
  test.skip(!existsSync(file) || !existsSync(movie), 'Generated production fixture required')
  await mkdir(out, { recursive: true })
  const before = await readFile(file, 'utf8'),
    source = active(decode(before)),
    s = active(decode(await readFile(join(dir, id + '.barastudio'), 'utf8')))
  expect(source.sync).toBeUndefined()
  expect(source.tracks.find((t) => t.id === 'V1')!.clips).toHaveLength(0)
  const { page: p, app, errors } = await launch(info.outputPath('raw'))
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
    await el('sy-analyze').click()
    await expect(el('sy-tab-0')).toContainText('7', { timeout: 30000 })
    for (const [i, link] of s.sync!.config.links.entries()) {
      await p.locator('.sy-list .sy-row').nth(i).click()
      const scene = p.locator('.sy-scene')
      for (const id of link.assets) await scene.locator('select').last().selectOption(id)
      await scene.getByPlaceholder('Keyword', { exact: true }).fill(link.keyword!)
      await scene.getByPlaceholder('Title', { exact: true }).fill(link.label!)
    }
    const settings = p.locator('.sy-settings')
    await settings.locator('summary').filter({ hasText: 'Subtitle timing' }).click()
    await settings.getByLabel('Highlight words').check()
    await settings.locator('summary').filter({ hasText: 'Music, beats & effects' }).click()
    await settings
      .locator('select')
      .filter({ has: p.locator('option', { hasText: 'Calm Documentary.wav' }) })
      .nth(1)
      .selectOption(s.sync!.config.song!)
    await settings.getByLabel('Allow music loops').check()
    await settings.getByLabel('Gain · dB').fill('-21')
    await settings.getByLabel('Fade · s', { exact: true }).fill('0.35')
    await settings.getByLabel('Effects · A3').check()
    await settings.getByLabel('event', { exact: true }).selectOption('title')
    await settings
      .locator('select')
      .filter({ has: p.locator('option', { hasText: 'Digital Pop.wav' }) })
      .last()
      .selectOption(s.sync!.config.sound!)
    const review = async () => {
      await el('sy-plan').click()
      await expect(el('sy-apply')).toBeEnabled({ timeout: 30000 })
      await expect(p.locator('.sy-summary')).toContainText('Insert subtitle 32')
      await expect(p.locator('.sy-summary')).toContainText('Effect 10')
      await expect(p.locator('.sy-summary')).toContainText('Missing 0 f')
      await expect(p.locator('.sy-summary')).toContainText('Ducking 1')
    }
    await review()
    await settings.getByLabel('Preset').scrollIntoViewIfNeeded()
    await p.locator('.sy-list .sy-row').first().click()
    await expect(p.locator('#program-monitor [data-testid=canvas] canvas')).toHaveAttribute(
      'data-presented-frame',
      '0',
      { timeout: 20000 }
    )
    await p.screenshot({ path: join(out, 'InitialPlan.png') })
    await el('sy-view-2').click()
    await expect(p.locator('.sy-compare canvas')).toBeVisible()
    await p.screenshot({ path: join(out, 'Comparison.png') })
    await el('sy-view-1').click()
    const frames = s.sync!.scenes.flatMap((a) => [a.start + 30, a.end - 4])
    await compareOutput(p, movie, frames, join(out, 'initial.json'))
    const applied = p.locator('.sy-head').filter({ hasText: 'Applied' })
    const stale = p.locator('.sy .asr-bar').filter({ hasText: 'Project or media changed' })
    await el('sy-apply').click()
    await expect(applied.or(stale)).toBeVisible({ timeout: 30000 })
    if (await stale.isVisible()) {
      // Background media probes finished during the first preview. Verify the
      // rejected plan did not commit, review the replacement, then approve again.
      await expect(applied).toHaveCount(0)
      await expect(el('sy-apply')).toBeDisabled()
      console.log('Refreshing plan after media analysis')
      await review()
      await compareOutput(p, movie, frames, join(out, 'initial.json'))
      await el('sy-apply').click()
    }
    await expect(applied).toBeVisible({ timeout: 30000 })
    await p.locator('#subtitle-timeline').focus()
    await p.keyboard.press('Control+z')
    await expect(p.locator('.sy-head').filter({ hasText: 'Applied' })).toHaveCount(0)
    await p.keyboard.press('Control+y')
    await expect(p.locator('.sy-head').filter({ hasText: 'Applied' })).toBeVisible()
    expect(errors).toEqual([])
  } catch (e) {
    console.log(errors, (await p.locator('body').innerText()).slice(-1500))
    await p.screenshot({ path: join(out, 'InitialError.png') })
    throw e
  } finally {
    await quit(app)
  }
  expect(await readFile(file, 'utf8')).toBe(before)
})
