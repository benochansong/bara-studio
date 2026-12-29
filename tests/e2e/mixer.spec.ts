import { evidencePath } from './evidence'
import { test, expect } from '@playwright/test'
import { join, resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { mkdir, writeFile, cp, copyFile, readFile } from 'node:fs/promises'
import { launch } from './helpers'
import { picker, quit } from './studio'
const out = resolve(evidencePath('verification/mixer'))
for (const long of [false, true])
  test('Mixer session ' + (long ? 'long' : 'demo'), async ({}, info) => {
    test.setTimeout(220000)
    const id = 'BARA_AUDIO_MIXER_' + (long ? 'LONGFORM' : 'DEMO')
    const original = resolve('test-output', id, id + '.barastudio')
    test.skip(!existsSync(original))
    await mkdir(out, { recursive: true })
    const file = info.outputPath('Mixer.barastudio')
    await copyFile(original, file)
    await cp(resolve('test-output', id, 'Media'), info.outputPath('Media'), { recursive: true })
    const { app, page: p, errors } = await launch(info.outputPath('profile'))
    const shot = (name: string) => p.screenshot({ path: join(out, name + '.png') })
    try {
      await picker(app, [file])
      await app.evaluate(({ dialog }) => {
        dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
      })
      await p.setViewportSize({ width: 1920, height: 1080 })
      const press = (key: string) => p.keyboard.press(key)
      await press('Control+o')
      await expect(p.getByTestId('duration')).toContainText(long ? '00:20:00' : '00:01:00', {
        timeout: 30000
      })
      await press('Alt+m')
      const strip = p.locator('[data-channel=A1]'),
        master = p.locator('[data-channel=MASTER]')
      const btn = (name: string) => p.locator('aside').getByRole('button', { name, exact: true })
      await expect(strip).toBeVisible()
      await btn('Output').click()
      await expect(p.locator('#program-monitor canvas[data-presented-frame="0"]').first()).toBeAttached({
        timeout: 30000
      })
      await expect(p.locator('aside').getByText(/Underruns/)).toBeVisible()
      await p.waitForTimeout(800)
      const start = performance.now()
      await p.locator('button[title="Play / pause"]').click()
      await expect
        .poll(async () => Number(await master.locator('[data-peak]').getAttribute('data-peak')), {
          timeout: 30000
        })
        .toBeGreaterThan(-100)
      const latency = performance.now() - start
      const measure = () =>
        app.evaluate(({ app }) =>
          app.getAppMetrics().map((m) => ({
            type: m.type,
            cpu: m.cpu.percentCPUUsage,
            workingSetKiB: m.memory.workingSetSize
          }))
        )
      const perf = [await measure()]
      if (long)
        for (let i = 0; i < 5; i++) {
          await p.waitForTimeout(4000)
          perf.push(await measure())
        }
      else await p.waitForTimeout(1300)
      await shot(long ? 'long' : 'workspace')
      const status = await p
        .locator('aside')
        .getByText(/Underruns/)
        .innerText()
      await p.locator('button[title="Play / pause"]').click()
      console.log('MIX', latency, status)
      if (long) {
        const panel = p.locator('#program-monitor')
        const seeks = []
        for (const [value, frame] of [
          ['00:09:59:00', 17970],
          ['00:19:57:00', 35910]
        ] as const) {
          await panel.getByRole('button', { name: 'Current Timecode' }).click()
          await panel.getByRole('textbox').fill(value)
          const seek = performance.now()
          await press('Enter')
          await expect(panel.locator('canvas[data-presented-frame]').first()).toHaveAttribute(
            'data-presented-frame',
            String(frame),
            { timeout: 30000 }
          )
          const seekMs = performance.now() - seek
          await master.locator('[data-peak]').click()
          const begin = performance.now()
          await p.locator('button[title="Play / pause"]').click()
          await expect
            .poll(async () => +(await master.locator('[data-peak]').getAttribute('data-peak'))!, {
              timeout: 30000
            })
            .toBeGreaterThan(-100)
          const audioMs = performance.now() - begin
          await p.waitForTimeout(650)
          await shot('seek' + frame)
          await p.locator('button[title="Play / pause"]').click()
          seeks.push({ frame, seekMs, audioMs })
        }
        await writeFile(join(out, 'long.json'), JSON.stringify({ latency, status, errors, perf, seeks }))
        expect(errors).toEqual([])
        return
      }
      await btn('Analyze master').click()
      await expect(p.locator('aside').getByText(/Integrated/)).toBeVisible({ timeout: 60000 })
      await shot('loudness')
      const loud = await p.locator('aside').innerText()
      const rail = strip.getByRole('slider', { name: /dB/ })
      const r = (await rail.boundingBox())!,
        x = r.x + 9
      const begin = performance.now()
      await p.mouse.move(x, r.y + r.height * 0.29)
      await p.mouse.down()
      await p.mouse.move(x, r.y + r.height * 0.6, { steps: 8 })
      await p.mouse.up()
      const interaction = performance.now() - begin
      await expect(rail).toHaveAttribute('aria-valuenow', /-12/)
      await press('Control+z')
      await expect(rail).toHaveAttribute('aria-valuenow', '0')
      await press('Control+Shift+z')
      await expect(rail).toHaveAttribute('aria-valuenow', /-12/)
      await rail.press('Home')
      await expect(rail).toHaveAttribute('aria-valuenow', '0')
      await rail.press('Shift+ArrowDown')
      await expect(rail).toHaveAttribute('aria-valuenow', '-0.1')
      await btn('Routing').click()
      await p.getByPlaceholder('Bus name').fill('Field')
      await p.getByRole('button', { name: /＋ Create/ }).click()
      await expect(p.locator('[data-channel]')).toHaveCount(14)
      await shot('bus')
      await btn('Presets').click()
      await btn('Preview preset').click()
      await expect(p.getByText('Apply mix', { exact: true })).toBeVisible()
      await shot('preset')
      await press('Escape')
      await expect(p.getByText('Apply mix', { exact: true })).toHaveCount(0)
      await strip.locator('button[title=Narration]').click()
      await btn('Auto').click()
      await shot('auto')
      await btn('Snapshots').click()
      await btn('Save snapshot').click()
      await press('Control+s')
      await expect(p.getByText('Saved', { exact: true })).toBeAttached({ timeout: 15000 })
      const data = JSON.parse(await readFile(file, 'utf8')).project.sequences[0]
      expect(data.mixer.snapshots.length).toBe(3)
      expect(data.mixer.buses.at(-1).name).toBe('Field')
      await press('Control+o')
      await p.waitForTimeout(700)
      if (!(await strip.isVisible())) await press('Alt+m')
      await expect(rail).toHaveAttribute('aria-valuenow', '-0.1')
      const client = await p.context().newCDPSession(p),
        rows = []
      for (const [w, h] of [
        [1280, 720],
        [1366, 768],
        [1920, 1080],
        [2560, 1440],
        [3840, 2160]
      ]) {
        for (const scale of [1, 1.25, 1.5, 1.75, 2]) {
          await client.send('Emulation.setDeviceMetricsOverride', {
            width: Math.round(w / scale),
            height: Math.round(h / scale),
            deviceScaleFactor: scale,
            mobile: false
          })
          await p.waitForTimeout(90)
          const metrics = await master.evaluate((x) => ({
            x: x.getBoundingClientRect().right,
            w: x.clientWidth,
            sw: x.scrollWidth,
            screen: innerWidth
          }))
          expect(metrics.w).toBeGreaterThan(80)
          expect(metrics.x).toBeLessThanOrEqual(metrics.screen + 1)
          rows.push({ width: w, h, scale, ...metrics })
          if (scale === 1) await shot('mixer' + w)
        }
      }
      await client.send('Emulation.clearDeviceMetricsOverride')
      await p.setViewportSize({ width: 1366, height: 768 })
      await press('Control+,')
      await p.getByLabel('Language').selectOption('ko')
      await press('Escape')
      await expect(btn('경로')).toBeVisible()
      await shot('ko')
      await writeFile(
        join(out, 'app.json'),
        JSON.stringify({ rows, errors, status, latency, loud, interaction }, null, 2)
      )
      expect(errors).toEqual([])
    } finally {
      await quit(app)
    }
  })
