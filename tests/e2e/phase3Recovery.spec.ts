import { test, expect } from '@playwright/test'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { launch } from './helpers'
import { picker, quit } from './studio'
test('Audio project release, scroll samples and cancellable automatic checks', async ({}, info) => {
  test.setTimeout(600000)
  const dir = resolve('verification/phase3'),
    file = resolve('test-output/Production_Demo_03M/Production_Demo_03M.barastudio')
  test.skip(!existsSync(file))
  const data = await readFile(file)
  const { app, page: p, button, errors } = await launch(info.outputPath('profile'))
  try {
    await mkdir(dir, { recursive: true })
    await picker(app, [file])
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    await p.setViewportSize({ width: 1500, height: 900 })
    const sample = () =>
      app.evaluate(({ app }) =>
        app
          .getAppMetrics()
          .map((m) => ({ type: m.type, memoryKiB: m.memory.workingSetSize, cpu: m.cpu.percentCPUUsage }))
      )
    const trials = []
    let phase = ''
    p.on('response', (response) => {
      if (response.status() === 404) console.log(phase, response.url())
    })
    const profiler = await p.context().newCDPSession(p)
    for (let i = 0; i < 10; i++) {
      phase = 'open ' + i
      const start = performance.now()
      await p.keyboard.press('Control+o')
      await expect(p.getByTestId('duration')).toContainText('00:03:00', { timeout: 65000 })
      const openMs = performance.now() - start
      await button('Zoom to Fit').click()
      await button('Timeline Zoom In').click()
      const scroll = await p.getByTestId('timeline-scroll').evaluate(async (el) => {
        const limit = el.scrollWidth - el.clientWidth
        const times: number[] = []
        for (let j = 0; j < 40; j++) {
          const start = performance.now()
          el.scrollLeft = limit * ((j % 20) / 19)
          await new Promise(requestAnimationFrame)
          times.push(performance.now() - start)
        }
        el.scrollLeft = 0
        times.sort((a, b) => a - b)
        return { limit, medianMs: times[20], p95Ms: times[37], maxMs: times[39] }
      })
      expect(scroll.limit).toBeGreaterThan(0)
      const open = await sample()
      if (i === 0) {
        await p.keyboard.press('Control+Shift+a')
        await p.locator('.audio-actions').getByText('Validate & Export').click()
        await expect(p.getByRole('button', { name: /Cancel check/ })).toBeVisible({ timeout: 20000 })
        await p.getByRole('button', { name: /Cancel check/ }).click()
        await expect(button('Check mix peaks')).toBeVisible()
        await p.keyboard.press('Control+Shift+a')
      }
      await p.locator('#timeline').focus()
      phase = 'close ' + i
      await p.keyboard.press('Control+w')
      const home = p.locator('nav [aria-label="Home"]')
      await expect
        .poll(
          async () => {
            if (await button("Don't Save").isVisible()) await button("Don't Save").click()
            return home.getAttribute('aria-pressed')
          },
          { timeout: 30000 }
        )
        .toBe('true')
      await p.waitForTimeout(1500)
      const closed = await sample()
      const beforeGc = await profiler.send('Runtime.getHeapUsage')
      await profiler.send('HeapProfiler.collectGarbage')
      const afterGc = await profiler.send('Runtime.getHeapUsage')
      trials.push({ openMs, scroll, open, closed, beforeGc, afterGc })
      await writeFile(join(dir, 'ReleaseGC.json'), JSON.stringify({ trials, errors }, null, 2))
    }
    expect(errors).toEqual([])
    expect((await readFile(file)).equals(data)).toBe(true)
  } finally {
    await quit(app)
  }
})
