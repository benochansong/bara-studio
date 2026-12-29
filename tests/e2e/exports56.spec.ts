import { test, expect } from '@playwright/test'
import { mkdtemp, readFile, stat, writeFile, mkdir } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { previewRGB } from './rgb'
import { launch } from './helpers'
import { quit, picker } from './studio'
import { example } from './bilingual'
import { artwork } from '../exchangeFixture'
import { decode } from '../../src/main/services/files'
const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const probe = resolve('resources/ffmpeg/win32-x64/ffprobe.exe')
const shots = 'reports/screenshots/Canvas'
test('56 • real editor link, three renders, undo and reopen', async ({}, info) => {
  test.setTimeout(1800000)
  const root = await mkdtemp(resolve('test-output/Canvas56-'))
  console.log(root)
  await mkdir(shots, { recursive: true })
  const file = await example(root),
    manifest = await artwork(root),
    profile = info.outputPath('profile')
  const { page, app, errors } = await launch(profile)
  const key = (k: string) => page.keyboard.press(k)
  const ui = (id: string) => page.getByTestId('canvas-' + id)
  const results = []
  try {
    await page.setViewportSize({ width: 1920, height: 1080 })
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    await picker(app, [file])
    await key('Control+o')
    await expect(page.locator('#timeline [data-clip]').first()).toBeAttached({ timeout: 90000 })
    await picker(app, [manifest])
    await key('Control+Shift+j')
    await ui('import').click()
    await ui('layers').click()
    await ui('place').selectOption('overlay')
    await ui('duration').fill('900')
    await ui('preset').selectOption('parallax')
    await page.screenshot({ path: shots + '/Import.png' })
    await ui('commit').click()
    await expect(ui('row')).toHaveCount(2, { timeout: 30000 })
    await ui('row').filter({ hasText: 'Logo' }).click()
    await key('Escape')
    const save = async () => {
      const prior = (await stat(file)).mtimeMs
      await key('Control+s')
      await expect.poll(async () => (await stat(file)).mtimeMs, { timeout: 30000 }).toBeGreaterThan(prior)
      return decode(await readFile(file, 'utf8'))
    }
    const original = await save()
    const img = original.canvasLinks![0].current
    expect(img.layerId).toBe('badge')
    for (const name of ['Original', 'Changed', 'Undo']) {
      if (name === 'Changed') {
        await key('Control+Shift+j')
        await artwork(root, true)
        const row = ui('row').filter({ hasText: 'Logo' })
        await expect(row).toContainText('Update available', { timeout: 30000 })
        await row.click()
        await ui('compare').click()
        await expect(ui('delta')).toHaveText('Update available')
        await page.screenshot({ path: shots + '/Compare.png' })
        await ui('update').click()
        await expect(ui('update')).not.toBeVisible({ timeout: 30000 })
        await key('Escape')
        const p = await save()
        const badge = p.canvasLinks!.find((l) => l.current.layerId === 'badge')!
        expect(badge.current.partHash).not.toBe(img.partHash)
        expect(badge.versions[0].assetId).toBe(img.assetId)
        expect(p.sequences[0].tracks[1].clips[0].animation).toEqual(
          original.sequences[0].tracks[1].clips[0].animation
        )
      }
      if (name === 'Undo') {
        await key('Control+z')
        const p = await save()
        expect(p.canvasLinks![0].current.partHash).toBe(img.partHash)
      }
      const monitor = page.locator('#program-monitor canvas[data-presented-frame]').first()
      await expect(monitor).toHaveAttribute('data-presented-frame', '0', { timeout: 30000 })
      const preview = await monitor.evaluate((el) => {
        const c = el as HTMLCanvasElement
        return { w: c.width, h: c.height, b64: c.toDataURL().split(',')[1] }
      })
      await writeFile(join(root, name + '-monitor.png'), Buffer.from(preview.b64, 'base64'))
      if (!(await page.getByTestId('render-now').isVisible())) await key('Control+m')
      await page.getByLabel('File name', { exact: true }).fill(name)
      const render = page.getByTestId('render-now')
      await expect(render).toBeEnabled({ timeout: 30000 })
      await render.click()
      const row = page.locator('[data-job][aria-pressed=true]')
      await expect(row).toHaveAttribute('data-status', /completed|failed/, { timeout: 500000 })
      if ((await row.getAttribute('data-status')) !== 'completed')
        throw Error(await page.getByRole('dialog').innerText())
      await key('Escape')
      const out = join(root, 'Exports', name + '.mp4')
      const args = ['-v', 'error', '-i', out]
      const {
        streams: [v, a]
      } = JSON.parse(
        execFileSync(probe, ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', out], {
          windowsHide: true
        }).toString()
      )
      const hash = execFileSync(ff, [...args, '-map', '0:v:0', '-f', 'hash', '-hash', 'sha256', '-'], {
        windowsHide: true
      })
        .toString()
        .trim()
      execFileSync(ff, ['-ss', '3', ...args, '-frames:v', '1', join(root, name + '.png')], {
        windowsHide: true
      })
      const rgb = await previewRGB(preview.b64)
      const actual = execFileSync(
        ff,
        [
          ...args,
          '-frames:v',
          '1',
          '-vf',
          'scale=' + preview.w + ':' + preview.h,
          '-pix_fmt',
          'rgb24',
          '-f',
          'rawvideo',
          '-'
        ],
        { windowsHide: true, maxBuffer: 40_000_000 }
      )
      expect(rgb.length).toBe(actual.length)
      const mae = rgb.reduce((n, v, i) => n + Math.abs(v - actual[i]), 0) / rgb.length
      results.push({
        name,
        hash,
        monitorMAE: mae,
        width: v.width,
        height: v.height,
        fps: v.avg_frame_rate,
        frames: v.nb_read_frames,
        duration: v.duration,
        audio: a.duration
      })
      console.log(results.at(-1))
      await writeFile(join(root, 'comparison.json'), JSON.stringify(results, null, 2))
      expect(results.at(-1)).toMatchObject({
        width: 1920,
        height: 1080,
        frames: '900',
        duration: '30.000000',
        fps: '30/1'
      })
    }
    expect(results.every((x) => x.monitorMAE < 15)).toBe(true)
    expect(results[0].hash).toEqual(results[2].hash)
    expect(results[1].hash).not.toEqual(results[0].hash)
    expect(errors).toEqual([])
    await Promise.all([
      page.waitForEvent('close'),
      app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close()).catch(() => {})
    ])
  } catch (e) {
    console.log(errors)
    await page.screenshot({ path: join(root, 'error.png') }).catch(() => {})
    throw e
  } finally {
    await quit(app)
  }
  const next = await launch(profile)
  try {
    await picker(next.app, [file])
    await next.page.keyboard.press('Control+o')
    await expect(next.page.locator('#timeline [data-clip]').first()).toBeAttached({ timeout: 90000 })
    await next.page.keyboard.press('Control+Shift+j')
    await expect(next.page.getByTestId('canvas-row')).toHaveCount(2)
    expect(decode(await readFile(file, 'utf8')).canvasLinks![0].current.revision).toBe('1')
  } finally {
    await quit(next.app)
  }
})
