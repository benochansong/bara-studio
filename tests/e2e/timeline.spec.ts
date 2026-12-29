import { evidencePath } from './evidence'
import { test, expect, type Page } from '@playwright/test'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { active, contentLength } from '../../src/shared/project'
import { decode, encode } from '../../src/main/services/files'
import { applyCommand } from '../../src/renderer/src/timeline/commands'
import { launch } from './helpers'

import { picker, setup, quit } from './studio'
async function shot(page: Page, name: string) {
  await page.waitForTimeout(220)
  await page.screenshot({ path: evidencePath('verification/timeline/') + name + '.png' })
}
async function tc(page: Page, value: string) {
  const monitor = page.locator('#program-monitor')
  await monitor.getByRole('button', { name: 'Current Timecode' }).click()
  await monitor.getByRole('textbox').fill(value)
  await page.keyboard.press('Enter')
}
test('place Source range as linked clips, block collisions, manage sequence tabs and tracks', async ({}, info) => {
  const root = info.outputPath('sequence')
  const { app, page, button, errors, path } = await setup(
    root,
    '시퀀스 등록',
    ['frames.mp4', 'alpha.png', 'tone.wav'].map((n) => resolve('tests/fixtures', n))
  )
  const dialog = page.getByRole('dialog'),
    press = (key: string) => page.keyboard.press(key)
  try {
    await button('frames.mp4').dblclick()
    await press('Shift+ArrowRight')
    await press('i')
    await press('Shift+ArrowRight')
    await press('o')
    await button('Add to Timeline').click()
    await dialog.getByRole('button', { name: 'Add to Timeline' }).click()
    await expect(page.locator('[data-clip]')).toHaveCount(2)
    await expect(page.locator('[data-clip][aria-pressed=true]')).toHaveCount(2)
    await expect(page.getByTestId('duration')).toContainText('00:00:00:11')
    await expect(page.locator('#program-monitor audio')).toHaveCount(1)
    await expect
      .poll(() => page.locator('#program-monitor video').evaluate((el: HTMLVideoElement) => el.muted))
      .toBe(true)
    await expect(page.getByText('Source In / Out')).toHaveCount(0)
    await button('frames.mp4').click({ button: 'right' })
    await button('Add at Playhead').click()
    await expect(dialog).toContainText('Clip overlap')
    await dialog.getByRole('button', { name: 'Append to Sequence' }).click()
    await expect(page.locator('[data-clip]')).toHaveCount(4)
    await button('Lock A1').click()
    await button('frames.mp4').click({ button: 'right' })
    await button('Append to Sequence').click()
    await expect(dialog).toContainText('locked')
    await press('Escape')
    await expect(page.locator('[data-clip]')).toHaveCount(4)
    await button('Unlock A1').click()
    await button('Track Targeting V2').click()
    await button('alpha.png').click({ button: 'right' })
    await button('Add at Playhead').click()
    await expect(page.locator('[data-track=V2] [data-clip]')).toHaveCount(1)
    await page.locator('#timeline').focus()
    await press('Control+a')
    await expect(page.locator('[data-clip][aria-pressed=true]')).toHaveCount(5)
    await press('Escape')
    await expect(page.locator('[data-clip][aria-pressed=true]')).toHaveCount(0)
    await press('Control+Shift+n')
    await dialog.getByLabel('Sequence Name').fill('인터뷰')
    await dialog.getByLabel('Sequence Preset').selectOption('vertical60')
    await shot(page, 'new-sequence')
    await button('Create').click()
    await expect(page.getByTestId('duration')).toContainText('00:00:00:00')
    const b = (await page.getByTestId('canvas').boundingBox())!
    expect(b.width / b.height).toBeCloseTo(9 / 16, 1)
    await button('Add Video Track').click()
    await dialog.getByLabel('Track count').fill('2')
    await button('Create').click()
    await expect(page.locator('[data-track]')).toHaveCount(10)
    await button('Track Settings V6').click()
    await dialog.getByLabel('Track name').fill('오프닝')
    await shot(page, 'track-settings')
    await button('Apply').click()
    await button('Manage Sequences').click()
    await button('Duplicate Sequence').click()
    await expect(button('인터뷰 (2)')).toBeVisible()
    await shot(page, 'tabs')
    await button('Sequence 01').click()
    await expect(page.locator('[data-clip]')).toHaveCount(5)
    await press('Control+s')
    await expect(page.getByText('Saved', { exact: true })).toBeAttached()
    const p = decode(await readFile(path, 'utf8'))
    expect(p.sequences).toHaveLength(3)
    const c = active(p).tracks[3].clips[0]
    expect(c.sourceInFrame).toBe(10)
    expect(c.sourceOutFrame).toBe(21)
    expect(c.linkedGroupId).toBe(active(p).tracks[4].clips[0].linkedGroupId)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})

test('BARA Documentary Timeline Test • 60 seconds, transparent overlays, four audio tracks, restore', async ({}, info) => {
  const dir = resolve('.tools/documentary')
  test.skip(!existsSync(dir), 'Generate synthetic media with tests/fixtures/documentary.ps1')
  const root = info.outputPath('documentary'),
    name = 'BARA Documentary Timeline Test'
  await mkdir(root, { recursive: true })
  const { app, page, button, errors, path } = await setup(
    root,
    name,
    (await readdir(dir)).map((n) => join(dir, n))
  )
  const file = join(root, 'Documentary.barastudio')
  try {
    let p = decode(await readFile(path, 'utf8'))
    const plan: [string, string, number, number][] = [
      ['V1', 'Scene 0.mp4', 0, 10],
      ['V1', 'Scene 1.mp4', 10, 25],
      ['V1', 'Scene 2.mp4', 25, 40],
      ['V1', 'Scene 3.mp4', 40, 60],
      ['V2', 'Card 1.png', 5, 10],
      ['V2', 'Card 2.png', 20, 25],
      ['V2', 'Card 3.png', 45, 55],
      ['V3', 'Card 4.png', 15, 20],
      ['V3', 'Card 5.png', 35, 40],
      ['V4', 'Card 0.png', 0, 5],
      ['A1', 'Audio 0.wav', 2, 58],
      ['A2', 'Audio 1.wav', 0, 60],
      ['A3', 'Audio 2.wav', 5, 6],
      ['A3', 'Audio 2.wav', 25, 26],
      ['A4', 'Audio 3.wav', 0, 60]
    ]
    for (const [track, name, start, end] of plan) {
      const a = p.mediaAssets.find((x) => x.name === name)!
      p = applyCommand(p, {
        type: 'place',
        input: {
          payload: { kind: 'bara-media', assetIds: [a.id], projectId: p.id },
          start: start * 30,
          video: track,
          audio: track,
          mode: 'bothAV',
          seconds: end - start,
          selection: {
            assetId: a.id,
            sourceInFrame: 0,
            sourceOutFrame: (end - start) * 30,
            frameRate: p.settings.frameRate
          }
        }
      }).project
    }
    active(p).tracks[3].name = 'Main Video'
    expect(contentLength(active(p))).toBe(1800)
    await writeFile(file, encode(p))
    await picker(app, [file])
    await page.keyboard.press('Control+o')
    await expect(page.getByTestId('duration')).toContainText('00:01:00:00')
    await expect(page.locator('[data-clip]')).toHaveCount(15)
    const split = (await page.getByTestId('height').boundingBox())!
    await page.mouse.move(700, split.y + 1)
    await page.mouse.down()
    await page.mouse.move(700, split.y - 350, { steps: 6 })
    await page.mouse.up()
    const pg = page.locator('#program-monitor'),
      audio = pg.locator('audio')
    const color = (x: number, y: number) =>
      pg
        .locator('canvas')
        .evaluate(
          (el: HTMLCanvasElement, [x, y]) => Array.from(el.getContext('2d')!.getImageData(x, y, 1, 1).data),
          [x, y]
        )
    await expect.poll(async () => (await color(140, 650))[2]).toBeGreaterThan(160)
    await button('Hide V4').click()
    await expect.poll(async () => (await color(140, 650))[2]).toBeLessThan(100)
    await button('Show V4').click()
    await tc(page, '0500')
    await expect(audio).toHaveCount(4)
    await button('Play').click()
    await expect
      .poll(() => audio.evaluateAll((els) => els.filter((e) => !(e as HTMLAudioElement).paused).length))
      .toBe(4)
    await button('Mute A1').click()
    await expect(audio).toHaveCount(3)
    await button('Solo A2').click()
    await expect(audio).toHaveCount(1)
    await button('Pause').click()
    await button('Solo A2').click()
    await button('Unmute A1').click()
    await tc(page, '0929')
    await expect.poll(async () => (await color(5, 5))[1]).toBeCloseTo(47, -1)
    await page.keyboard.press('ArrowRight')
    await expect.poll(async () => (await color(5, 5))[1]).toBeGreaterThan(72)
    await button('Lock V1').click()
    await tc(page, '1500')
    await page.locator('#timeline').focus()
    await page.keyboard.press('m')
    await page.getByLabel('Marker name').fill('인터뷰 시작')
    await page.getByLabel('Comment').fill('Research')
    await shot(page, 'marker')
    await button('Apply').click()
    await button('Work Area').click()
    await button('Set Work Area Start').click()
    await tc(page, '1529')
    await button('Work Area').click()
    await button('Set Work Area End').click()
    await button('Work Area').click()
    await button('Loop Work Area').click()
    await page.waitForTimeout(1350)
    await expect(page.locator('footer time')).toHaveText(/^00:00:15:/)
    await page.keyboard.press('k')
    await button('Timeline Zoom In').click()
    await shot(page, 'zoom')
    await button('Zoom to Fit').click()
    await page.locator('[data-track=V3] [data-clip]').first().click()
    await page.keyboard.press('Control+s')
    await expect(page.getByText('Saved', { exact: true })).toBeAttached()
    for (const [width, height] of [
      [1366, 768],
      [1600, 900],
      [1920, 1080],
      [2560, 1440],
      [3840, 2160]
    ]) {
      await page.setViewportSize({ width, height })
      await shot(page, 'documentary-' + width)
    }
    const saved = decode(await readFile(file, 'utf8'))
    expect(active(saved).workArea).toMatchObject({ startFrame: 450, endFrameExclusive: 480 })
    expect(active(saved).markers[0].name).toBe('인터뷰 시작')
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
  const next = await launch(root)
  try {
    await picker(next.app, [file])
    await next.page.keyboard.press('Control+o')
    await expect(next.page.locator('[data-clip]')).toHaveCount(15)
    await expect(next.button('Unlock V1')).toBeVisible()
    await expect(next.page.getByTestId('work-area')).toBeVisible()
    await expect(next.button('인터뷰 시작')).toBeVisible()
    await expect(next.page.getByTestId('duration')).toContainText('00:01:00:00')
    expect(next.errors).toEqual([])
  } finally {
    await quit(next.app)
  }
})
