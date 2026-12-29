import { evidencePath } from './evidence'
import { test, expect, type Page } from '@playwright/test'
import { resolve, join } from 'node:path'
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { launch } from './helpers'
import { setup, quit, picker } from './studio'
const sample = resolve('test-output/BARA_STUDIO_FIRST_RENDER'),
  ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const shoot = (p: Page, name: string) =>
  p.screenshot({ path: evidencePath('verification/render/') + name + '.png' })
const seek = async (p: Page, n: number) => {
  const panel = p.locator('#program-monitor')
  await panel.getByRole('button', { name: 'Current Timecode' }).click()
  await panel
    .getByRole('textbox')
    .fill('00:00:' + String(Math.floor(n / 30)).padStart(2, '0') + ':' + String(n % 30).padStart(2, '0'))
  await p.keyboard.press('Enter')
  await p.locator('#timeline').focus()
}
test('Edit, save, reopen, queue, validate and import a real sequence', async ({}, info) => {
  test.setTimeout(135000)
  const root = info.outputPath('render'),
    files = ['Wave.mp4', 'Narration Test.wav'].map((f) => join(sample, 'Media', f))
  test.skip(!existsSync(files[0]) || !existsSync(ff), 'First render fixtures required')
  const original = await readFile(files[0])
  const { app, page: p, path, button, errors } = await setup(root, '첫 출력 Test', files)
  const press = (k: string) => p.keyboard.press(k)
  try {
    for (const f of ['Wave.mp4', 'Narration Test.wav']) {
      await seek(p, 0)
      await button(f).click({ button: 'right' })
      await button('Add at Playhead').click()
    }
    await p.locator('[data-track=V1] [data-clip]').first().click()
    await seek(p, 90)
    await press('Control+k')
    const track = p.locator('[data-track=V1] [data-clip]')
    await expect(track).toHaveCount(2)
    await press('Control+z')
    await expect(track).toHaveCount(1)
    await press('Control+y')
    await expect(track).toHaveCount(2)
    await press('Control+s')
    await expect(p.getByText('Saved', { exact: true })).toBeAttached()
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
  const saved = await readFile(path)
  const { page, app: again, errors: logs, button: b } = await launch(root)
  try {
    await picker(again, [path])
    await page.keyboard.press('Control+o')
    await expect(page.locator('[data-track=V1] [data-clip]')).toHaveCount(2)
    await seek(page, 60)
    await page.keyboard.press('Control+m')
    const output = page.getByTestId('render-now')
    await expect(output).toBeEnabled({ timeout: 20000 })
    const menu = page.locator('.exportPage')
    await menu.getByText('Manage presets').click()
    await menu.getByLabel('Preset name').fill('개인용')
    await menu.getByRole('button', { name: 'Save as', exact: true }).click()
    const presets = menu.getByLabel('Preset', { exact: true })
    await expect(presets).toHaveValue('#개인용')
    await menu.getByLabel('Preset name').fill('개인용 2')
    await menu.getByRole('button', { name: 'Rename', exact: true }).click()
    await expect(presets).toHaveValue('#개인용 2')
    await menu.getByRole('button', { name: 'Duplicate', exact: true }).click()
    await expect(presets).toHaveValue('#개인용 2 · 2')
    await menu.getByRole('button', { name: 'Delete', exact: true }).click()
    await presets.selectOption('#개인용 2')
    await menu.getByText('Manage presets').click()
    await page.getByLabel('Export Range', { exact: true }).selectOption('custom')
    await page.getByLabel('In', { exact: true }).fill('00:00:01:00')
    await page.getByLabel('Out', { exact: true }).fill('00:00:05:00')
    await page.getByLabel('File name', { exact: true }).fill('한국어 4s')
    await expect(output).toBeEnabled({ timeout: 20000 })
    await shoot(page, 'range')
    await b('Add to Queue').click()
    const row = page.locator('[data-job][aria-pressed=true]')
    await expect(row).toHaveAttribute('data-status', /pending|queued/)
    await shoot(page, 'queue')
    await b('Start Queue').click()
    await expect(row).toHaveAttribute('data-status', /running|validating/)
    await shoot(page, 'progress')
    await expect(row).toHaveAttribute('data-status', /completed|failed/, { timeout: 50000 })
    if ((await row.getAttribute('data-status')) !== 'completed')
      throw Error(await page.getByRole('dialog').innerText())
    await expect(b('Report · JSON')).toBeVisible()
    await shoot(page, 'complete')
    const file = join(root, 'Exports', '한국어 4s.mp4')
    const meta = JSON.parse(
      execFileSync(
        ff.replace('ffmpeg.exe', 'ffprobe.exe'),
        ['-v', 'error', '-show_streams', '-of', 'json', file],
        { windowsHide: true }
      ).toString()
    )
    expect(meta.streams[0].nb_frames).toBe('120')
    expect(meta.streams[1].codec_name).toBe('aac')
    expect(await readFile(path)).toEqual(saved)
    await b('Add to Media Library').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Import Media' }).click()
    await expect(page.getByTestId('progress')).toContainText('Completed', { timeout: 20000 })
    await b('Close').click()
    if (await b('Cancel').isVisible()) await b('Cancel').click()
    await expect(b('한국어 4s.mp4')).toBeVisible()
    await b('한국어 4s.mp4').click()
    await page.keyboard.press('Control+z')
    await expect(b('한국어 4s.mp4')).toHaveCount(0)
    expect(existsSync(file)).toBe(true)
    expect((await readFile(files[0])).equals(original)).toBe(true)
    expect(logs).toEqual([])
  } finally {
    await quit(again)
  }
})
test('First render preview comparison, export layouts and running cancellation', async ({}, info) => {
  const slow = process.env.BARA_SLOW_UI === '1'
  test.setTimeout(slow ? 320000 : 145000)
  const project = join(sample, 'BARA_STUDIO_FIRST_RENDER.barastudio'),
    movie = join(sample, 'Exports', 'BARA_STUDIO_FIRST_RENDER.mp4')
  test.skip(!existsSync(movie) || !existsSync(ff), 'First render project required')
  const root = info.outputPath('comparison'),
    { page, app, button, errors } = await launch(root)
  const source = await readFile(project)
  try {
    await picker(app, [project])
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async (_w, opts?: Electron.MessageBoxOptions) => {
        if (opts?.buttons?.[1] !== 'Allow and Remember') throw Error('Unexpected dialog')
        return { response: 1, checkboxChecked: false }
      }
    })
    await page.setViewportSize({ width: 1920, height: 1080 })
    await page.keyboard.press('Control+o')
    await expect(page.getByTestId('duration')).toContainText('00:01:00:00', { timeout: 10000 })
    const monitor = page.locator('#program-monitor [data-testid=canvas] canvas')
    await expect(monitor).toHaveAttribute('data-presented-frame', /\d+/, { timeout: 30000 })
    const measured = []
    for (const n of [75, 300, 525, 840, 1080, 1260, 1320, 1480, 1720]) {
      await seek(page, n)
      await expect(monitor).toHaveAttribute('data-presented-frame', String(n), { timeout: 30000 })
      if (n === 75) await shoot(page, 'frame75')
      if (n === 75)
        await expect
          .poll(
            () =>
              page.locator('[data-testid=canvas] canvas').evaluate((c: HTMLCanvasElement) => {
                const ctx = c.getContext('2d')!
                return ctx.getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 0 && v > 200)
              }),
            { timeout: 12000 }
          )
          .toBe(true)
      await page.waitForTimeout(650)
      // Media analysis can invalidate the initial draw after a seek. Capture only the requested frame.
      const canvas = page.locator('[data-testid=canvas] canvas[data-presented-frame="' + n + '"]')
      await expect(canvas).toBeVisible({ timeout: 12000 })
      const data = await canvas.evaluate((c: HTMLCanvasElement) => {
        const b = document.createElement('canvas')
        b.width = 160
        b.height = 90
        const ctx = b.getContext('2d')!
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(c, 0, 0, 160, 90)
        return Array.from(ctx.getImageData(0, 0, 160, 90).data).filter((_, i) => i % 4 !== 3)
      })
      const target = execFileSync(
        ff,
        [
          '-v',
          'error',
          '-ss',
          String(n / 30),
          '-i',
          movie,
          '-frames:v',
          '1',
          '-vf',
          'scale=160:90',
          '-pix_fmt',
          'rgb24',
          '-f',
          'rawvideo',
          '-'
        ],
        { windowsHide: true }
      )
      const mae = data.reduce((total, v, i) => total + Math.abs(v - target[i]), 0) / data.length
      measured.push({ n, mae })
      if (n === 75) await shoot(page, 'intro')
      if (n === 840) await shoot(page, 'editor')
    }
    console.log('MAE', JSON.stringify(measured))
    await writeFile(evidencePath('verification/render/comparison.json'), JSON.stringify(measured, null, 2))
    await seek(page, 840)
    await page.keyboard.press('Control+m')
    const go = page.getByTestId('render-now')
    await expect(go)
      .toBeEnabled({ timeout: slow ? 60000 : 20000 })
      .catch(async (error) => {
        console.log(
          'Preflight',
          await page.locator('.exportPage .ready, .exportPage .warn').allTextContents()
        )
        throw error
      })
    await picker(app, [root])
    await page.locator('.exportPage').getByRole('button', { name: 'Browse…' }).click()
    await expect(page.locator('.dest')).toContainText('comparison')
    await button('Exports').click()
    await page.getByLabel('Recent folders').selectOption('0')
    await expect(page.locator('.dest')).toContainText('comparison')
    for (const [width, height] of [
      [1366, 768],
      [1600, 900],
      [1920, 1080],
      [2560, 1440],
      [3840, 2160]
    ]) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(300)
      await expect(go).toBeInViewport()
      await shoot(page, 'export-' + width)
    }
    await page.setViewportSize({ width: 1600, height: 900 })
    await page.getByLabel('Preset', { exact: true }).selectOption('YouTube Shorts')
    await button('Advanced').click()
    await page.waitForTimeout(350)
    await shoot(page, 'vertical')
    await page.getByLabel('Video encoder', { exact: true }).scrollIntoViewIfNeeded()
    await shoot(page, 'encoder')
    await button('Audio only').click()
    await page.getByLabel('Audio source', { exact: true }).selectOption('each')
    await expect(go).toBeEnabled({ timeout: 12000 })
    await shoot(page, 'audio')
    await page.locator('.exportPage').getByRole('button', { name: 'Video', exact: true }).click()
    await go.click({ timeout: 14000 })
    const row = page.locator('[data-job][aria-pressed=true]')
    await expect(row).toHaveAttribute('data-status', 'running', { timeout: 14000 })
    await page.waitForTimeout(1000)
    await button('Cancel Job').click()
    await expect(row).toHaveAttribute('data-status', 'cancelled', { timeout: 10000 })
    await shoot(page, 'cancel')
    expect(await readFile(project)).toEqual(source)
    expect(errors).toEqual([])
    for (const m of measured) expect(m.mae, 'frame ' + m.n).toBeLessThan(12)
  } finally {
    await quit(app)
  }
})
