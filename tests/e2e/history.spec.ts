import { evidencePath } from './evidence'
import { test, expect, type Page } from '@playwright/test'
import { join, resolve } from 'node:path'
import { copyFile, mkdir, readFile, rename } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { decode } from '../../src/main/services/files'
import { active } from '../../src/shared/project'
import { launch } from './helpers'
import { setup, quit, picker } from './studio'
import { drag, lane, move } from './pointer'

const pic = (page: Page, n: string) =>
  page.screenshot({ path: evidencePath('verification/history/') + n + '.png' })
async function seek(page: Page, s: number) {
  const monitor = page.locator('#program-monitor')
  await monitor.getByRole('button', { name: 'Current Timecode' }).click()
  await monitor.getByRole('textbox').fill('00:00:' + String(s).padStart(2, '0') + ':00')
  await page.keyboard.press('Enter')
  await page.locator('#timeline').focus()
}
test('Undo keyboard, input priority, offline media and isolation', async ({}, info) => {
  const dir = info.outputPath('input'),
    file = join(dir, 'test.mp4')
  await mkdir(dir, { recursive: true })
  await copyFile(resolve('tests/fixtures/frames.mp4'), file)
  const { app, page, button, errors } = await setup(dir, 'Undo', [file])
  try {
    const press = (key: string) => page.keyboard.press(key)
    const bar = page.getByTestId('history-toolbar'),
      undo = bar.getByLabel('Undo', { exact: true })
    await expect(undo).toBeEnabled()
    await press('Control+z')
    await expect(page.locator('[data-asset]')).toHaveCount(0)
    await expect(undo).toBeDisabled()
    await rename(file, file + '.moved')
    await press('Control+y')
    await expect(page.locator('[data-asset]')).toHaveCount(1)
    await press('Control+Alt+h')
    const panel = page.getByTestId('history-panel')
    await expect(panel).toContainText('offline')
    await press('Control+z')
    await expect(page.locator('[data-asset]')).toHaveCount(0)
    await rename(file + '.moved', file)
    await press('Control+Shift+z')
    await expect(page.locator('[data-asset]')).toHaveCount(1)
    await page.getByPlaceholder('Search').fill('abc')
    await press('Control+z')
    await expect(undo).toBeEnabled()
    await page.getByPlaceholder('Search').fill('')
    await page.locator('#timeline').focus()
    await press('Control+Alt+h')
    await button('test.mp4').click({ button: 'right' })
    await button('Add at Playhead').click()
    await expect(lane(page, 'V1')).toHaveCount(1)
    await seek(page, 1)
    await press('Space')
    await expect(page.locator('#program-monitor video')).toHaveCount(1)
    await press('Control+z')
    await expect(page.locator('#program-monitor video')).toHaveCount(0)
    await expect(page.locator('#program-monitor audio')).toHaveCount(0)
    await expect(page.locator('[data-clip]')).toHaveCount(0)
    await press('Control+y')
    await expect(page.locator('#program-monitor video')).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Speed and Duration', exact: true }).first()).toBeVisible()
    await page.locator('#timeline').focus()
    await page.evaluate(() =>
      window.dispatchEvent(
        new KeyboardEvent('keydown', { isComposing: true, ctrlKey: true, code: 'KeyZ', key: 'z' })
      )
    )
    for (const edge of [false, true]) {
      const c = lane(page, 'V1')
      await c.scrollIntoViewIfNeeded()
      const b = (await c.boundingBox())!,
        x = b.x + (edge ? 3 : 30),
        y = b.y + 18
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + 30, y, { steps: 6 })
      await expect(page.getByTestId(edge ? 'trim-preview' : 'ghost').first()).toBeVisible()
      await press('Control+z')
      await page.mouse.up()
      await expect(c).toHaveAttribute('data-frame', '0')
      await expect(c).toHaveAttribute('data-length', '150')
      await expect(page.getByTestId('ghost')).toHaveCount(0)
    }
    await press('Control+Alt+h')
    await expect(panel.locator('[aria-current=step]')).toHaveAttribute('data-index', '2')
    await button('History Settings').click()
    await page.getByLabel('Maximum Undo Steps').selectOption('50')
    await pic(page, 'preferences')
    await press('Escape')
    await button('Clear History').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Clear History' }).click()
    await expect(undo).toBeDisabled()
    await expect(page.locator('header')).toContainText('Unsaved changes')
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
test('BARA History Management Test', async ({}, info) => {
  test.setTimeout(120000)
  const doc = resolve('.tools/documentary')
  test.skip(!existsSync(doc), 'Generate documentary media first')
  const dir = info.outputPath('history'),
    files: string[] = []
  await mkdir(dir, { recursive: true })
  for (let i = 0; i < 10; i++) {
    const path = join(dir, 'Card ' + i + '.png')
    await copyFile(join(doc, 'Card ' + (i % 6) + '.png'), path)
    files.push(path)
  }
  files.push(
    ...[0, 1, 2, 3].map((i) => join(doc, 'Scene ' + i + '.mp4')),
    resolve('tests/fixtures/frames.mp4'),
    join(doc, 'Audio 0.wav'),
    join(doc, 'Audio 1.wav')
  )
  const name = 'BARA History Management Test'
  const { app, page, button, path, errors } = await setup(dir, name, files)
  const press = (k: string) => page.keyboard.press(k)
  const dialog = page.getByRole('dialog')
  const input = page.getByPlaceholder('Search')
  const locate = async (n: string) => {
    await input.fill(n)
    const a = page.getByTestId('library').getByRole('button', { name: n, exact: true })
    await a.waitFor()
    return a
  }
  const apply = () => dialog.getByRole('button', { name: 'Apply', exact: true }).click()
  const panel = page.getByTestId('history-panel')
  const v = lane(page, 'V1')
  const save = async () => {
    await page.locator('#timeline').focus()
    await press('Control+s')
    await expect(page.locator('header')).toContainText('Saved')
  }
  try {
    await drag(page, await locate('Scene 0.mp4'), 'V1', 2)
    await drag(page, await locate('Scene 1.mp4'), 'V1', 600)
    await drag(page, await locate('Audio 0.wav'), 'A1', 2)
    await drag(page, await locate('Audio 1.wav'), 'A2', 2)
    await input.fill('Card')
    const cards = page.locator('[data-asset]')
    await expect(cards).toHaveCount(10)
    await cards.first().click()
    for (let i = 1; i < 10; i++) await cards.nth(i).click({ modifiers: ['Control'] })
    await expect(page.getByTestId('library')).toContainText('10 Selected')
    await drag(page, cards.first(), 'V2', 2)
    await pic(page, 'batch')
    await apply()
    await expect(lane(page, 'V2')).toHaveCount(10)
    await input.fill('')
    await button('Zoom to Fit').click()
    await save()
    await press('Control+Alt+h')
    await expect(panel.locator('[data-saved=true]')).toHaveAttribute('data-index', '6')
    await pic(page, 'saved')
    await v.first().click()
    await seek(page, 6)
    await press('Control+k')
    await expect(v).toHaveCount(3)
    await v.nth(1).click()
    await press('Delete')
    if (await dialog.isVisible()) await apply()
    await expect(v).toHaveCount(2)
    await lane(page, 'V2').nth(1).click()
    await press('Shift+Delete')
    await apply()
    await expect(dialog).toHaveCount(0)
    await move(page, 'V1', 'V1', 210, '')
    await move(page, 'V2', 'V3', 20, '')
    const slider = page.getByLabel('Volume A2', { exact: true })
    await slider.scrollIntoViewIfNeeded()
    const b = (await slider.boundingBox())!
    await page.mouse.move(b.x + b.width - 10, b.y + b.height / 2)
    await page.mouse.down()
    await page.mouse.move(b.x + b.width * 0.55, b.y + b.height / 2, { steps: 24 })
    await page.mouse.up()
    const volume = await slider.inputValue()
    expect(volume).not.toBe('0')
    await press('Control+z')
    await expect(slider).toHaveValue('0')
    await press('Control+Shift+z')
    await expect(slider).toHaveValue(volume)
    await v.first().click()
    await press('Control+r')
    await dialog.getByLabel('Clip speed').selectOption('2')
    await apply()
    await expect(dialog).toHaveCount(0)
    const frame = Number(await v.first().getAttribute('data-frame'))
    await seek(page, Math.ceil(frame / 30) + 1)
    await button('Freeze Frame').click()
    await apply()
    if (await dialog.isVisible()) await apply()
    await expect(panel.locator('[aria-current=step]')).toContainText('Freeze Frame')
    await button('Create Snapshot').click()
    await dialog.getByLabel('Snapshot Name').fill('내레이션 배치 완료')
    await dialog.getByRole('button', { name: 'Create Snapshot' }).click()
    await panel.getByRole('button', { name: 'Snapshots', exact: true }).click()
    await pic(page, 'snapshots')
    await panel.getByRole('button', { name: 'History', exact: true }).click()
    await v.last().click()
    const count = await v.count()
    await press('Delete')
    if (await dialog.isVisible()) await apply()
    await expect(v).toHaveCount(count - 1)
    const latest = Number(await panel.locator('[aria-current=step]').getAttribute('data-index'))
    await pic(page, 'before-undo')
    await press('Control+z')
    await expect(v).toHaveCount(count)
    await pic(page, 'after-undo')
    await press('Control+y')
    await expect(v).toHaveCount(count - 1)
    await pic(page, 'after-redo')
    const readings = await page.evaluateHandle(() => {
      const times: number[] = []
      let start = 0
      const key = (e: KeyboardEvent) => {
        if (e.ctrlKey && ['KeyZ', 'KeyY'].includes(e.code)) start = performance.now()
      }
      window.addEventListener('keydown', key, true)
      const observer = new MutationObserver(() => {
        if (start) {
          times.push(performance.now() - start)
          start = 0
        }
      })
      observer.observe(document.querySelector('[data-track=V1]')!, { childList: true, subtree: true })
      return () => {
        window.removeEventListener('keydown', key, true)
        observer.disconnect()
        return times
      }
    })
    for (let i = 0; i < 10; i++) {
      await press('Control+z')
      await expect(v).toHaveCount(count)
      await press('Control+y')
      await expect(v).toHaveCount(count - 1)
    }
    const samples = await readings.evaluate((fn) => fn())
    expect(samples).toHaveLength(20)
    console.info('HISTORY_UI', JSON.stringify(samples))
    const list = page.getByTestId('history-list')
    await list.locator('[data-saved=true]').click()
    await expect(page.locator('header')).toContainText('Saved')
    await expect(v).toHaveCount(2)
    await expect(lane(page, 'V2')).toHaveCount(10)
    await pic(page, 'multi')
    await list.focus()
    await press('End')
    await press('Enter')
    await expect(list.locator('[aria-current=step]')).toHaveAttribute('data-index', String(latest))
    await button('Snapshots').click()
    await button('Restore Snapshot').click()
    await pic(page, 'restore')
    await dialog.getByRole('button', { name: 'Restore Snapshot' }).click()
    await expect(v).toHaveCount(count)
    await press('Control+z')
    await expect(v).toHaveCount(count - 1)
    await panel.getByRole('button', { name: 'History', exact: true }).click()
    await press('Control+z')
    await press('Control+z')
    await v.first().click()
    await press('Shift+e')
    await expect(page.getByTestId('history-toolbar').getByLabel('Redo')).toBeDisabled()
    await save()
    for (const [width, height] of [
      [1366, 768],
      [1600, 900],
      [1920, 1080],
      [2560, 1440],
      [3840, 2160]
    ]) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(130)
      await expect(panel).toBeVisible()
      await expect(page.getByTestId('history-toolbar')).toBeVisible()
      expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
      await pic(page, 'panel-' + width)
    }
    await page.setViewportSize({ width: 1600, height: 900 })
    await press('Control+,')
    await page.getByLabel('Language').selectOption('ko')
    await press('Escape')
    await expect(panel).toContainText('편집 기록')
    await pic(page, 'korean')
    await press('Control+,')
    await page
      .locator('select')
      .filter({ has: page.locator('option[value="ko"]') })
      .first()
      .selectOption('en')
    await press('Escape')
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
  const reopened = await launch(dir)
  try {
    await picker(reopened.app, [path])
    await reopened.page.keyboard.press('Control+o')
    await expect(reopened.page.locator('header')).toContainText(name)
    const p = decode(await readFile(path, 'utf8'))
    expect(p.mediaAssets).toHaveLength(17)
    await expect(reopened.page.locator('[data-clip]')).toHaveCount(
      active(p).tracks.flatMap((t) => t.clips).length
    )
    await expect(reopened.button('Undo')).toBeDisabled()
    expect(reopened.errors).toEqual([])
  } finally {
    await quit(reopened.app)
  }
})
