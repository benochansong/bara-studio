import { evidencePath } from './evidence'
import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { launch } from './helpers'
import { setup, quit, picker } from './studio'
test('BARA Media Processing • real engine, conversion, import, playback, proxy, cancel and restore', async ({}, info) => {
  // This scenario performs three conversions and reopens Electron. Keep each job's own deadline.
  test.setTimeout(process.env.BARA_SLOW_UI === '1' ? 480000 : 160000)
  const input = '기술직의 미래.mp4',
    file = resolve('.tools/media09', input)
  test.skip(
    !existsSync(file) || !existsSync('resources/ffmpeg/win32-x64/ffprobe.exe'),
    'Run tests/fixtures/engine.ps1 with verified binaries'
  )
  const root = info.outputPath('engine'),
    before = await readFile(file)
  const { app, page, button, errors, path } = await setup(root, 'BARA Media Processing Test', [
    file,
    resolve('.tools/media09/한국어 English.mkv')
  ])
  const dialog = page.getByRole('dialog'),
    b = (name: string) => dialog.getByRole('button', { name, exact: true }).first()
  const shoot = (s: string) => page.screenshot({ path: evidencePath('verification/engine/') + s + '.png' })
  const context = async (name: string, asset = input) => {
    await button(asset).click({ button: 'right' })
    await button(name).click()
  }
  const press = (s: string) => page.keyboard.press(s)
  const wait = async () => {
    const row = page.locator('[data-job][aria-pressed=true]')
    await expect(row).toHaveAttribute('data-status', /completed|failed/, { timeout: 60000 })
    if ((await row.getAttribute('data-status')) === 'failed') throw Error(await dialog.innerText())
  }
  const tools = async (name: string) => {
    await page.getByRole('menuitem', { name: 'Tools', exact: true }).click()
    await page.getByRole('menuitem', { name, exact: true }).click()
  }
  try {
    await tools('Media Engine')
    await expect(dialog).toContainText('Ready', { timeout: 20000 })
    await shoot('engine')
    await b('Test Hardware Support').click()
    await expect(dialog).toContainText('decode_d3d12va', { timeout: 60000 })
    await shoot('hardware')
    await press('Escape')
    await context('Analyze Media', '한국어 English.mkv')
    await expect(dialog).toContainText('Completed', { timeout: 12000 })
    await b('Audio').click()
    await shoot('stream-controls')
    await dialog.getByLabel('Audio stream', { exact: true }).selectOption('2')
    await shoot('probe')
    await press('Escape')
    await press('Control+z')
    await press('Control+y')
    await context('Convert Media')
    await picker(app, [root])
    await b('Output folder…').click()
    await dialog.getByLabel('Resolution', { exact: true }).selectOption('1280x720')
    await dialog.getByLabel('Output name').fill('BARA 720p')
    await shoot('converter')
    await b('Add to Queue').click()
    await shoot('queue')
    await b('Start Queue').click()
    await expect(page.locator('[data-job][aria-pressed=true]')).toHaveAttribute(
      'data-status',
      /running|validating|completed/
    )
    await shoot('process')
    await wait()
    await shoot('completed')
    await b('Add to Media Library').click()
    await b('Import Media').click()
    await expect(page.getByTestId('progress')).toContainText('Completed', { timeout: 16000 })
    await button('Close').click()
    const output = button('BARA 720p.mp4')
    await expect(output).toBeVisible()
    await page.locator('#timeline').focus()
    await press('Control+z')
    await expect(output).toHaveCount(0)
    expect(existsSync(resolve(root, 'BARA 720p.mp4'))).toBe(true)
    await press('Control+y')
    await expect(output).toBeVisible()
    await output.dblclick()
    const source = page.locator('#source-monitor')
    await source.focus()
    await press('Space')
    await expect
      .poll(() => source.locator('video').evaluate((v: HTMLVideoElement) => v.currentTime))
      .toBeGreaterThan(0.1)
    await press('Space')
    await context('Add at Playhead', 'BARA 720p.mp4')
    await button('Program').click()
    const program = page.locator('#program-monitor')
    await program.focus()
    await press('Space')
    await expect
      .poll(() =>
        program
          .locator('video')
          .first()
          .evaluate((v: HTMLVideoElement) => v.currentTime)
      )
      .toBeGreaterThan(0.1)
    await press('Space')
    await shoot('program')
    for (const [name, slug] of [
      ['Extract Audio', 'audio'],
      ['Extract Frame', 'frame'],
      ['Generate Thumbnail', 'thumbnail'],
      ['Create Preview Copy', 'preview'],
      ['Create Proxy', 'proxy']
    ]) {
      await context(name)
      await shoot(slug)
      if (['preview', 'proxy'].includes(slug)) {
        await b('Start Conversion').click()
        await expect(page.locator('[data-job][aria-pressed=true]')).toContainText(name)
        await wait()
        await b('Use for preview').click()
        await expect(b('Use original')).toBeVisible()
        await b('Use original').click()
        await expect(b('Use for preview')).toBeVisible()
      }
      await press('Escape')
    }
    await context('Convert Media')
    await dialog.getByLabel('Preset', { exact: true }).selectOption('uhd')
    await dialog.getByLabel('Output name').fill('Cancelled')
    await b('Start Conversion').click()
    await expect(page.locator('[data-job][aria-pressed=true]')).toHaveAttribute('data-status', 'running')
    await b('Cancel Job').click()
    await expect(page.locator('[data-job][aria-pressed=true]')).toHaveAttribute('data-status', 'cancelled', {
      timeout: 10000
    })
    expect((await readdir(root)).filter((f) => f.startsWith('.bara-') || f === 'Cancelled.mp4')).toEqual([])
    await press('Escape')
    await press('Control+s')
    await expect(page.getByText('Saved', { exact: true })).toBeAttached()
    expect((await readFile(file)).equals(before)).toBe(true)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
  const next = await launch(root)
  try {
    await picker(next.app, [path])
    await next.page.keyboard.press('Control+o')
    await expect(next.button('BARA 720p.mp4')).toBeVisible()
    await expect(next.page.locator('[data-track=V1] [data-clip]')).toHaveCount(1)
  } finally {
    await quit(next.app)
  }
})

test('Editing remains available without FFmpeg or FFprobe', async ({}, info) => {
  const { app, page, button, errors } = await launch(info.outputPath('no-engine'), true)
  try {
    await page.getByRole('menuitem', { name: 'Tools', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Media Engine', exact: true }).click()
    await expect(page.getByRole('dialog')).toContainText('FFmpeg or FFprobe missing')
    await page.keyboard.press('Escape')
    await button('Home').click()
    await page.getByRole('button', { name: /^Demo Project/ }).click()
    await expect(page.locator('[data-track=V4] [data-clip]')).toHaveCount(1)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
