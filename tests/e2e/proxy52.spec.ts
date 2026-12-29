import { test, expect, type Page } from '@playwright/test'
import { mkdir, writeFile, copyFile, rename } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { setup, quit, picker } from './studio'
import { launch } from './helpers'
const shot = resolve('reports/screenshots/Proxy')
const seek = async (page: Page, n: number) => {
  const monitor = page.locator('#program-monitor')
  await monitor.getByRole('button', { name: 'Current Timecode' }).click()
  await monitor
    .getByRole('textbox')
    .fill('00:00:' + String(Math.floor(n / 30)).padStart(2, '0') + ':' + String(n % 30).padStart(2, '0'))
  const t = performance.now()
  await page.keyboard.press('Enter')
  await expect(monitor.locator('[data-testid=canvas] canvas')).toHaveAttribute(
    'data-presented-frame',
    String(n),
    { timeout: 30000 }
  )
  return performance.now() - t
}
async function playback(page: Page) {
  return page.locator('[data-testid=canvas] canvas').evaluate(async (el: HTMLCanvasElement) => {
    const monitor = el.closest('#program-monitor')!
    const button = monitor.querySelector<HTMLButtonElement>('button[aria-label="Play"]')!
    const rows: { n: number; ms: number }[] = []
    const t = performance.now()
    await new Promise<void>((done) => {
      const end = () => {
        clearTimeout(timer)
        obs.disconnect()
        done()
      }
      const timer = setTimeout(end, 18000)
      const obs = new MutationObserver(() => {
        const n = Number(el.dataset.presentedFrame)
        if (!Number.isFinite(n) || n <= 120 || n === rows.at(-1)?.n) return
        const ms = performance.now() - t
        rows.push({ n, ms })
        if (ms - rows[0].ms >= 2000) end()
      })
      obs.observe(el, { attributes: true, attributeFilter: ['data-presented-frame'] })
      button.click()
    })
    monitor.querySelector<HTMLButtonElement>('button[aria-label="Pause"]')?.click()
    return { rows, width: monitor.querySelector('video')?.videoWidth }
  })
}
test('Create, switch, benchmark and reopen offline in an isolated profile', async ({}, info) => {
  test.setTimeout(720000)
  const root = info.outputPath('proxy')
  await mkdir(root, { recursive: true })
  await mkdir(shot, { recursive: true })
  const file = join(root, '한글 원본.mp4'),
    absent = join(root, 'isolated.mp4')
  await copyFile(resolve('test-output/Phase51/BARA_PERFORMANCE_4K/Exports/B_optimized.mp4'), file, 1)
  const { page, button, path, app } = await setup(root, 'ProxyLab', [file])
  const samples = []
  try {
    await button('한글 원본.mp4').click({ button: 'right' })
    await button('Add at Playhead').click()
    const canvas = page.locator('#program-monitor [data-testid=canvas] canvas')
    await expect(canvas).toHaveAttribute('data-presented-frame', '0', { timeout: 60000 })
    await page.keyboard.press('Control+s')
    await expect(page.getByText('Saved', { exact: true })).toBeAttached()
    for (const mode of ['original', 'proxy', 'warm']) {
      if (mode === 'proxy') {
        await button('Proxy settings').click()
        const panel = page.getByTestId('proxy-settings')
        await expect(panel).toBeVisible()
        await panel.getByLabel('Proxy size').selectOption('quarter')
        await expect(panel.getByLabel('Proxy size')).toHaveValue('quarter')
        await button('Create proxy').click()
        await expect(panel.locator('[data-status]').first()).toHaveAttribute(
          'data-status',
          /completed|failed/,
          { timeout: 240000 }
        )
        await page.screenshot({ path: join(shot, 'Settings.png') })
        await expect(panel.locator('[data-status]').first()).toHaveAttribute('data-status', 'completed')
        await expect(panel).toContainText('960×540')
        await page.keyboard.press('Escape')
        await expect(page.getByTestId('proxy-badge')).toContainText('960×540')
      }
      for (let rep = 0; rep < 3; rep++) {
        const times = []
        for (const n of [750, 1430, 120]) times.push(await seek(page, n))
        const { rows, width } = await playback(page)
        expect(rows.length).toBeGreaterThan(2)
        const fps = ((rows.length - 1) * 1000) / (rows.at(-1)!.ms - rows[0].ms)
        console.log(mode, rep, width, times, fps)
        expect(width).toBe(mode === 'original' ? 3840 : 960)
        samples.push({
          mode,
          rep,
          width,
          times,
          fps,
          delay: rows[0].ms,
          skipped: rows.at(-1)!.n - rows[0].n - rows.length + 1
        })
      }
      if (mode === 'original')
        await writeFile('reports/proxy-performance-before.json', JSON.stringify(samples, null, 2))
    }
    await writeFile('reports/proxy-performance-after.json', JSON.stringify(samples, null, 2))
    await page.screenshot({ path: join(shot, 'Timeline.png') })
    await button('Proxy').click()
    await expect(page.getByTestId('proxy-badge')).toHaveText('Original')
    await expect(page.locator('#program-monitor video').first()).toHaveJSProperty('videoWidth', 3840, {
      timeout: 30000
    })
    await button('Proxy').click()
    await expect(page.getByTestId('proxy-badge')).toContainText('960×540')
  } finally {
    await quit(app)
  }
  await rename(file, absent)
  try {
    const reopened = await launch(root)
    try {
      await picker(reopened.app, [path])
      await reopened.page.keyboard.press('Control+o')
      await expect(reopened.page.getByTestId('proxy-badge')).toContainText('Offline proxy', {
        timeout: 60000
      })
      await reopened.page.getByRole('button', { name: 'Ignore All' }).click()
      await seek(reopened.page, 320)
      await reopened.page.screenshot({ path: join(shot, 'Offline.png') })
    } finally {
      await quit(reopened.app)
    }
  } finally {
    await rename(absent, file)
  }
})
