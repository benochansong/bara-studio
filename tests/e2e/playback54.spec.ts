import { test, expect } from '@playwright/test'
import { join, resolve } from 'node:path'
import { copyFile, writeFile, mkdir } from 'node:fs/promises'
import { setup, quit } from './studio'
test('actual preview submissions around an automatic save', async ({}, info) => {
  test.setTimeout(180000)
  const root = info.outputPath('playback')
  await mkdir(root, { recursive: true })
  const file = join(root, 'Playback.mp4')
  await copyFile(resolve('test-output/Phase51/BARA_PERFORMANCE_4K/Exports/B_optimized.mp4'), file, 1)
  const { app, page, button } = await setup(root, 'SavePlayback', [file])
  try {
    await button('Playback.mp4').click({ button: 'right' })
    await button('Add at Playhead').click()
    const canvas = page.locator('#program-monitor [data-testid=canvas] canvas')
    await expect(canvas).toHaveAttribute('data-presented-frame', '0', { timeout: 60000 })
    await page.keyboard.press('Control+,')
    await button('Auto Save & Recovery').click()
    await page.getByTestId('recovery-interval').selectOption('custom')
    const input = page.getByRole('spinbutton', { name: 'Custom seconds' })
    await input.fill('9')
    await input.blur()
    await page.keyboard.press('Escape')
    const sample = await canvas.evaluate(async (el: HTMLCanvasElement) => {
      const monitor = el.closest('#program-monitor')!
      const status = document.querySelector('[data-testid="recovery-status"]')!
      const frames: { n: number; t: number }[] = []
      const changes: { label: string; t: number }[] = []
      const t = performance.now()
      const obs = new MutationObserver(() => {
        const n = Number(el.dataset.presentedFrame)
        if (Number.isFinite(n) && n !== frames.at(-1)?.n) frames.push({ n, t: performance.now() - t })
      })
      const labels = new MutationObserver(() =>
        changes.push({ label: status.textContent ?? '', t: performance.now() - t })
      )
      obs.observe(el, { attributes: true, attributeFilter: ['data-presented-frame'] })
      labels.observe(status, { childList: true, characterData: true, subtree: true })
      monitor.querySelector<HTMLButtonElement>('button[aria-label="Play"]')!.click()
      await new Promise((r) => setTimeout(r, 21000))
      obs.disconnect()
      labels.disconnect()
      monitor.querySelector<HTMLButtonElement>('button[aria-label="Pause"]')?.click()
      return { frames, changes }
    })
    const start = sample.changes.find((c) => c.label.includes('Saving recovery copy'))!.t
    const end = sample.changes.find((c) => c.t >= start && c.label.includes('Recovery copy saved'))!.t
    const window = (t: number, span = 3000) => {
      const a = sample.frames.filter((x) => x.t >= t && x.t < t + span)
      return {
        fps: (a.length * 1000) / span,
        skips: a.slice(1).reduce((n, x, i) => n + Math.max(0, x.n - a[i].n - 1), 0),
        presented: a.length
      }
    }
    const report = {
      start,
      end,
      before: window(start - 4500),
      around: window(start - 1500),
      during: window(start, end - start),
      after: window(end),
      ...sample
    }
    await writeFile('reports/recovery-playback.json', JSON.stringify(report, null, 2))
    expect(report.before.presented).toBeGreaterThan(0)
    expect(report.around.presented).toBeGreaterThan(0)
    expect(report.after.presented).toBeGreaterThan(0)
  } finally {
    await quit(app)
  }
})
