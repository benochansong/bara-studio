import { evidencePath } from './evidence'
import { test, expect } from '@playwright/test'
import { join, resolve } from 'node:path'
import { mkdir, writeFile, readFile, readdir } from 'node:fs/promises'
import { setup, quit, picker } from './studio'
import { launch } from './helpers'
import { decode, encode, rebase } from '../../src/main/services/files'
import { active } from '../../src/shared/project'
import { fixture, item } from '../fixtures/rhythm46'
import { inspectMedia } from '../../src/main/media/analysis'
test('Editing Director · approved timeline, undo, reopen and MP4', async ({}, info) => {
  test.setTimeout(750000)
  const root = info.outputPath('edit46'),
    shots = resolve(evidencePath('verification/editing46'))
  await mkdir(shots, { recursive: true })
  const { p } = await fixture('JCut_LCut')
  const cycle = await inspectMedia(resolve('test-output/Camera42/Source/Cycle.mp4'))
  cycle.metadata.duration = 10
  cycle.metadata.frameRate = 30
  cycle.preview = 'supported'
  cycle.metadata.width = 1280
  cycle.metadata.height = 720
  p.mediaAssets.push(cycle)
  const s = active(p)
  s.tracks.find((t) => t.id === 'V1')!.clips[0].name = 'Cycle · insert'
  const { page, app, errors } = await setup(root, 'Rhythm', [
    ...p.mediaAssets.map((m) => m.absolutePath),
    resolve('test-output/Editing46/Source/Scenes.mp4'),
    resolve('test-output/Editing46/Source/Voice.wav')
  ])
  const file = join(root, 'Review.barastudio')
  const ui = (name: string) => page.getByTestId('rd-' + name)
  const start = async () => {
    for (let i = 0; i < 3; i++) {
      await ui('start').click()
      await expect(ui('start')).toBeVisible({ timeout: 150000 })
      if (!(await ui('status').innerText()).includes('changed')) break
    }
    await expect(ui('all')).toBeVisible({ timeout: 10000 })
  }
  const open = async (path: string) => {
    await picker(app, [path])
    await page.keyboard.press('Control+o')
    await expect(
      page.getByText(decode(await readFile(path, 'utf8')).name, { exact: true }).first()
    ).toBeVisible({ timeout: 45000 })
    await page.keyboard.press('Control+Alt+Shift+e')
  }
  page.on('dialog', (d) => d.accept())
  try {
    await page.setViewportSize({ width: 1550, height: 985 })
    const a = await fixture('SmartCut')
    a.p.mediaAssets.push(
      p.mediaAssets[1],
      await inspectMedia(resolve('test-output/Editing46/Source/Voice.wav'))
    )
    item(a.p, 2, 'A2', 0, 300)
    item(a.p, 3, 'A1', 0, 300)
    const first = join(root, 'Analyze.barastudio')
    await writeFile(first, encode(rebase(a.p, first)))
    await open(first)
    await ui('profile').selectOption('style18')
    await start()
    await expect(page.locator('.rd-list')).toContainText('Beat markers')
    await expect(page.locator('.rd-list')).toContainText('Scene split')
    await page.screenshot({ path: join(shots, 'Analysis.png') })
    await ui('close').click()
    await writeFile(file, encode(rebase(p, file)))
    await open(file)
    await ui('J').check()
    await ui('L').check()
    await ui('Match').uncheck()
    await page.locator('.rd summary').filter({ hasText: 'B-roll' }).click()
    await page.locator('.rd label').filter({ hasText: 'Cycle.mp4' }).locator('input').check()
    await start()
    await expect(page.locator('.rd-list')).toContainText('B-roll')
    await expect(page.locator('.rd-list')).toContainText('J-cut')
    await ui('all').click()
    await page.locator('.rd-list button').filter({ hasText: 'Transition' }).first().click()
    await ui('fx').selectOption('5')
    await page.locator('.rd-list button').filter({ hasText: 'L-cut' }).first().click()
    await ui('reject').click()
    await expect(ui('apply')).toBeEnabled()
    await page.screenshot({ path: join(shots, 'Review.png') })
    await ui('apply').click()
    await expect(ui('status')).toContainText('Applied', { timeout: 30000 })
    await ui('close').click()
    await page.keyboard.press('Control+z')
    await page.keyboard.press('Control+s')
    const saved = async () => active(decode(await readFile(file, 'utf8')))
    await expect.poll(async () => (await saved()).rhythm?.checkpoint.id).toBeUndefined()
    await page.keyboard.press('Control+y')
    await page.keyboard.press('Control+s')
    await expect.poll(async () => (await saved()).rhythm?.checkpoint.applied, { timeout: 30000 }).toBeTruthy()
    expect((await saved()).transitions?.[0].presetId).toBe(5)
    expect((await saved()).tracks.find((t) => t.id === 'V2')!.clips).toHaveLength(1)
    expect(errors).toEqual([])
  } catch (e) {
    console.log(errors, (await page.locator('body').innerText()).slice(-1200))
    await page.screenshot({ path: join(shots, 'Failure.png') })
    throw e
  } finally {
    await quit(app)
  }
  const second = await launch(root)
  try {
    const page = second.page
    await picker(second.app, [file])
    await page.keyboard.press('Control+o')
    await expect(page.getByText(p.name, { exact: true }).first()).toBeVisible({ timeout: 50000 })
    await page.keyboard.press('Control+,')
    await page.getByRole('dialog').getByLabel('Language').selectOption('ko')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+Alt+Shift+e')
    await expect(page.getByTestId('rd-start')).toContainText('분석')
    await page.screenshot({ path: join(shots, 'Reopen-ko.png') })
    await page.getByTestId('rd-close').click()
    await page.keyboard.press('Control+m')
    const render = page.getByTestId('render-now')
    await expect(render).toBeEnabled({ timeout: 180000 })
    await render.click()
    await expect(page.locator('[data-job][aria-pressed=true]')).toHaveAttribute('data-status', 'completed', {
      timeout: 320000
    })
    expect((await readdir(root, { recursive: true })).some((f) => f.endsWith('.mp4'))).toBe(true)
    expect(second.errors).toEqual([])
  } finally {
    await quit(second.app)
  }
})

test('Editing Director · cancel, retry, cache and inspect transition frame', async ({}, info) => {
  test.setTimeout(350000)
  const root = info.outputPath('recover'),
    shots = resolve(evidencePath('verification/editing46'))
  await mkdir(shots, { recursive: true })
  const { p } = await fixture('Transitions')
  const { app, page, errors } = await setup(
    root,
    'Comparison',
    p.mediaAssets.map((m) => m.absolutePath)
  )
  const file = join(root, 'Cuts.barastudio')
  try {
    await page.setViewportSize({ width: 1536, height: 960 })
    await writeFile(file, encode(rebase(p, file)))
    await picker(app, [file])
    await page.keyboard.press('Control+o')
    await expect(page.getByText(p.name, { exact: true }).first()).toBeVisible({ timeout: 45000 })
    await page.keyboard.press('Control+Alt+Shift+e')
    const ui = (name: string) => page.getByTestId('rd-' + name)
    await ui('Match').uncheck()
    await ui('start').click()
    const before = Date.now()
    await page.locator('.rd').getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(ui('status')).toContainText('Cancelled', { timeout: 30000 })
    const cancellationMs = Date.now() - before
    for (let i = 0; i < 3; i++) {
      await ui('start').click()
      await expect(ui('start')).toBeVisible({ timeout: 150000 })
      if ((await ui('status').innerText()).includes('3/3') && (await ui('all').isVisible())) break
    }
    await expect(ui('status')).toContainText('3/3')
    await ui('all').click()
    await expect(ui('apply')).toBeEnabled()
    await expect
      .poll(
        () =>
          page
            .locator('.rd-booth canvas')
            .evaluateAll((nodes) => nodes.every((n) => (n as HTMLCanvasElement).width >= 160)),
        { timeout: 50000 }
      )
      .toBe(true)
    await page.screenshot({ path: join(shots, 'Comparison.png') })
    const url = await page
      .locator('.rd-booth canvas')
      .last()
      .evaluate((c) => (c as HTMLCanvasElement).toDataURL())
    await writeFile(join(shots, 'Preview.png'), Buffer.from(url.split(',')[1], 'base64'))
    await writeFile(
      join(shots, 'Cache.json'),
      JSON.stringify({ cancellationMs, stats: await ui('status').innerText() })
    )
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
