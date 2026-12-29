import { evidencePath } from './evidence'
import { test, expect, type Page } from '@playwright/test'
import { launch } from './helpers'
import { picker, quit } from './studio'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { recToSrgb } from '../../src/shared/color/space'
const out = resolve(evidencePath('verification/phase2'))
async function seek(p: Page, n: number) {
  const panel = p.locator('#program-monitor')
  await panel.getByRole('button', { name: 'Current Timecode' }).click()
  await panel
    .getByRole('textbox')
    .fill(
      [0, Math.floor(n / 1800), Math.floor(n / 30) % 60, n % 30]
        .map((v) => String(v).padStart(2, '0'))
        .join(':')
    )
  await p.keyboard.press('Enter')
  await p.locator('#timeline').focus()
  await expect(p.locator('[data-testid=canvas] canvas')).toHaveAttribute('data-presented-frame', String(n), {
    timeout: 45000
  })
}
const scenarios: [string, string, number[], number, number][] = [
  ['SQUARE_TEST', '00:00:30:00', [110, 389, 727], 180, 180],
  ['SHORTS_TEST', '00:01:00:00', [107, 304, 750, 950], 108, 192],
  ['4K_TEST', '00:00:30:00', [40, 490], 192, 108],
  [
    'PRODUCTION_DEMO',
    '00:03:00:00',
    [68, 294, 300, 306, 408, 785, 1280, 1570, 2269, 2463, 3200, 3654, 4140, 5210],
    192,
    108
  ],
  ['LONGFORM_20MIN', '00:20:00:00', [48, 2324, 18299, 30121, 35970], 192, 108]
]
for (const [key, duration, positions, w, h] of scenarios)
  test('Production preview ' + key, async ({}, info) => {
    test.setTimeout(340000)
    const id = 'BARA_STUDIO_' + key,
      root = resolve('test-output', id),
      file = join(root, id + '.barastudio'),
      movie = join(root, 'Exports', id + '.mp4')
    test.skip(!existsSync(movie), 'Generate the production fixtures first.')
    await mkdir(out, { recursive: true })
    const saved = await readFile(file)
    const start = performance.now(),
      { app, page: p, errors, button } = await launch(info.outputPath('profile'))
    const launchMs = performance.now() - start
    try {
      await picker(app, [file])
      await app.evaluate(({ dialog }) => {
        dialog.showMessageBox = async (_w, opts?: Electron.MessageBoxOptions) => {
          if (opts?.buttons?.[1] !== 'Allow and Remember') throw Error('unexpected dialog')
          return { response: 1, checkboxChecked: false }
        }
      })
      await p.setViewportSize({ width: 1920, height: 1080 })
      const at = performance.now()
      await p.keyboard.press('Control+o')
      await expect(p.getByTestId('duration')).toContainText(duration, { timeout: 40000 })
      const openMs = performance.now() - at
      const rows = []
      if (key === 'LONGFORM_20MIN') {
        await button('Timeline Zoom In').click()
        await button('Timeline Zoom Out').click()
        await button('Zoom to Fit').click()
      }
      for (const n of positions) {
        const before = performance.now()
        await seek(p, n)
        const seekMs = performance.now() - before
        await p.waitForTimeout(480)
        const visible = await p.locator('[data-testid=canvas] canvas').evaluate(
          (v: HTMLCanvasElement, [w, h]) => {
            const b = document.createElement('canvas')
            b.width = w
            b.height = h
            const ctx = b.getContext('2d')!
            ctx.imageSmoothingQuality = 'high'
            ctx.drawImage(v, 0, 0, w, h)
            return Array.from(ctx.getImageData(0, 0, w, h).data).filter((_, i) => i % 4 !== 3)
          },
          [w, h]
        )
        const data = execFileSync(
          resolve('resources/ffmpeg/win32-x64/ffmpeg.exe'),
          [
            '-v',
            'error',
            '-ss',
            String(n / 30),
            '-i',
            movie,
            '-an',
            '-frames:v',
            '1',
            '-vf',
            'scale=' + w + ':' + h + ':flags=area:in_color_matrix=bt709',
            '-pix_fmt',
            'rgb24',
            '-f',
            'rawvideo',
            '-'
          ],
          { windowsHide: true }
        )
        const mae =
          visible.reduce((s, x, i) => s + Math.abs(recToSrgb(data[i] / 255) * 255 - x), 0) / visible.length
        rows.push({ n, mae, seekMs })
        if (n === positions[0] || [1570, 2463, 4140].includes(n))
          await p.screenshot({ path: join(out, key + '-' + n + '.png') })
      }
      if (key === 'LONGFORM_20MIN') {
        await seek(p, 100)
        await p.keyboard.press('Space')
        await expect
          .poll(
            () =>
              p
                .locator('#program-monitor audio')
                .first()
                .evaluate((v: HTMLAudioElement) => v.currentTime),
            { timeout: 20000 }
          )
          .toBeGreaterThan(4)
        await p.waitForTimeout(6000)
        await p.keyboard.press('Space')
      }
      if (key === 'SQUARE_TEST') {
        await seek(p, 389)
        await p.keyboard.press('Shift+c')
        await p.locator('[data-tab="mask"]').click()
        const mask = p.locator('select[aria-label="Mask"]')
        await mask.selectOption('bezier')
        const op = p.locator('select[aria-label="Mask effect"]')
        await op.selectOption('mosaic')
        await button('Reviewed').click()
        await expect(button('Reviewed')).toHaveAttribute('aria-pressed', 'true')
        await p.screenshot({ path: join(out, 'mask.png') })
        await op.selectOption('key')
        await p.keyboard.press('Control+z')
        await expect(op).toHaveValue('mosaic')
        await p.keyboard.press('Control+Shift+z')
        await expect(op).toHaveValue('key')
      }
      const memory = await app.evaluate(({ app }) =>
        app.getAppMetrics().map((v) => [v.type, v.memory.workingSetSize])
      )
      const metrics = { launchMs, openMs, memory, rows, errors }
      console.log(key, JSON.stringify(metrics))
      await writeFile(join(out, key + '-app.json'), JSON.stringify(metrics, null, 2))
      expect(errors).toEqual([])
      expect((await readFile(file)).equals(saved)).toBe(true)
      for (const v of rows) expect(v.mae, 'frame ' + v.n).toBeLessThan(12)
    } finally {
      await quit(app)
    }
  })

test('Production 300 captions, reversible batch in long project', async ({}, info) => {
  test.setTimeout(150000)
  const id = 'BARA_STUDIO_LONGFORM_20MIN',
    file = resolve('test-output', id, id + '.barastudio')
  test.skip(!existsSync(file))
  const original = await readFile(file)
  const { app, page: p, errors } = await launch(info.outputPath('profile'))
  try {
    await picker(app, [file])
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async (_w, opts?: Electron.MessageBoxOptions) => {
        if (opts?.buttons?.[1] !== 'Allow and Remember') throw Error('unexpected dialog')
        return { response: 1, checkboxChecked: false }
      }
    })
    await p.setViewportSize({ width: 1920, height: 1080 })
    await p.keyboard.press('Control+o')
    await expect(p.getByTestId('duration')).toContainText('00:20:00:00', { timeout: 30000 })
    await p.locator('nav').getByRole('button', { name: 'Captions', exact: true }).click()
    const el = (k: string) => p.locator('[data-cue-' + k + ']')
    const before = await el('text').first().inputValue({ timeout: 20000 })
    await p.locator('[data-cue-tab="search"]').click()
    await p.getByLabel('Unlocked').selectOption('all')
    await el('find').fill('^')
    await el('replace').fill('✓ ')
    await p.getByLabel('Regex').check()
    await el('search').click()
    await expect(el('search')).toContainText('300', { timeout: 20000 })
    await el('all').click()
    await expect(el('text').first()).toHaveValue('✓ ' + before, { timeout: 30000 })
    await p.locator('#subtitle-timeline').focus()
    await p.keyboard.press('Control+z')
    await expect(el('text').first()).toHaveValue(before)
    await p.keyboard.press('Control+Shift+z')
    await expect(el('text').first()).toHaveValue('✓ ' + before)
    await p.screenshot({ path: join(out, 'batch.png') })
    expect((await readFile(file)).equals(original)).toBe(true)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
test('Production SDR color project and bilingual UI at simulated pixel ratios', async ({}, info) => {
  test.setTimeout(100000)
  const { app, page: p, button, errors } = await launch(info.outputPath('profile'))
  try {
    const client = await p.context().newCDPSession(p)
    const rows = []
    for (const [w, h] of [
      [1280, 720],
      [1366, 768],
      [1440, 900],
      [1920, 1080],
      [2560, 1440],
      [3840, 2160]
    ]) {
      for (const scale of [1, 1.25, 1.5, 1.75, 2]) {
        const width = Math.round(w / scale),
          height = Math.round(h / scale)
        await client.send('Emulation.setDeviceMetricsOverride', {
          width,
          height,
          deviceScaleFactor: scale,
          mobile: false
        })
        await p.waitForTimeout(95)
        const metrics = await p.evaluate(() => {
          const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect()
          const v = box('[data-testid="canvas"]')!,
            timeline = box('#timeline')!,
            nav = box('nav')!
          return {
            ratio: v.width / v.height,
            top: nav.top,
            bottom: timeline.bottom,
            screen: innerHeight,
            dpr: devicePixelRatio
          }
        })
        rows.push({ w, h, scale, ...metrics })
        expect(metrics.ratio).toBeCloseTo(16 / 9, 1)
        expect(metrics.bottom).toBeLessThanOrEqual(height + 2)
      }
    }
    await client.send('Emulation.clearDeviceMetricsOverride')
    await p.setViewportSize({ width: 1280, height: 720 })
    await p.keyboard.press('Control+n')
    const dialog = p.getByRole('dialog')
    await dialog.getByLabel('Color space').selectOption('rec709')
    await dialog.getByLabel('Project Name').fill('SDR 프로젝트')
    await button('Browse').click()
    await expect(button('Create')).toBeInViewport()
    await p.screenshot({ path: join(out, 'create.png') })
    await button('Create').click()
    await expect(p.getByText('SDR 프로젝트', { exact: true })).toBeVisible()
    await p.keyboard.press('Control+,')
    await p.getByLabel('Language').selectOption('ko')
    await p.keyboard.press('Escape')
    await p.keyboard.press('Control+Alt+n')
    await dialog.getByRole('button', { name: '비디오', exact: true }).click()
    await expect(dialog.getByLabel('색 공간')).toHaveValue('rec709')
    await p.screenshot({ path: join(out, 'ko.png') })
    await writeFile(join(out, 'dpi.json'), JSON.stringify(rows))
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
