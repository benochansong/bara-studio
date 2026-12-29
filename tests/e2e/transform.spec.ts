import { test, expect, type Page } from '@playwright/test'
import { resolve, join } from 'node:path'
import { existsSync } from 'node:fs'
import { active } from '../../src/shared/project'
import { decode, encode, rebase } from '../../src/main/services/files'
import { readFile, writeFile, cp, stat } from 'node:fs/promises'
import { previewRGB } from './rgb'
import { execFileSync } from 'node:child_process'
import { launch } from './helpers'
import { quit, picker } from './studio'
const sample = resolve('test-output/BARA_STUDIO_TRANSFORM_TEST'),
  ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const shoot = (p: Page, name: string) => p.screenshot({ path: 'verification/transform/' + name + '.png' })
const seek = async (p: Page, n: number) => {
  const panel = p.locator('#program-monitor')
  await panel.getByRole('button', { name: 'Current Timecode' }).click()
  await panel
    .getByRole('textbox')
    .fill('00:00:' + String(Math.floor(n / 30)).padStart(2, '0') + ':' + String(n % 30).padStart(2, '0'))
  await p.keyboard.press('Enter')
  await p.locator('#timeline').focus()
}
test('Transform composition and real encoded frame comparison', async ({}, info) => {
  test.setTimeout(145000)
  const project = join(sample, 'BARA_STUDIO_TRANSFORM_TEST.barastudio'),
    movie = join(sample, 'Exports', 'BARA_STUDIO_TRANSFORM_TEST.mp4')
  test.skip(!existsSync(movie) || !existsSync(ff), 'First render project required')
  const root = info.outputPath('comparison'),
    { page, app, errors } = await launch(root)
  const source = await readFile(project)
  try {
    await picker(app, [project])
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async (_w, opts?: Electron.MessageBoxOptions) => {
        if (opts?.buttons?.[1] !== 'Allow and Remember') throw Error('Unexpected dialog')
        return { response: 1, checkboxChecked: false }
      }
    })
    await page.setViewportSize({ width: 1920, height: 1080 })
    await page.keyboard.press('Control+o')
    await expect(page.getByTestId('duration')).toContainText('00:01:00:00', { timeout: 10000 })
    const measured = []
    for (const n of [60, 210, 360, 510, 660, 810, 960, 1200, 1500, 1710]) {
      await seek(page, n)
      if (n === 60)
        await expect
          .poll(
            () =>
              page.locator('[data-testid=canvas] canvas').evaluate((c: HTMLCanvasElement) => {
                const ctx = c.getContext('2d')!
                return ctx.getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 0 && v > 200)
              }),
            { timeout: 12000 }
          )
          .toBe(true)
      await page.waitForTimeout(650)
      const pic = await page.locator('[data-testid=canvas] canvas').evaluate((c: HTMLCanvasElement) => {
        const b = document.createElement('canvas')
        b.width = 480
        b.height = 270
        const ctx = b.getContext('2d')!
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(c, 0, 0, b.width, b.height)
        return b.toDataURL('image/png').split(',')[1]
      })
      const data = await previewRGB(pic)
      const target = execFileSync(
        ff,
        [
          '-v',
          'error',
          '-ss',
          String(n / 30),
          '-i',
          movie,
          '-frames:v',
          '1',
          '-vf',
          'scale=480:270',
          '-pix_fmt',
          'rgb24',
          '-f',
          'rawvideo',
          '-'
        ],
        { windowsHide: true }
      )
      const mae = data.reduce((total, v, i) => total + Math.abs(v - target[i]), 0) / data.length
      const edge = (buf: Buffer) => {
        const x = [],
          y = []
        for (let i = 0; i < buf.length; i += 3) {
          const p = i / 3,
            row = Math.floor(p / 480)
          if (
            row < 86 ||
            row > 208 ||
            Math.max(buf[i], buf[i + 1], buf[i + 2]) - Math.min(buf[i], buf[i + 1], buf[i + 2]) < 78
          )
            continue
          x.push(p % 480)
          y.push(row)
        }
        return x.length ? [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)] : []
      }
      const before = edge(data),
        after = edge(target),
        error = Math.max(0, ...before.map((v, i) => Math.abs(v - after[i])))
      if (n === 510) {
        const uhd = execFileSync(
          ff,
          [
            '-v',
            'error',
            '-ss',
            '1',
            '-i',
            movie.replace('.mp4', '_4K.mp4'),
            '-frames:v',
            '1',
            '-vf',
            'scale=480:270',
            '-pix_fmt',
            'rgb24',
            '-f',
            'rawvideo',
            '-'
          ],
          { windowsHide: true }
        )
        const diff = data.reduce((total, v, i) => total + Math.abs(v - uhd[i]), 0) / data.length
        expect(diff).toBeLessThan(10)
        await writeFile(
          'verification/transform/4k.json',
          JSON.stringify({ n, mae: diff, preview: before, export: edge(uhd) })
        )
      }
      measured.push({ n, mae, before, after, error })
      await writeFile('verification/transform/preview-' + n + '.png', Buffer.from(pic, 'base64'))
      if (n === 1200) await shoot(page, 'pip')
      if (n === 1500) await shoot(page, 'panels')
    }
    console.log('MAE', JSON.stringify(measured))
    await writeFile('verification/transform/comparison.json', JSON.stringify(measured, null, 2))
    for (const row of measured) {
      expect(row.mae, 'frame ' + row.n).toBeLessThan(10)
      if ([360, 510, 810, 960].includes(row.n)) {
        expect(row.before).toHaveLength(4)
        expect(row.after).toHaveLength(4)
        expect(row.error).toBeLessThanOrEqual(4)
      }
    }
    expect(errors).toEqual([])
    expect(await readFile(project)).toEqual(source)
  } finally {
    await quit(app)
  }
})

test('Direct transform controls, alpha pick, group edits and recovery', async ({}, info) => {
  test.setTimeout(process.env.BARA_SLOW_UI === '1' ? 300000 : 120000)
  const source = join(sample, 'BARA_STUDIO_TRANSFORM_TEST.barastudio')
  test.skip(!existsSync(source), 'Generate the transform project first')
  const dir = info.outputPath('test-copy'),
    project = join(dir, 'Studio.barastudio')
  await cp(join(sample, 'Media'), join(dir, 'Media'), { recursive: true, preserveTimestamps: true })
  const data = decode(await readFile(source, 'utf8'))
  for (const a of data.mediaAssets) {
    a.absolutePath = join(dir, 'Media', a.originalName)
    a.modifiedAt = (await stat(a.absolutePath)).mtime.toISOString()
  }
  await writeFile(project, encode(rebase(data, project)))
  const { page: p, app, button, errors } = await launch(info.outputPath('profile'))
  const press = (k: string) => p.keyboard.press(k)
  const panel = p.locator('.transformUI'),
    overlay = p.getByTestId('transform-overlay')
  const field = (k: string) => p.locator('[data-transform-field="' + k + '"]')
  const set = async (k: string, value: string) => {
    await field(k).fill(value)
    await field(k).press('Enter')
    await p.waitForTimeout(75)
  }
  const focus = () => p.locator('#program-monitor').focus()
  const shot = (n: string) => shoot(p, n)
  const grp = (name: string) => panel.locator('summary').filter({ hasText: name }).first().click()
  try {
    await picker(app, [project])
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async (_w, opts?: Electron.MessageBoxOptions) => {
        if (opts?.buttons?.[1] !== 'Allow and Remember') throw Error('Unexpected dialog')
        return { response: 1, checkboxChecked: false }
      }
    })
    await p.setViewportSize({ width: 1920, height: 1080 })
    await press('Control+o')
    await expect(p.getByTestId('duration')).toContainText('00:01:00:00', { timeout: 10000 })
    await seek(p, 210)
    await p.waitForTimeout(2100)
    const box = (await p.getByTestId('canvas').boundingBox())!
    const pos = (x: number, y: number) => ({
      x: box.x + (x / 1920) * box.width,
      y: box.y + (y / 1080) * box.height
    })
    const click = async (x: number, y: number) => {
      const pt = pos(x, y)
      await p.mouse.click(pt.x, pt.y)
    }
    const drag = async (h: string, dx: number, dy: number, shotName: string, cancel = false) => {
      const handle = overlay.locator('[data-handle=' + h + ']')
      const b = (await handle.boundingBox())!
      const x = b.x + b.width / 2,
        y = b.y + b.height / 2
      await p.mouse.move(x, y)
      await p.mouse.down()
      await p.mouse.move(x + dx, y + dy, { steps: 9 })
      await p.waitForTimeout(90)
      if (shotName) await shot(shotName)
      if (cancel) await press('Escape')
      await p.mouse.up()
      await p.waitForTimeout(110)
    }
    await click(900, 520)
    await expect(panel.locator('.tfTitle')).toContainText('Card 2')
    await expect(overlay.locator('rect[data-handle]')).toHaveCount(8)
    await expect(field('x')).toHaveValue('960')
    await shot('inspector')
    // Three rapid nudges form one history entry. Keep the wall clock inside
    // the merge window while the automation client reads each intermediate value.
    const release = await p.evaluateHandle(() => {
      const real = Date.now,
        start = real()
      Date.now = () => start
      return () => {
        Date.now = real
      }
    })
    try {
      await press('ArrowRight')
      await expect(field('x')).toHaveValue('961')
      await press('Shift+ArrowRight')
      await expect(field('x')).toHaveValue('971')
      await press('Alt+ArrowLeft')
      await expect(field('x')).toHaveValue('970.9')
    } finally {
      await release.evaluate((restore) => restore())
      await release.dispose()
    }
    await press('Control+z')
    await expect(field('x')).toHaveValue('960')
    await set('scaleX', '50')
    await expect(field('scaleY')).toHaveValue('50')
    await shot('scale')
    const origin = pos(914, 525)
    await p.mouse.move(origin.x, origin.y)
    await p.evaluate(() => {
      const overlay = document.querySelector<SVGElement>('.visualOverlay')!,
        poly = overlay.querySelector('polygon')!
      let pending = 0
      const samples: number[] = []
      const obs = new MutationObserver(() => {
        if (pending) {
          samples.push(performance.now() - pending)
          pending = 0
        }
      })
      obs.observe(poly, { attributes: true, attributeFilter: ['points'] })
      const ac = new AbortController()
      window.addEventListener(
        'pointermove',
        () => {
          pending = performance.now()
        },
        { signal: ac.signal }
      )
      window.addEventListener(
        'pointerup',
        () => {
          ac.abort()
          obs.disconnect()
          overlay.dataset.samples = JSON.stringify(samples)
        },
        { once: true }
      )
    })
    await p.mouse.down()
    await p.mouse.move(origin.x + 56, origin.y + 3, { steps: 10 })
    await expect(p.getByTestId('smart-lines').locator('line').first()).toBeAttached()
    await shot('guides')
    await p.mouse.up()
    const samples: number[] = JSON.parse((await overlay.getAttribute('data-samples'))!)
    const memory = await app.evaluate(({ app }) =>
      app.getAppMetrics().map((x) => ({ process: x.type, workingSetKiB: x.memory.workingSetSize }))
    )
    await writeFile('verification/transform/drag.json', JSON.stringify({ samples, memory }))
    const moved = +(await field('x').inputValue())
    expect(moved).toBeGreaterThan(1030)
    await shot('position')
    await press('Control+z')
    await expect(field('x')).toHaveValue('960')
    await press('Control+y')
    await expect(field('x')).toHaveValue(String(moved))
    await press('Control+z')
    await drag('se', 35, 20, 'resize')
    expect(+(await field('scaleX').inputValue())).toBeGreaterThan(50)
    await press('Control+z')
    await expect(field('scaleX')).toHaveValue('50')
    await p.keyboard.down('Shift')
    await drag('rotate', 100, 52, 'rotation')
    await p.keyboard.up('Shift')
    const angle = Number(await field('rotation').inputValue())
    expect(angle).toBeGreaterThan(0)
    expect(angle % 15).toBe(0)
    await drag('rotate', -44, 35, '', true)
    await expect(field('rotation')).toHaveValue(String(angle))
    await grp('Anchor Point')
    await drag('anchor', 41, 30, 'anchor')
    expect(await field('anchorX').inputValue()).not.toBe('960')
    await button('Flip Horizontal').click()
    await shot('flip')
    await set('opacity', '67.5')
    await shot('opacity')
    await field('opacity').fill('200')
    await field('opacity').press('Escape')
    await expect(field('opacity')).toHaveValue('67.5')
    await grp('Crop')
    await button('Edit Crop').click()
    await drag('e', 40, 40, 'crop')
    expect(+(await field('right').inputValue())).toBeGreaterThan(0)
    await button('Edit Crop').click()
    await focus()
    await press('Control+Alt+c')
    await click(275, 272)
    await expect(panel.locator('.tfTitle')).toContainText('Card 1')
    await press('Control+Alt+v')
    const dlg = p.getByRole('dialog')
    await expect(dlg).toBeVisible()
    await dlg.getByLabel('Position', { exact: true }).uncheck()
    await shot('paste')
    await dlg.getByRole('button', { name: 'Apply' }).click()
    await expect(field('rotation')).toHaveValue(String(angle))
    await press('Control+z')
    await expect(field('rotation')).toHaveValue('0')
    await p.keyboard.down('Control')
    await click(1600, 780)
    await p.keyboard.up('Control')
    await expect(panel.locator('.tfTitle')).toContainText('2 visual')
    await shot('multi')
    await grp('Align & Distribute')
    await shot('align')
    await panel.getByRole('button', { name: 'Align Top', exact: true }).click()
    await press('Control+z')
    await expect(panel.locator('.tfTitle')).toContainText('2 visual')
    await p.waitForTimeout(450)
    await click(220, 850)
    await expect(panel.locator('.tfTitle')).toContainText('Board 1')
    await grp('Transform Preset')
    await panel.getByLabel('New transform preset').fill('custom one')
    await panel.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(panel.getByLabel('Transform Preset', { exact: true })).toHaveValue('#custom one')
    await panel.getByLabel('Transform Preset', { exact: true }).selectOption('pipBR')
    await shot('presets')
    await panel.getByRole('button', { name: 'Apply', exact: true }).click()
    await expect(field('scaleX')).toHaveValue('30')
    await press('Control+z')
    await focus()
    await press('Control+s')
    await expect(p.getByText('Saved', { exact: true })).toBeAttached()
    const saved = decode(await readFile(project, 'utf8'))
    const clip = active(saved)
      .tracks.flatMap((t) => t.clips)
      .find((c) => c.startFrame === 150 && c.name.includes('Card 2'))!
    expect(clip.transform.rotation).toBe(angle)
    expect(clip.transform.scaleX).toBe(-50)
    expect(clip.transform.opacity).toBe(67.5)
    await press('Control+o')
    await seek(p, 210)
    await p.waitForTimeout(900)
    await click(1100, 680)
    await expect(panel.locator('.tfTitle')).toContainText('Card 2')
    await expect(field('rotation')).toHaveValue(String(angle))
    await press('Control+,')
    await p.getByLabel('Language').selectOption('ko')
    await press('Escape')
    await shot('korean')
    expect(errors).toEqual([])
  } catch (e) {
    await shot('diagnostic')
    console.log(errors)
    throw e
  } finally {
    await quit(app)
  }
})
