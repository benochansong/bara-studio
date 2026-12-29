import { evidencePath } from './evidence'
import { test, expect, type Page } from '@playwright/test'
import { resolve, join } from 'node:path'
import { existsSync } from 'node:fs'
import { active } from '../../src/shared/project'
import { decode, encode, rebase } from '../../src/main/services/files'
import { readFile, writeFile, cp, stat } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { launch } from './helpers'
import { quit, picker } from './studio'
const sample = resolve('test-output/BARA_CAMERA_MOTION_DEMO'),
  ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const shoot = (p: Page, name: string) =>
  p.screenshot({ path: evidencePath('verification/camera/') + name + '.png' })
const seek = async (p: Page, n: number) => {
  const panel = p.locator('#program-monitor')
  await panel.getByRole('button', { name: 'Current Timecode' }).click()
  await panel
    .getByRole('textbox')
    .fill('00:00:' + String(Math.floor(n / 30)).padStart(2, '0') + ':' + String(n % 30).padStart(2, '0'))
  await p.keyboard.press('Enter')
  await p.locator('#timeline').focus()
}

import { calculateCameraTransform, sourcePoint } from '../../src/shared/camera/optics'
async function open(root: string, project: string, bulk = false) {
  const { page: p, app, errors } = await launch(root)
  await picker(app, [project])
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async (_w, opts?: Electron.MessageBoxOptions) => {
      if (opts?.buttons?.[1] !== 'Allow and Remember') throw Error('Unexpected dialog')
      return { response: 1, checkboxChecked: false }
    }
  })
  await p.setViewportSize({ width: 1920, height: 1080 })
  await p.keyboard.press('Control+o')
  await expect(p.getByTestId('duration')).toContainText(bulk ? '00:08:20:00' : '00:01:00:00', {
    timeout: 20000
  })
  await p.waitForTimeout(1450)
  return { p, app, errors }
}
const demo = join(sample, 'BARA_CAMERA_MOTION_DEMO.barastudio')
async function copy(root: string, file: string, dir: string) {
  await cp(join(root, 'Media'), join(dir, 'Media'), { recursive: true, preserveTimestamps: true })
  const data = decode(await readFile(file, 'utf8'))
  for (const a of data.mediaAssets) {
    a.absolutePath = join(dir, 'Media', a.originalName)
    a.modifiedAt = (await stat(a.absolutePath)).mtime.toISOString()
  }
  const project = join(dir, 'Studio.barastudio')
  await writeFile(project, encode(rebase(data, project)))
  return project
}
const motion = (p: Page) => p.getByRole('button', { name: 'Motion', exact: true }).click()
test('Camera UI handles, scene, presets, cancellation and bilingual panel', async ({}, info) => {
  test.setTimeout(100000)
  test.skip(!existsSync(demo), 'Requires camera project')
  const project = await copy(sample, demo, info.outputPath('copy'))
  const { p, app, errors } = await open(info.outputPath('profile'), project)
  const panel = p.locator('[data-camera-panel]'),
    apply = panel.locator('[data-camera-apply]')
  const press = (key: string) => p.keyboard.press(key)
  const group = (name: string) => panel.locator('summary').filter({ hasText: name }).first().click()
  const btn = (name: string) => panel.getByRole('button', { name, exact: true })
  try {
    await seek(p, 1275)
    await p.waitForTimeout(600)
    const rect = (await p.locator('[data-testid=canvas] canvas').boundingBox())!
    await p.mouse.click(rect.x + rect.width * 0.4, rect.y + rect.height * 0.5)
    await motion(p)
    await p.waitForTimeout(630)
    await shoot(p, 'inspector')
    await expect(panel.getByLabel('Motion type')).toHaveValue('36')
    await expect(p.locator('[data-camera-rect]')).toHaveCount(2)
    const pan = p.locator('[data-camera-pan="0"]'),
      box = (await pan.boundingBox())!
    await p.mouse.move(box.x + 4, box.y + 4)
    await p.mouse.down()
    await p.mouse.move(box.x + 25, box.y + 12, { steps: 6 })
    await p.mouse.up()
    await expect(apply).toBeEnabled()
    await press('Escape')
    await expect(apply).toBeDisabled()
    await group('Parallax')
    await panel.getByLabel('Scene view').selectOption('top')
    await panel.getByRole('spinbutton', { name: 'Depth', exact: true }).fill('0.62')
    await press('Enter')
    await panel.getByText('Reset depth', { exact: true }).scrollIntoViewIfNeeded()
    await p.waitForTimeout(530)
    await shoot(p, 'scene')
    await apply.click()
    await expect(apply).toBeDisabled()
    const field = panel.getByRole('spinbutton', { name: 'Depth', exact: true })
    await expect(field).toHaveValue('0.62')
    await press('Control+z')
    await expect(field).toHaveValue('0.54')
    await press('Control+Shift+z')
    await expect(field).toHaveValue('0.62')
    await group('Motion Presets')
    await panel.getByLabel('Category').selectOption('parallax')
    const card = panel.locator('[data-camera-preset="34"]')
    await card.hover()
    await p.waitForTimeout(370)
    await shoot(p, 'presets')
    await card.click()
    await panel.locator('[data-camera-cancel]').click()
    await group('Focus Point')
    await btn('Add focus point').click()
    await p.mouse.click(rect.x + rect.width * 0.35, rect.y + rect.height * 0.35)
    await expect(p.locator('[data-focus]')).toHaveCount(1)
    await p.waitForTimeout(520)
    await shoot(p, 'focus')
    await apply.click()
    await press('Control+s')
    await expect
      .poll(
        async () =>
          active(decode(await readFile(project, 'utf8')))
            .tracks.flatMap((t) => t.clips)
            .find((c) => c.camera?.preset === 36)?.camera?.focus.length
      )
      .toBe(1)
    await group('Advanced Settings')
    await btn('Sample app usage').click()
    await expect(panel.getByText(/CPU .*GPU/)).toBeVisible({ timeout: 10000 })
    await writeFile(
      evidencePath('verification/camera/metrics.txt'),
      await panel.getByText(/CPU .*GPU/).innerText()
    )
    await p.setViewportSize({ width: 1366, height: 768 })
    await p.waitForTimeout(250)
    await shoot(p, 'small')
    await press('Control+,')
    await p.getByLabel('Language').selectOption('ko')
    await press('Escape')
    await panel.locator('summary').first().scrollIntoViewIfNeeded()
    await p.waitForTimeout(250)
    await shoot(p, 'korean')
    expect(errors).toEqual([])
  } catch (e) {
    await shoot(p, 'debug')
    throw e
  } finally {
    await quit(app)
  }
})

test('Batch UI cancel generation then apply 100, undo, redo and restart', async ({}, info) => {
  test.setTimeout(120000)
  const root = resolve('test-output/BARA_AUTO_MOTION_100'),
    file = join(root, 'BARA_AUTO_MOTION_100.barastudio')
  test.skip(!existsSync(file), 'Requires sample')
  const project = await copy(root, file, info.outputPath('copy')),
    profile = info.outputPath('profile')
  const { p, app, errors } = await open(profile, project, true)
  const panel = p.locator('[data-camera-panel]'),
    apply = panel.locator('[data-camera-apply]')
  try {
    await motion(p)
    await panel.getByText('Auto Motion', { exact: true }).click()
    const generate = panel.locator('[data-generate]'),
      cancel = panel.locator('[data-camera-cancel]')
    await generate.click()
    await expect(panel.locator('[data-batch]')).toContainText('Excluded100')
    await expect(apply).toBeDisabled()
    await cancel.click()
    await panel.getByLabel('Existing').selectOption('replace')
    await panel.getByLabel('Style').selectOption('economic')
    // The entire batch can finish before a second Playwright round trip.
    // Cancel as soon as the rendered progress control becomes visible.
    const stopped = await panel.evaluate(
      (node) =>
        new Promise<boolean>((resolve) => {
          const observer = new MutationObserver(() => {
            const bar = node.querySelector('progress')
            if (!bar?.getClientRects().length) return
            observer.disconnect()
            node.querySelector<HTMLButtonElement>('[data-camera-cancel]')!.click()
            resolve(true)
          })
          observer.observe(node, { childList: true, subtree: true })
          node.querySelector<HTMLButtonElement>('[data-generate]')!.click()
          setTimeout(() => {
            observer.disconnect()
            resolve(false)
          }, 3000)
        })
    )
    expect(stopped).toBe(true)
    await p.waitForTimeout(450)
    await expect(apply).toBeDisabled()
    await generate.click()
    await expect(panel.locator('[data-batch]')).toContainText('Eligible100')
    await p.waitForTimeout(510)
    await shoot(p, 'batch')
    await apply.click()
    const count = async () =>
      active(decode(await readFile(project, 'utf8')))
        .tracks.flatMap((t) => t.clips)
        .filter((c) => c.camera?.style === 'economic').length
    async function save(n: number) {
      await p.locator('#timeline').focus()
      await p.keyboard.press('Control+s')
      await expect.poll(count, { timeout: 12000 }).toBe(n)
    }
    await save(100)
    await p.keyboard.press('Control+z')
    await save(0)
    await p.keyboard.press('Control+Shift+z')
    await save(100)
    expect(errors).toEqual([])
  } catch (e) {
    await shoot(p, 'batchDebug')
    throw e
  } finally {
    await quit(app)
  }
  const reopened = await open(profile, project, true)
  try {
    await motion(reopened.p)
    const b = reopened.p.locator('[data-camera-panel]')
    await b.getByText('Auto Motion', { exact: true }).click()
    await expect(b.getByLabel('Style')).toHaveValue('economic')
    expect(reopened.errors).toEqual([])
  } finally {
    await quit(reopened.app)
  }
})
function pixels(movie: string, filter: string) {
  return execFileSync(
    ff,
    [
      '-v',
      'error',
      '-i',
      movie,
      '-vf',
      filter,
      '-fps_mode',
      'passthrough',
      '-pix_fmt',
      'rgb24',
      '-f',
      'rawvideo',
      '-'
    ],
    { windowsHide: true, maxBuffer: 96 * 1024 ** 2 }
  )
}
function marker(pic: Buffer, x: number, y: number, type: number) {
  let n = 0,
    u = 0,
    v = 0
  for (let j = Math.round(y) - 12; j <= y + 12; j++)
    for (let i = Math.round(x) - 12; i <= x + 12; i++) {
      const a = (j * 480 + i) * 3,
        r = pic[a],
        g = pic[a + 1],
        b = pic[a + 2]
      if (
        type === 0
          ? r > 170 && b > 145 && g < 95
          : type === 1
            ? g > 180 && b > 165 && r < 90
            : g > 188 && r > 125 && b < 85
      ) {
        n++
        u += i + 0.5
        v += j + 0.5
      }
    }
  return { x: u / n, y: v / n, n, error: Math.hypot(u / n - x, v / n - y) }
}
test('Camera comparison across 36 frames with calibrated depth and zoom', async ({}, info) => {
  test.setTimeout(160000)
  const movie = join(sample, 'Exports/BARA_CAMERA_MOTION_DEMO.mp4')
  test.skip(!existsSync(movie) || !existsSync(ff), 'Requires demo movie')
  const frames = Array.from({ length: 12 }, (_, i) => [150 * i, 150 * i + 75, 150 * i + 149]).flat()
  const buffer = pixels(
    movie,
    "select='" + frames.map((n) => 'eq(n,' + n + ')').join('+') + "',scale=480:270:flags=bicubic"
  )
  const size = 480 * 270 * 3
  expect(buffer.length).toBe(size * 36)
  const clips = active(decode(await readFile(demo, 'utf8'))).tracks.flatMap((t) => t.clips)
  type Point = ReturnType<typeof marker>
  const measured: {
    n: number
    mae: number
    markers: { encoded: Point; preview: Point; expectX: number; expectY: number }[]
  }[] = []
  const { p, app, errors } = await open(info.outputPath('profile'), demo)
  try {
    for (const [i, n] of frames.entries()) {
      await seek(p, n)
      await expect(p.locator('[data-testid=canvas] canvas')).toHaveAttribute(
        'data-presented-frame',
        String(n)
      )
      await p.waitForTimeout(i === 0 ? 500 : 120)
      const pic = await p.locator('[data-testid=canvas] canvas').evaluate((canvas: HTMLCanvasElement) => {
        const b = document.createElement('canvas')
        b.width = 480
        b.height = 270
        const ctx = b.getContext('2d')!
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(canvas, 0, 0, 480, 270)
        return b.toDataURL('image/png').split(',')[1]
      })
      const data = execFileSync(
        ff,
        ['-v', 'error', '-i', 'pipe:0', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'],
        { input: Buffer.from(pic, 'base64'), windowsHide: true }
      )
      const target = buffer.subarray(i * size, (i + 1) * size)
      const mae = data.reduce((sum, v, i) => sum + Math.abs(v - target[i]), 0) / size
      const clip = clips.find((c) => c.camera && c.startFrame <= n && n < c.startFrame + c.durationFrames)!,
        cam = clip.camera!,
        frame = { width: 1920, height: 1080 }
      const mark = (x: number, y: number, type: number, index: number) => {
        const t = calculateCameraTransform(
          clip.transform,
          cam,
          n - clip.startFrame,
          30,
          frame,
          frame,
          cam.layers[index]
        )
        const q = sourcePoint(t, frame, frame, { x: x / 1920, y: y / 1080 })
        return {
          expectX: q.x / 4,
          expectY: q.y / 4,
          encoded: marker(target, q.x / 4, q.y / 4, type),
          preview: marker(data, q.x / 4, q.y / 4, type)
        }
      }
      const markers = [mark(1120, 376, 0, 2), mark(1380, 376, 0, 2)]
      if (cam.layers.length) markers.push(mark(1290, 600, 1, 0), mark(1150, 816, 2, 1))
      measured.push({ n, mae, markers })
    }
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
  const at = (i: number, j: number) => measured[i].markers[j].encoded
  const width = (i: number) => at(i, 1).x - at(i, 0).x
  const shift = (j: number) => Math.abs(at(26, j).x - at(24, j).x)
  const zoom = width(2) / width(0),
    depth = [shift(2), shift(3), shift(0)]
  const tiny = pixels(movie, 'scale=160:90:flags=area')
  let minEdge = 765,
    maxChange = 0,
    minLuma = 255
  const bytes = 160 * 90 * 3
  expect(tiny.length).toBe(bytes * 1800)
  for (let n = 0; n < 1800; n++) {
    let sum = 0,
      d = 0
    for (let i = n * bytes; i < (n + 1) * bytes; i += 3) {
      const j = i % bytes,
        v = tiny[i] + tiny[i + 1] + tiny[i + 2]
      sum += v
      if (j < 480 || j >= bytes - 480 || j % 480 === 0 || j % 480 === 477) minEdge = Math.min(v, minEdge)
      if (n % 150 !== 0) d += Math.abs(v - tiny[i - bytes] - tiny[i - bytes + 1] - tiny[i - bytes + 2])
    }
    minLuma = Math.min(minLuma, sum / bytes)
    maxChange = Math.max(maxChange, d / bytes)
  }
  await writeFile(
    evidencePath('verification/camera/comparison.json'),
    JSON.stringify({ zoom, depth, minEdge, minLuma, maxChange, measured }, null, 2)
  )
  expect(measured.filter((r) => r.mae > 7).map((r) => [r.n, r.mae])).toEqual([])
  const misses = measured.flatMap((r) =>
    r.markers
      .filter((m) => !(m.encoded.n > 20 && m.preview.n > 20 && m.encoded.error < 2 && m.preview.error < 2))
      .map((m) => [r.n, m])
  )
  expect(misses).toEqual([])
  expect(Math.abs(zoom - 1.095 / 1.002)).toBeLessThan(0.015)
  expect(depth[0]).toBeGreaterThan(depth[1])
  expect(depth[1]).toBeGreaterThan(depth[2])
  expect(minLuma).toBeGreaterThan(25)
  expect(minEdge).toBeGreaterThan(25)
  expect(maxChange).toBeLessThan(15)
})

test('Ken Burns start and end zoom, custom preset and conversion round trip', async ({}, info) => {
  test.setTimeout(90000)
  test.skip(!existsSync(demo), 'Requires camera project')
  const project = await copy(sample, demo, info.outputPath('copy'))
  const { p, app, errors } = await open(info.outputPath('profile'), project)
  const panel = p.locator('[data-camera-panel]'),
    apply = panel.locator('[data-camera-apply]')
  const group = (name: string) => panel.locator('summary').filter({ hasText: name }).first().click()
  const button = (name: string) => panel.getByRole('button', { name, exact: true })
  const set = async (name: string, val: number) => {
    const field = panel.getByRole('spinbutton', { name, exact: true })
    await field.fill(String(val))
    await field.press('Enter')
  }
  const activeClip = async () =>
    active(decode(await readFile(project, 'utf8')))
      .tracks.flatMap((t) => t.clips)
      .find((c) => c.type === 'image' && c.startFrame === 0)
  try {
    await seek(p, 45)
    await p.waitForTimeout(530)
    await p.getByTestId('transform-overlay').click({ position: { x: 150, y: 100 } })
    await motion(p)
    await expect(panel.getByLabel('Motion type')).toHaveValue('0')
    await button('End').click()
    await set('Zoom ×', 1.18)
    await set('Position X', 98)
    await set('Rotation °', 2.5)
    await p.waitForTimeout(330)
    await shoot(p, 'kenBurns')
    await group('Motion Presets')
    await panel.getByPlaceholder('Custom preset name').fill('On the ridge')
    await button('Save camera preset').click()
    await expect(button('On the ridge')).toBeVisible()
    await apply.click()
    await p.keyboard.press('Control+s')
    await expect.poll(async () => (await activeClip())?.camera?.poses.at(-1)?.x).toEqual(98)
    await group('Camera tools')
    await button('Convert to keyframes').click()
    await button('Confirm conversion').click()
    await p.keyboard.press('Control+s')
    await expect
      .poll(
        async () => (await activeClip())?.animation?.channels.find((ch) => ch.field === 'scaleX')?.keys.length
      )
      .toBe(150)
    expect((await activeClip())?.camera).toBeUndefined()
    await p.keyboard.press('Control+z')
    await p.keyboard.press('Control+s')
    await expect.poll(async () => (await activeClip())?.camera?.poses.at(-1)?.zoom).toBe(1.18)
    expect(errors).toEqual([])
  } catch (e) {
    await shoot(p, 'convertDebug')
    throw e
  } finally {
    await quit(app)
  }
})
