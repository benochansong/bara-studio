import { test, expect } from '@playwright/test'
import { copyFile, mkdir, readFile, writeFile, appendFile, mkdtemp } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { decode, encode, rebase } from '../../src/main/services/files'
import { empty } from '../../src/shared/animation/model'
import { upsert } from '../../src/shared/animation/commands'
import { launch } from './helpers'
import { picker, quit } from './studio'
test('continuous real-time monitor with memory sampling', async () => {
  test.skip(process.env.BARA_SOAK !== '1', 'Opt-in one hour test')
  test.setTimeout(3900000)
  const dir = resolve('qa-results/performance')
  await mkdir(dir, { recursive: true })
  const root = await mkdtemp(join(dir, 'Playback-'))
  const p = decode(await readFile('test-output/BARA_SUBTITLE_DEMO/BARA_SUBTITLE_DEMO.barastudio', 'utf8'))
  p.name = 'Playback'
  const s = p.sequences[0]
  const c = s.tracks.find((t) => t.id === 'V1')!.clips[0]
  p.mediaAssets = p.mediaAssets.filter((a) => a.id === c.assetId)
  const image = p.mediaAssets[0]
  await mkdir(join(root, 'Media'))
  const dest = join(root, 'Media', image.originalName)
  await copyFile(image.absolutePath, dest)
  image.absolutePath = dest
  delete c.camera
  Object.assign(c, { durationFrames: 109800, sourceOutFrame: 109800, sourceSeconds: { start: 0, end: 3660 } })
  c.animation = empty()
  upsert(c.animation, 'rotation', 0, -2)
  upsert(c.animation, 'rotation', 109799, 2)
  for (const t of s.tracks) t.clips = t.id === 'V1' ? [c] : []
  s.transitions = []
  delete s.captions
  const file = join(root, 'Playback.barastudio')
  await writeFile(file, encode(rebase(p, file)))
  const { page, app, errors } = await launch(join(root, 'profile'))
  try {
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    await picker(app, [file])
    await page.keyboard.press('Control+o')
    await expect(page.locator('#timeline [data-clip]').first()).toBeAttached({ timeout: 90000 })
    const canvas = page.locator('#program-monitor [data-testid=canvas] canvas')
    await expect(canvas).toHaveAttribute('data-presented-frame', '0', { timeout: 60000 })
    await page.screenshot({ path: join(root, 'start.png') })
    const log = join(root, 'monitor.jsonl')
    const start = Date.now()
    await page.locator('#program-monitor button[aria-label=Play]').click()
    await expect(page.locator('#program-monitor button[aria-label=Pause]')).toBeVisible()
    let frame = 0
    do {
      await page.waitForTimeout(15000)
      const clock = await page.locator('footer time').first().innerText()
      const now = Number(await canvas.getAttribute('data-presented-frame'))
      const memory = await app.evaluate(({ app }) =>
        app
          .getAppMetrics()
          .map((m) => ({ type: m.type, kb: m.memory.workingSetSize, cpu: m.cpu.percentCPUUsage }))
      )
      const heap = await page.evaluate(
        () => (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize
      )
      await appendFile(
        log,
        JSON.stringify({
          seconds: (Date.now() - start) / 1000,
          frame: now,
          clock,
          heap,
          memory,
          errors: errors.length
        }) + '\n'
      )
      expect(now).toBeGreaterThan(frame)
      expect(memory.reduce((n, x) => n + x.kb, 0)).toBeLessThan(5 * 1024 * 1024)
      frame = now
    } while (Date.now() - start < 3600000)
    expect(frame).toBeGreaterThanOrEqual(107940)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
