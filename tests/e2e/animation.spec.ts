import { evidencePath } from './evidence'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { test, expect, type Page } from '@playwright/test'
import { resolve, join } from 'node:path'
import { existsSync } from 'node:fs'
import { active } from '../../src/shared/project'
import { decode, encode, rebase } from '../../src/main/services/files'
import { evaluateTransform } from '../../src/shared/animation/evaluate'
import { mkdir, readFile, writeFile, cp, stat } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { launch } from './helpers'
import { quit, picker } from './studio'
const sample = resolve('test-output/BARA_STUDIO_ANIMATION_TEST'),
  ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const shoot = (p: Page, name: string) =>
  p.screenshot({ path: evidencePath('verification/animation/') + name + '.png' })
const seek = async (p: Page, n: number) => {
  const panel = p.locator('#program-monitor')
  await panel.getByRole('button', { name: 'Current Timecode' }).click()
  await panel
    .getByRole('textbox')
    .fill('00:00:' + String(Math.floor(n / 30)).padStart(2, '0') + ':' + String(n % 30).padStart(2, '0'))
  await p.keyboard.press('Enter')
  await p.locator('#timeline').focus()
}
test('Motion comparison on real timeline and encoded frames', async ({}, info) => {
  test.setTimeout(240000)
  const project = join(sample, 'BARA_STUDIO_ANIMATION_TEST.barastudio'),
    movie = join(sample, 'Exports', 'BARA_STUDIO_ANIMATION_TEST.mp4')
  test.skip(!existsSync(movie) || !existsSync(ff), 'First render project required')
  const root = info.outputPath('comparison'),
    { page, app, errors } = await launch(root, false, process.env.BARA_TEST_AUTO_DIR ?? '.')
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
    const projectData = decode(source.toString()),
      clips = active(projectData).tracks.flatMap((t) => t.clips)
    const times = new Set<number>()
    const cuts = [0, 150, 300, 450, 600, 750, 900, 1200, 1440, 1650, 1800]
    for (let i = 1; i < cuts.length; i++) {
      const first = cuts[i - 1],
        last = cuts[i]
      for (const n of [first, first + 1, Math.floor((first + last) / 2), last - 1]) times.add(n)
    }
    times.add(487)
    for (const c of clips)
      for (const ch of c.animation?.channels ?? [])
        ch.keys.forEach((k, i) => {
          const at = c.startFrame + k.frame
          for (const n of [at - 1, at, at + 1]) if (n >= 0 && n < 1800) times.add(n)
          if (i) times.add(Math.floor((ch.keys[i - 1].frame + k.frame) / 2) + c.startFrame)
        })
    const frames = [...times].sort((a, b) => a - b)
    const dir = join(sample, 'Frames')
    await mkdir(dir, { recursive: true })
    const bytes = 320 * 180 * 3
    const video = Buffer.concat(
      Array.from({ length: Math.ceil(frames.length / 42) }, (_, group) =>
        execFileSync(
          ff,
          [
            '-v',
            'error',
            '-i',
            movie,
            '-vf',
            "select='" +
              frames
                .slice(group * 42, group * 42 + 42)
                .map((n) => 'eq(n,' + n + ')')
                .join('+') +
              "',scale=320:180:flags=bicubic",
            '-fps_mode',
            'passthrough',
            '-pix_fmt',
            'rgb24',
            '-f',
            'rawvideo',
            '-'
          ],
          { windowsHide: true, maxBuffer: 80 * 1024 ** 2 }
        )
      )
    )
    expect(video.length).toEqual(bytes * frames.length)
    for (const [i, n] of frames.entries()) {
      await seek(page, n)
      await expect(page.locator('[data-testid=canvas] canvas')).toHaveAttribute(
        'data-presented-frame',
        String(n)
      )
      await page.waitForTimeout(i === 0 ? 1200 : 100)
      const pic = await page.locator('[data-testid=canvas] canvas').evaluate((c: HTMLCanvasElement) => {
        const b = document.createElement('canvas')
        b.width = 320
        b.height = 180
        const ctx = b.getContext('2d')!
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(c, 0, 0, 320, 180)
        return b.toDataURL('image/png').split(',')[1]
      })
      // Decode the preview locally instead of starting two new FFmpeg processes per frame.
      const canvas = createCanvas(320, 180),
        context = canvas.getContext('2d')
      context.drawImage(await loadImage(Buffer.from(pic, 'base64')), 0, 0)
      const rgba = context.getImageData(0, 0, 320, 180)
      const data = Buffer.alloc(bytes)
      for (let j = 0; j < bytes; j++) data[j] = rgba.data[j + Math.floor(j / 3)]
      const target = video.subarray(i * bytes, (i + 1) * bytes)
      const mae = data.reduce((sum, v, i) => sum + Math.abs(v - target[i]), 0) / bytes
      const activeClips = clips
        .filter((c) => c.animation && c.startFrame <= n && n < c.startFrame + c.durationFrames)
        .map((c) => ({
          name: c.name,
          t: evaluateTransform(c.transform, n - c.startFrame, c.animation, { width: 1920, height: 1080 })
        }))
      const num = String(n).padStart(4, '0')
      await writeFile(join(dir, 'preview-' + num + '.png'), Buffer.from(pic, 'base64'))
      for (let j = 0; j < bytes; j++) rgba.data[j + Math.floor(j / 3)] = target[j]
      for (let j = 3; j < rgba.data.length; j += 4) rgba.data[j] = 255
      context.putImageData(rgba, 0, 0)
      await writeFile(join(dir, 'output-' + num + '.png'), canvas.toBuffer('image/png'))
      const pick: Record<number, string> = {
        220: 'position',
        375: 'scale',
        525: 'rotation',
        675: 'opacity',
        825: 'crop',
        1050: 'motion',
        1320: 'multi',
        1545: 'story'
      }
      if (pick[n]) await shoot(page, pick[n])
      measured.push({ n, mae, activeClips })
    }
    const distance = (a: number, b: number) => {
      const first = frames.indexOf(a) * bytes,
        last = frames.indexOf(b) * bytes
      expect(Math.min(first, last)).toBeGreaterThanOrEqual(0)
      return (
        video.subarray(first, first + bytes).reduce((s, x, i) => s + Math.abs(x - video[last + i]), 0) / bytes
      )
    }
    const changes = [
      [150, 225],
      [300, 375],
      [450, 487],
      [600, 675],
      [750, 825],
      [900, 1050],
      [1200, 1320],
      [1440, 1545],
      [1650, 1725]
    ].map(([a, b]) => [a, b, distance(a, b)])
    await writeFile(
      evidencePath('verification/animation/comparison.json'),
      JSON.stringify({ measured, changes }, null, 2)
    )
    expect(changes.filter((r) => r[0] !== 450).every((r) => r[2] > 0.25)).toBe(true)
    expect(measured.filter((r) => r.mae > 7).map(({ n, mae }) => ({ n, mae }))).toEqual([])
    expect(errors).toEqual([])
    expect(await readFile(project)).toEqual(source)
  } finally {
    await quit(app)
  }
})

test('Edit motion in graph, monitor, lanes and presets', async ({}, info) => {
  test.setTimeout(120000)
  const source = join(sample, 'BARA_STUDIO_ANIMATION_TEST.barastudio')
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
  const {
    page: p,
    app,
    errors
  } = await launch(info.outputPath('profile'), false, process.env.BARA_TEST_AUTO_DIR ?? '.')
  const press = (k: string) => p.keyboard.press(k)
  const panel = p.locator('.transformUI'),
    overlay = p.getByTestId('transform-overlay')
  const field = (k: string) => p.locator('[data-transform-field="' + k + '"]')
  const set = async (k: string, value: string) => {
    await field(k).fill(value)
    await field(k).press('Enter')
    await p.waitForTimeout(75)
  }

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

    await seek(p, 995)
    await expect(p.locator('[data-testid=canvas] canvas')).toHaveAttribute('data-presented-frame', '995')
    const rect = (await p.locator('[data-testid=canvas] canvas').boundingBox())!
    const click = async (x: number, y: number) =>
      p.mouse.click(rect.x + (rect.width * x) / 1920, rect.y + (rect.height * y) / 1080)
    await click(700, 314)
    await expect(panel.locator('.tfTitle')).toContainText('Beacon')
    await expect(overlay.locator('.motionPath')).toBeVisible()
    await shot('path')
    await p.getByRole('button', { name: 'Keyframe Timeline', exact: true }).click()
    const ui = p.locator('.motionPanel')
    await expect(ui).toBeVisible()
    await ui.locator('[title="Fit graph"]').click()
    await p.waitForTimeout(200)
    await shot('lanes')
    const mark = (name: string) => ui.locator('[data-mark="' + name + '"]')
    const drag = async (q: ReturnType<typeof mark>, dx: number, dy: number) => {
      const box = (await q.boundingBox())!
      await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await p.mouse.down()
      const start = performance.now()
      await p.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy, { steps: 8 })
      await p.mouse.up()
      return performance.now() - start
    }
    await mark('x-95').click()
    await mark('y-95').click({ modifiers: ['Control'] })
    await expect(ui.locator('strong')).toContainText('2 ◆')
    await shot('multiple')
    const ms = await drag(mark('x-95'), 82, 0)
    await expect(mark('x-95')).toHaveCount(0)
    await press('Control+z')
    await expect(mark('x-95')).toHaveCount(1)
    await press('Control+Shift+z')
    await expect(mark('x-95')).toHaveCount(0)
    await press('Control+z')
    await mark('x-95').click()
    await press('F9')
    await expect(mark('x-95')).toHaveAttribute('aria-label', /Ease Out/)
    await expect(mark('x-0')).toHaveAttribute('aria-label', /Ease In/)
    await ui.getByText('Value Graph', { exact: true }).click()
    await ui.getByText('Solo', { exact: true }).click()
    await shot('graph')
    await drag(ui.locator('[data-side=out]').first(), -22, 15)
    await expect(mark('x-95')).toHaveAttribute('aria-label', /Cubic Bezier/)
    await shot('bezier')
    await ui.getByText('Speed Graph', { exact: true }).click()
    await shot('speed')
    await ui.getByText('Value Graph', { exact: true }).click()
    await drag(overlay.locator('[data-node="95"]'), 18, 10)
    await expect(field('x')).not.toHaveValue('700')
    await drag(overlay.locator('[data-space="incoming-95"]'), 10, -20)
    await shot('pathMoved')
    await p.setViewportSize({ width: 1366, height: 768 })
    await p.waitForTimeout(340)
    await shot('small')
    await p.setViewportSize({ width: 1920, height: 1080 })
    await p.waitForTimeout(260)
    await ui.getByTitle('Back to timeline').click()
    await seek(p, 345)
    await expect(p.locator('[data-testid=canvas] canvas')).toHaveAttribute('data-presented-frame', '345')
    await click(960, 540)
    await panel.getByRole('button', { name: 'Enable Animation · Position', exact: true }).click()
    await shot('watch')
    await seek(p, 397)
    await set('x', '1200')
    await expect(mark('x-97')).toHaveCount(1)
    await shot('inspector')
    const pos = panel.locator('[data-paths="x y"]')
    await pos.getByTitle('Previous Keyframe').click()
    await expect(field('x')).toHaveValue('960')
    await pos.getByTitle('Next Keyframe').click()
    await expect(field('x')).toHaveValue('1200')
    await pos.getByTitle('Disable Animation · Position').click()
    await pos.getByText('Disable and keep keyframes', { exact: true }).click()
    await expect(field('x')).toHaveValue('960')
    await pos.getByTitle('Enable Animation · Position').click()
    await expect(field('x')).toHaveValue('1200')
    await grp('Animation Presets')
    const presets = p.locator('.motionPresets')
    await presets.getByPlaceholder('Custom preset name').fill('Move 01')
    await presets.getByText('Save', { exact: true }).click()
    await expect(presets.locator('select').first().locator('option:checked')).toContainText('Move 01')
    await presets.locator('select').first().selectOption('0')
    await shot('presets')
    await presets.getByText('Apply animation', { exact: true }).click()
    await expect(mark('opacity-0')).toHaveCount(1)
    await ui.focus()
    await press('Control+s')
    await expect.poll(async () => clipsSaved(await readFile(project, 'utf8'))).toBe(true)
    await writeFile(
      evidencePath('verification/animation/drag.json'),
      JSON.stringify({
        ms,
        memory: await app.evaluate(({ app }) =>
          app.getAppMetrics().map((x) => [x.type, x.memory.workingSetSize])
        )
      })
    )
    expect(errors).toEqual([])
  } catch (e) {
    await shot('issue')
    throw e
  } finally {
    await quit(app)
  }
  function clipsSaved(text: string) {
    const list = active(decode(text)).tracks.flatMap((t) => t.clips)
    return !!list.find((c) => c.startFrame === 300)?.animation?.channels.some((x) => x.field === 'opacity')
  }
})
