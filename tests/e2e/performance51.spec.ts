import { test, expect } from '@playwright/test'
import { resolve, join } from 'node:path'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { launch } from './helpers'
import { setup, quit, picker } from './studio'
const reports = resolve('reports/screenshots/Performance')
test('hardware preferences, live probe, reset and local report', async ({}, info) => {
  test.setTimeout(480000)
  const profile = info.outputPath('profile'),
    out = join(profile, 'outputs')
  await mkdir(out, { recursive: true })
  await mkdir(reports, { recursive: true })
  const { page, app, errors, button } = await launch(profile)
  try {
    await page.setViewportSize({ width: 1366, height: 768 })
    await page.keyboard.press('Control+,')
    await button('Performance & Hardware').click()
    const hw = page.getByTestId('hardware-settings')
    await expect(hw).toContainText('RAM')
    await expect(button('Test encode & decode')).toBeEnabled({ timeout: 120000 })
    await page.screenshot({ path: join(reports, 'Hardware.png') })
    await hw.getByLabel('Profile', { exact: true }).selectOption('cpu')
    await expect(hw.getByLabel('Profile', { exact: true })).toHaveValue('cpu')
    await button('Test encode & decode').click()
    await expect(hw).toContainText('h264_amf', { timeout: 240000 })
    await expect(button('Test encode & decode')).toBeEnabled({ timeout: 240000 })
    await hw.locator('table').scrollIntoViewIfNeeded()
    await page.screenshot({ path: join(reports, 'Codecs.png') })
    const test = await app.evaluate(({ app }) => app.getGPUFeatureStatus())
    const available = await hw.getByLabel('Profile', { exact: true }).locator('option[value=amf]').isEnabled()
    if (available) {
      await hw.getByLabel('Profile', { exact: true }).selectOption('amf')
      await expect(hw.getByLabel('Default encoder')).toHaveValue('amf')
    }
    await hw.getByLabel('Monitor', { exact: true }).selectOption('advanced')
    await picker(app, [out])
    await button('Export report').click()
    await expect(hw).toContainText('Report saved')
    const list = await readdir(out)
    expect(list).toHaveLength(1)
    const raw = await readFile(join(out, list[0]), 'utf8')
    expect(raw).not.toMatch(/Users|apiKey|password|https?:|file:\/\//i)
    if (process.env.BARA_BENCH_UI)
      await writeFile(
        'reports/hardware-session.json',
        JSON.stringify({ ...JSON.parse(raw), features: test }, null, 2)
      )
    await button('General').click()
    await page.getByLabel('Language').selectOption('ko')
    await button('성능 및 하드웨어').click()
    await expect(hw).toContainText('CPU 재시도')
    await hw.getByText('가속', { exact: true }).scrollIntoViewIfNeeded()
    await page.screenshot({ path: join(reports, 'Settings-ko.png') })
    await page.keyboard.press('Escape')
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
  const next = await launch(profile)
  try {
    await next.page.keyboard.press('Control+,')
    await next.button('성능 및 하드웨어').click()
    await expect(next.page.getByTestId('hardware-settings').getByLabel('성능 표시')).toHaveValue('advanced')
    await next.button('성능 설정 초기화').click()
    await expect(next.page.getByTestId('hardware-settings').getByLabel('기본 인코더')).toHaveValue('cpu')
  } finally {
    await quit(next.app)
  }
})
test('preview 1080p and 4K hardware benchmark', async ({}, info) => {
  test.setTimeout(480000)
  const dir = resolve('test-output/Phase51/BARA_PERFORMANCE_4K/Media'),
    clip = join(dir, 'pattern.mp4')
  test.skip(!existsSync(clip), 'Requires benchmark:render fixtures')
  await mkdir(reports, { recursive: true })
  const root = info.outputPath('preview'),
    start = performance.now()
  const { page, app, button, errors } = await setup(root, 'Perflab', [clip])
  const samples = []
  try {
    const readyMs = performance.now() - start
    await button('pattern.mp4').click({ button: 'right' })
    await button('Add at Playhead').click()
    const monitor = page.locator('#program-monitor')
    const canvas = monitor.locator('[data-testid=canvas] canvas')
    await expect(canvas).toHaveAttribute('data-presented-frame', '0', { timeout: 90000 })
    for (const quality of ['full', 'threeQuarter', 'half', 'quarter', 'eighth', 'auto']) {
      await page.keyboard.press('Control+,')
      await button('Performance & Hardware').click()
      const hw = page.getByTestId('hardware-settings')
      await hw.getByLabel('Monitor', { exact: true }).selectOption('advanced')
      await hw.locator('select:has(option[value="threeQuarter"])').selectOption(quality)
      await page.keyboard.press('Escape')
      const seek = []
      for (const n of [3, 42, 85, 5]) {
        await monitor.getByRole('button', { name: 'Current Timecode' }).click()
        await monitor
          .getByRole('textbox')
          .fill('00:00:0' + Math.floor(n / 30) + ':' + String(n % 30).padStart(2, '0'))
        const t = performance.now()
        await page.keyboard.press('Enter')
        await expect(canvas).toHaveAttribute('data-presented-frame', String(n), { timeout: 30000 })
        seek.push(performance.now() - t)
      }
      await page.locator('#timeline').focus()
      const result = await canvas.evaluate(async (el: HTMLCanvasElement) => {
        const button = el
          .closest('#program-monitor')!
          .querySelector<HTMLButtonElement>('button[aria-label="Play"]')
        if (!button || button.disabled) throw Error('play unavailable')
        const t = performance.now(),
          rows: { at: number; n: number }[] = []
        let first = 0
        await new Promise<void>((done) => {
          const end = () => {
            clearTimeout(watch)
            observer.disconnect()
            done()
          }
          const watch = setTimeout(end, 20000)
          const observer = new MutationObserver(() => {
            if (!el.dataset.presentedFrame) return
            const n = Number(el.dataset.presentedFrame)
            if (n <= 5 || rows.at(-1)?.n === n) return
            const at = performance.now() - t
            first ||= at
            rows.push({ at, n })
            if (at - first > 2200 || n === 119) end()
          })
          observer.observe(el, { attributes: true, attributeFilter: ['data-presented-frame'] })
          button.click()
        })
        const pause = el
          .closest('#program-monitor')!
          .querySelector<HTMLButtonElement>('button[aria-label="Pause"]')
        pause?.click()
        return { rows, width: el.width, height: el.height, delay: first }
      })
      console.log(quality, result.delay, result.width, result.rows.length)
      samples.push({ quality, seek, ...result })
      expect(result.rows.length).toBeGreaterThan(1)
      if (quality === 'auto') {
        const live = page.getByTestId('perf-live')
        await expect(live).toBeVisible()
        const rect = await live.boundingBox()
        expect(rect!.width).toBeLessThan(420)
        expect(rect!.y).toBeLessThan((await canvas.boundingBox())!.y + 60)
        console.log('monitor', await live.innerText())
        await page.screenshot({ path: join(reports, 'Playback.png') })
      }
    }
    expect(samples[0].width).toBe(samples[2].width * 2)
    expect(samples[0].width).toBe(samples[4].width * 8)
    if (process.env.BARA_BENCH_UI)
      await writeFile('reports/preview-performance.json', JSON.stringify({ readyMs, samples }, null, 2))
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
