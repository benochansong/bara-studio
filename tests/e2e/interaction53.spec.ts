import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { launch } from './helpers'
import { picker, quit } from './studio'
function distribution(samples: number[]) {
  const a = samples.slice().sort((x, y) => x - y)
  return {
    samples,
    mean: a.reduce((x, y) => x + y, 0) / a.length,
    median: (a[a.length / 2 - 1] + a[a.length / 2]) / 2,
    p95: a[Math.ceil(a.length * 0.95) - 1],
    max: a.at(-1)
  }
}
test('large project input, zoom, frame intervals and working sets', async ({}, info) => {
  test.setTimeout(360000)
  const stage = process.env.BARA_BASELINE === '1' ? 'before' : 'after'
  const { app, page, errors } = await launch(info.outputPath('input'))
  try {
    await page.setViewportSize({ width: 1920, height: 1080 })
    await picker(app, [resolve('test-output/Phase53/after/Large_Project_10000_Clips.barastudio')])
    const startOpen = performance.now()
    await page.keyboard.press('Control+o')
    const lane = page.getByTestId('timeline-scroll')
    await expect(lane.locator('[data-clip="c0"]')).toBeVisible({ timeout: 90000 })
    const open = performance.now() - startOpen
    const mounted = await lane.locator('[data-clip]').count()
    const memory = () =>
      app.evaluate(({ app }) =>
        app.getAppMetrics().map((m) => ({
          type: m.type,
          workingSetKiB: m.memory.workingSetSize,
          peakKiB: m.memory.peakWorkingSetSize
        }))
      )
    const snapshots = [await memory()]
    const frames = await lane.evaluate(async (el) => {
      const wait = () => new Promise<number>((r) => requestAnimationFrame(r))
      let last = await wait()
      const intervals = []
      for (let i = 1; i <= 60; i++) {
        el.scrollTop = i * 106
        const t = await wait()
        intervals.push(t - last)
        last = t
      }
      el.scrollTop = 0
      await wait()
      await wait()
      return intervals
    })
    snapshots.push(await memory())
    const zoomIn: number[] = [],
      zoomOut: number[] = [],
      click: number[] = []
    const zoom = async (direction: number) => {
      for (let i = 0; i < 10; i++) {
        const result = await lane.evaluate(async (el, dy) => {
          const wait = () => new Promise<number>((r) => requestAnimationFrame(r))
          const rect = el.getBoundingClientRect()
          const previous = Number(el.dataset.px)
          const start = await wait()
          el.dispatchEvent(
            new WheelEvent('wheel', {
              ctrlKey: true,
              deltaY: dy,
              clientX: rect.left + 5,
              clientY: rect.top + 65,
              cancelable: true,
              bubbles: true
            })
          )
          let end = await wait()
          while (previous === Number(el.dataset.px) && end - start < 4000) end = await wait()
          return { elapsed: end - start, delta: Number(el.dataset.px) - previous }
        }, direction)
        expect(result.delta * direction).toBeLessThan(0)
        ;(direction < 0 ? zoomIn : zoomOut).push(result.elapsed)
      }
    }
    await zoom(-1)
    snapshots.push(await memory())
    for (let i = 0; i < 10; i++) {
      const clip = lane.locator('[data-clip="c' + (i % 2 ? 0 : 100) + '"]')
      const box = await clip.boundingBox()
      if (!box) throw Error('clip unavailable')
      const start = performance.now()
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
      await clip.evaluate(
        (el) =>
          new Promise<void>((resolve, reject) => {
            const t = performance.now()
            function wait() {
              if (el.getAttribute('aria-pressed') === 'true') resolve()
              else if (performance.now() - t > 5000) reject(Error('selection timed out'))
              else requestAnimationFrame(wait)
            }
            wait()
          })
      )
      click.push(performance.now() - start)
    }
    await zoom(1)
    await expect(lane.locator('[data-clip="c0"]')).toHaveAttribute('aria-pressed', 'true')
    snapshots.push(await memory())
    expect(errors).toEqual([])
    await mkdir('reports', { recursive: true })
    const scroll = distribution(frames)
    const data = {
      stage,
      open,
      mounted,
      scroll,
      rafPerSecond: 1000 / scroll.mean,
      zoomIn: distribution(zoomIn),
      zoomOut: distribution(zoomOut),
      click: distribution(click),
      snapshots
    }
    await writeFile('reports/interaction-' + stage + '.json', JSON.stringify(data, null, 2))
  } finally {
    await quit(app)
  }
})
