import { test, expect } from '@playwright/test'
import { setup, quit } from '../e2e/studio'
import { mkdir, copyFile, appendFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
test('repeat editing in one Electron session', async ({}, info) => {
  const root = info.outputPath('workspace'),
    file = join(root, 'loop.mp4')
  await mkdir(root, { recursive: true })
  await copyFile(resolve('tests/fixtures/frames.mp4'), file)
  const { app, page: p, errors, button } = await setup(root, 'Long run', [file])
  try {
    const log = resolve('verification/phase2/soak-' + Date.now() + '.jsonl')
    await mkdir(resolve('verification/phase2'), { recursive: true })
    const client = await p.context().newCDPSession(p)
    await client.send('Performance.enable')
    const start = Date.now()
    const press = async (k: string) => {
      await p.locator('#timeline').focus()
      await p.keyboard.press(k)
    }
    const nav = (name: string) => p.locator('nav').getByRole('button', { name, exact: true }).click()
    const ms = Number(process.env.BARA_SOAK_SECONDS || 1800) * 1000
    for (let cycle = 1; Date.now() - start < ms; cycle++) {
      await button('loop.mp4').click({ button: 'right' })
      await button('Add at Playhead').click()
      const v = p.locator('[data-track="V1"] [data-clip]').first()
      await expect(v).toBeVisible()
      await v.click()
      await press('Home')
      await press('Space')
      await expect
        .poll(
          () =>
            p
              .locator('#program-monitor video')
              .first()
              .evaluate((e: HTMLVideoElement) => e.currentTime),
          { timeout: 12000 }
        )
        .toBeGreaterThan(0.2)
      await p.waitForTimeout(1300)
      await press('Space')
      await press('ArrowRight')
      await press('Alt+r')
      await expect(p.locator('[data-time]')).toHaveCount(0)
      await press('Control+z')
      await press('Control+Shift+z')
      await press('Control+z')
      if (cycle % 6 === 1) {
        await press('Control+m')
        const go = p.getByTestId('render-now')
        await expect(go).toBeEnabled({ timeout: 25000 })
        await go.click()
        const row = p.locator('[data-job][aria-pressed=true]')
        await expect(row).toHaveAttribute('data-status', 'running', { timeout: 20000 })
        await button('Cancel Job').click()
        await expect(row).toHaveAttribute('data-status', 'cancelled', { timeout: 20000 })
        await p.keyboard.press('Escape')
      } else await nav('Media')
      await nav('Edit')
      await press('Control+w')
      await button("Don't Save").click()
      await expect(button('Long run')).toBeVisible()
      await p.waitForTimeout(500)
      await client.send('HeapProfiler.collectGarbage')
      const metrics = Object.fromEntries(
        (await client.send('Performance.getMetrics')).metrics
          .filter((v) => /JSHeapUsedSize|Nodes|Documents|JSEventListeners/.test(v.name))
          .map((v) => [v.name, v.value])
      )
      const processes = await app.evaluate(({ app }) =>
        app.getAppMetrics().map((v) => [v.type, v.memory.workingSetSize, v.cpu.percentCPUUsage])
      )
      const elements = await p.evaluate(() => ({
        media: document.querySelectorAll('video,audio').length,
        canvas: document.querySelectorAll('canvas').length
      }))
      const sample = {
        cycle,
        seconds: (Date.now() - start) / 1000,
        metrics,
        processes,
        elements,
        workers: p.workers().length,
        errors: errors.length
      }
      await appendFile(log, JSON.stringify(sample) + '\n')
      if (cycle === 1 || cycle % 10 === 0) console.log(sample)
      expect(errors).toEqual([])
      await p.waitForTimeout(Math.min(11000, Math.max(0, ms + start - Date.now())))
      await button('Long run').click()
      await expect(p.locator('#timeline')).toBeVisible({ timeout: 12000 })
    }
  } finally {
    await quit(app)
  }
})
