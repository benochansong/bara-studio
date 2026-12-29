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
const sample = resolve('test-output/BARA_TRANSITION_DEMO'),
  ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const shoot = (p: Page, name: string) => p.screenshot({ path: 'verification/transitions/' + name + '.png' })
const seek = async (p: Page, n: number) => {
  const panel = p.locator('#program-monitor')
  await panel.getByRole('button', { name: 'Current Timecode' }).click()
  await panel
    .getByRole('textbox')
    .fill('00:00:' + String(Math.floor(n / 30)).padStart(2, '0') + ':' + String(n % 30).padStart(2, '0'))
  await p.keyboard.press('Enter')
  await p.locator('#timeline').focus()
}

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
const demo = join(sample, 'BARA_TRANSITION_DEMO.barastudio')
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

test('Transition comparison before, 0/25/50/75/100 percent and after each edit', async ({}, info) => {
  test.setTimeout(240000)
  const movie = join(sample, 'Exports/BARA_TRANSITION_DEMO.mp4')
  test.skip(!existsSync(movie) || !existsSync(ff), 'Requires transition demo')
  const source = await readFile(demo, 'utf8'),
    project = decode(source),
    ts = active(project).transitions!
  const frames = [
    ...new Set(
      ts
        .flatMap((t) => [
          t.startFrame - 1,
          ...[0, 0.25, 0.5, 0.75, 1].map((v) => Math.round(t.startFrame + v * (t.durationFrames - 1))),
          t.endFrame
        ])
        .filter((n) => n >= 0 && n < 1800)
    )
  ].sort((a, b) => a - b)
  const buffer = execFileSync(
    ff,
    [
      '-v',
      'error',
      '-i',
      movie,
      '-vf',
      "select='" + frames.map((n) => 'eq(n,' + n + ')').join('+') + "',scale=320:180:flags=bicubic",
      '-fps_mode',
      'passthrough',
      '-pix_fmt',
      'rgb24',
      '-f',
      'rawvideo',
      '-'
    ],
    { windowsHide: true, maxBuffer: 48 * 1024 ** 2 }
  )
  const size = 320 * 180 * 3
  expect(buffer.length).toEqual(size * frames.length)
  const { p, app, errors } = await open(info.outputPath('profile'), demo)
  const measured = []
  try {
    for (const [i, n] of frames.entries()) {
      await seek(p, n)
      const canvas = p.locator('[data-testid=canvas] canvas')
      await expect(canvas).toHaveAttribute('data-presented-frame', String(n), { timeout: 12000 })
      const pic = await canvas.evaluate((c: HTMLCanvasElement) => {
        const b = document.createElement('canvas')
        b.width = 320
        b.height = 180
        const ctx = b.getContext('2d')!
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(c, 0, 0, 320, 180)
        return b.toDataURL('image/png').split(',')[1]
      })
      const data = await previewRGB(pic)
      const target = buffer.subarray(i * size, (i + 1) * size)
      const mae = data.reduce((sum, v, i) => sum + Math.abs(v - target[i]), 0) / size
      const at = ts.find((t) => n >= t.startFrame && n < t.endFrame)
      if (n === 1650 || n === 1500 || n === 1350) await shoot(p, 'frame' + n)
      const overlay = target[(22 * 320 + 32) * 3 + 1]
      measured.push({ n, mae, id: at?.presetId, overlay })
    }
    await writeFile('verification/transitions/comparison.json', JSON.stringify(measured, null, 2))
    expect(measured.filter((x) => x.mae > 8 || x.overlay < 138)).toEqual([])
    expect(errors).toEqual([])
    expect(await readFile(demo, 'utf8')).toEqual(source)
  } finally {
    await quit(app)
  }
})
test('Transition UI library, resizing, preview, custom Bézier, undo, save and Korean', async ({}, info) => {
  test.setTimeout(125000)
  test.skip(!existsSync(demo), 'Requires transition demo')
  const project = await copy(sample, demo, info.outputPath('copy'))
  const { p, app, errors } = await open(info.outputPath('profile'), project)
  const press = (k: string) => p.keyboard.press(k),
    panel = p.locator('[data-fx]').filter({ has: p.locator('[data-fx-apply]') })
  const btn = (name: string) => panel.getByRole('button', { name, exact: true })
  const scroll = p.getByTestId('timeline-scroll')
  try {
    await scroll.evaluate((e) => {
      e.scrollTop = e.scrollHeight * 0.36
    })
    await seek(p, 150)
    await p.getByRole('button', { name: 'Transitions', exact: true }).click()
    await p.locator('[data-transition="1"]').first().click()
    await expect(panel.getByLabel('Transition', { exact: true })).toHaveValue('1')
    const card = p.locator('[data-preset-id="27"]')
    await card.hover()
    await p.waitForTimeout(400)
    await shoot(p, 'library')
    await card.click()
    const apply = panel.locator('[data-fx-apply]')
    await expect(apply).toBeEnabled()
    await btn('Before').click()
    await btn('After').click()
    await panel.getByRole('spinbutton', { name: 'Frames', exact: true }).fill('27')
    await press('Enter')
    await panel.getByText('Progress curve', { exact: true }).click()
    await panel.getByLabel('Easing').selectOption('cubic-bezier')
    await panel.getByRole('spinbutton', { name: 'x1', exact: true }).fill('.24')
    await press('Enter')
    await p.waitForTimeout(200)
    await shoot(p, 'curve')
    await apply.click()
    await expect(apply).toBeDisabled()
    const block = p.locator('[data-transition="27"][data-fx-frame="150"]')
    await expect(block).toHaveAttribute('title', /27f/)
    await press('Control+z')
    await expect(p.locator('[data-transition="1"]')).toHaveCount(1)
    await press('Control+Shift+z')
    await expect(block).toHaveAttribute('title', /27f/)
    await block.scrollIntoViewIfNeeded()
    const box = (await block.locator('i').last().boundingBox())!
    await p.mouse.move(box.x + 1, box.y + 5)
    await p.mouse.down()
    await p.mouse.move(box.x + 15, box.y + 5, { steps: 6 })
    await p.mouse.up()
    await expect(block).not.toHaveAttribute('title', /27f/)
    await press('Control+z')
    await expect(block).toHaveAttribute('title', /27f/)
    const from = (await p.locator('[data-preset-id="28"]').boundingBox())!
    const to = (await block.boundingBox())!
    await p.mouse.move(from.x + 10, from.y + 8)
    await p.mouse.down()
    await p.mouse.move(to.x + to.width / 2, to.y, { steps: 24 })
    await p.mouse.move(to.x + to.width / 2, to.y + 5)
    await p.mouse.up()
    await expect(p.locator('[data-transition="28"][data-fx-frame="150"]')).toHaveCount(1)
    await press('Control+z')
    await block.click()
    await btn('Preview').click()
    await p.waitForTimeout(1100)
    await p.locator('#timeline').focus()
    await press('Control+s')
    await expect
      .poll(
        async () =>
          active(decode(await readFile(project, 'utf8'))).transitions?.find((t) => t.cutFrame === 150)?.curve
            .x1
      )
      .toBe(0.24)
    await btn('Auto').click()
    await panel.getByLabel('Existing').selectOption('replace')
    await panel.locator('[data-auto-generate]').click()
    await expect(panel.locator('[data-fx-stats]')).toContainText('Cuts11')
    await panel.locator('[data-fx-stats]').scrollIntoViewIfNeeded()
    await shoot(p, 'batch')
    await panel.locator('[data-fx-cancel]').click()
    await p.setViewportSize({ width: 1280, height: 720 })
    await press('Control+,')
    await p.getByLabel('Language').selectOption('ko')
    await press('Escape')
    await p.waitForTimeout(330)
    await shoot(p, 'korean')
    expect(errors).toEqual([])
  } catch (e) {
    await shoot(p, 'debug')
    throw e
  } finally {
    await quit(app)
  }
})

test('Reopen 100 cameras and 99 cuts, replace auto only with one undo', async ({}, info) => {
  test.setTimeout(130000)
  const root = resolve('test-output/BARA_AUTO_TRANSITION_100'),
    file = join(root, 'BARA_AUTO_TRANSITION_100.barastudio')
  test.skip(!existsSync(file), 'Requires transition batch')
  const project = await copy(root, file, info.outputPath('copy'))
  const { p, app, errors } = await open(info.outputPath('profile'), project, true)
  const panel = p.locator('[data-fx]').filter({ has: p.locator('[data-fx-apply]') })
  try {
    const before = active(decode(await readFile(project, 'utf8')))
    const items = before.tracks.flatMap((t) => t.clips)
    expect(items.filter((c) => c.camera)).toHaveLength(100)
    expect(items.filter((c) => c.camera?.enabled)).toHaveLength(95)
    expect(items.filter((c) => c.camera?.preset === -1 && !c.camera.enabled)).toHaveLength(5)
    expect(before.transitions).toHaveLength(54)
    await p.getByRole('button', { name: 'Transitions', exact: true }).click()
    await panel.getByRole('button', { name: 'Auto', exact: true }).click()
    await panel.getByLabel('Existing').selectOption('auto')
    await panel.locator('[data-auto-generate]').click()
    const stats = panel.locator('[data-fx-stats]')
    await expect(stats).toContainText('Cuts99')
    await stats.scrollIntoViewIfNeeded()
    await shoot(p, 'bulk')
    await panel.locator('[data-fx-apply]').click()
    await p.locator('#timeline').focus()
    await p.keyboard.press('Control+z')
    await p.keyboard.press('Control+Shift+z')
    await p.keyboard.press('Control+s')
    await expect.poll(async () => decode(await readFile(project, 'utf8')).autoTransition?.policy).toBe('auto')
    expect(active(decode(await readFile(project, 'utf8'))).transitions?.map((t) => t.presetId)).toEqual(
      before.transitions?.map((t) => t.presetId)
    )
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})

test('Transition keyboard, protections, copy across cuts and recovery', async ({}, info) => {
  test.setTimeout(80000)
  test.skip(!existsSync(demo), 'Requires transition demo')
  const project = await copy(sample, demo, info.outputPath('copy'))
  const data = JSON.parse(await readFile(project, 'utf8'))
  const rows = data.project.sequences[0].transitions
  rows.push({ ...rows[0], presetId: 9999 })
  await writeFile(project, JSON.stringify(data))
  const { p, app, errors } = await open(info.outputPath('profile'), project)
  const press = (k: string) => p.keyboard.press(k),
    panel = p.locator('[data-fx]').filter({ has: p.locator('[data-fx-apply]') })
  const button = (name: string) => panel.getByRole('button', { name, exact: true })
  try {
    await p.locator('button[role=alert]').click()
    await button('Remove quarantined records').click()
    const at = (n: number) => p.locator('[data-fx-frame="' + n + '"]')
    await at(300).click()
    await press('Control+c')
    await at(150).click()
    await press('Control+v')
    await expect(at(150)).toHaveAttribute('data-transition', '2')
    await button('Lock').click()
    await at(150).click()
    await press('Delete')
    await expect(at(150)).toHaveAttribute('data-transition', '2')
    await button('Unlock').click()
    await at(150).click()
    await press('Delete')
    await expect(at(150)).toHaveCount(0)
    await p.locator('#timeline').focus()
    await press('Control+d')
    await expect(at(150)).toHaveAttribute('data-transition', '1')
    await button('Disable').click()
    await expect(at(150)).toHaveCSS('opacity', '0.55')
    await button('Enable').click()
    await expect(at(150)).toHaveCSS('opacity', '1')
    await press('Escape')
    expect(errors).toEqual([])
  } catch (e) {
    await shoot(p, 'recovery-debug')
    throw e
  } finally {
    await quit(app)
  }
})
