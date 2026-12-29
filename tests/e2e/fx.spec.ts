import { test, expect } from '@playwright/test'
import { join, resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { mkdir, writeFile, cp, copyFile, readFile } from 'node:fs/promises'
import { launch } from './helpers'
import { picker, quit } from './studio'
const out = resolve('verification/fx')
for (const long of [false, true])
  test('Audio FX session ' + (long ? 'long' : 'demo'), async ({}, info) => {
    test.setTimeout(220000)
    const id = 'BARA_AUDIO_EFFECTS_' + (long ? 'LONGFORM' : 'DEMO')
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
      await expect(p.getByTestId('duration')).toContainText(long ? '00:20:00' : '00:02:00', {
        timeout: 30000
      })
      await press('Alt+m')
      if (long) {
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
        for (let i = 0; i < 5; i++) {
          await p.waitForTimeout(4000)
          perf.push(await measure())
        }

        await shot(long ? 'long' : 'workspace')
        const status = await p
          .locator('aside')
          .getByText(/Underruns/)
          .innerText()
        await p.locator('button[title="Play / pause"]').click()
        console.log('MIX', latency, status)
        {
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
      }
      const click = (name: string) => p.getByRole('button', { name, exact: true }).first().click()

      await click('Audio FX')
      await p.getByLabel('FX target').selectOption('A1')
      await click('Add Parametric EQ')
      const point = p.locator('circle[aria-label="EQ 3"]')
      await expect(point).toBeVisible()
      const box = (await point.boundingBox())!
      await p.mouse.move(box.x + 5, box.y + 5)
      await p.mouse.down()
      await p.mouse.move(box.x + 32, box.y - 38, { steps: 5 })
      await p.mouse.up()
      await expect(point).toHaveAttribute('stroke', 'white')
      await expect(p.getByRole('button', { name: 'B · Output', exact: true })).toBeEnabled({ timeout: 20000 })
      await shot('workspace')
      await click('B · Output')
      await p.waitForTimeout(350)
      await click('Difference')
      await click('■')
      await click('Add Compressor')
      await p.waitForTimeout(800)
      await shot('compressor')
      const play = p.locator('button[title="Play / pause"]')
      await play.click()
      await expect(p.locator('[data-fx-meter=live]')).toBeVisible({ timeout: 20000 })
      await click('Spectrum')
      await p.locator('select').filter({ hasText: 'Spectrogram' }).selectOption('5')
      await expect(p.locator('[data-meter-source=worklet]')).toBeVisible({ timeout: 6000 })
      await p.waitForTimeout(600)
      await shot('live')
      await play.click()
      await click('Add Spectral noise reduction')
      await click('Capture noise profile')
      await click('Spectrum')
      await p.locator('select').filter({ hasText: 'Spectrogram' }).selectOption('4')
      await p.waitForTimeout(700)
      await shot('noise')
      await press('Control+z')
      await press('Control+Shift+z')
      await p.locator('select').filter({ hasText: 'Preserve manual' }).selectOption('replace')
      await click('Enhance voice')
      await expect(p.getByRole('button', { name: 'Cancel preview' })).toBeVisible()
      await shot('plan')
      await click('Cancel preview')
      await p.getByLabel('Library', { exact: true }).selectOption('7')
      await click('Save chain')
      await press('Control+s')
      await expect.poll(async () => (await readFile(file, 'utf8')).includes('fxPresets')).toBe(true)
      await p.getByLabel('FX target').selectOption({ index: 5 })
      await p.getByLabel('Library', { exact: true }).selectOption('1')
      await click('Warm Voice')
      await click('Apply FX')
      await press('Control+z')
      await press('Control+Shift+z')
      await expect(p.getByRole('button', { name: 'B · Output', exact: true })).toBeEnabled()
      await p.locator('select').filter({ hasText: 'Selected clips' }).selectOption('all')
      await click('Analyze batch')
      await expect(p.getByText('Analysis · 15', { exact: true })).toBeVisible({ timeout: 30000 })
      await p.locator('select').filter({ hasText: 'Selected clips' }).selectOption('one')
      await p.getByLabel('Library', { exact: true }).selectOption('0')
      await p.locator('select').filter({ hasText: 'Preserve manual' }).selectOption('preserve')
      await click('Add Peak limiter')
      await click('Sample peak')
      await expect(p.getByRole('button', { name: 'True peak · 4× FIR' })).toHaveAttribute(
        'aria-pressed',
        'true'
      )
      await shot('peak')
      const wave = p.locator('svg[viewBox="0 0 720 80"]')
      const rect = (await wave.boundingBox())!
      await p.mouse.move(rect.x + rect.width * 0.1, rect.y + 15)
      await p.mouse.down()
      await p.mouse.move(rect.x + rect.width * 0.4, rect.y + 15, { steps: 6 })
      await p.mouse.up()
      await expect
        .poll(async () => Number(await p.getByLabel('Duration', { exact: true }).first().inputValue()))
        .toBeCloseTo(0.9, 1)
      await p.setViewportSize({ width: 1366, height: 768 })
      await press('Control+,')
      await p.getByLabel('Language').selectOption('ko')
      await press('Escape')
      await expect(p.getByRole('button', { name: '음성 보정' })).toBeVisible()
      await expect(p.getByRole('button', { name: 'B · 출력', exact: true })).toBeEnabled({ timeout: 20000 })
      await shot('ko')
      expect(errors).toEqual([])
    } finally {
      await quit(app)
    }
  })
