import { test, expect, type Page } from '@playwright/test'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { active, contentLength } from '../../src/shared/project'
import { decode } from '../../src/main/services/files'
import { timecode } from '../../src/renderer/src/features/time'
import { launch } from './helpers'
import { setup, picker, quit } from './studio'

const clip = (page: Page, i = 0, id = 'V1') => page.locator('[data-track=' + id + '] [data-clip]').nth(i)
const shoot = (page: Page, name: string) => page.screenshot({ path: 'verification/edit/' + name + '.png' })
async function seek(page: Page, frame: number) {
  const panel = page.locator('#program-monitor')
  await panel.getByRole('button', { name: 'Current Timecode' }).click()
  await panel
    .getByRole('textbox')
    .fill(
      [0, Math.floor(frame / 1800), Math.floor(frame / 30) % 60, frame % 30]
        .map((n) => String(n).padStart(2, '0'))
        .join(':')
    )
  await page.keyboard.press('Enter')
  await page.locator('#timeline').focus()
}
async function aim(page: Page, i: number, edge: 'start' | 'end' | 'body') {
  const c = clip(page, i)
  await c.scrollIntoViewIfNeeded()
  const b = (await c.boundingBox())!
  return {
    x: b.x + (edge === 'start' ? 3 : edge === 'end' ? b.width - 3 : b.width / 2),
    y: b.y + b.height / 2
  }
}
async function adjust(
  page: Page,
  i: number,
  tool: string,
  edge: 'start' | 'end' | 'body',
  dx: number,
  name: string,
  cancel = false
) {
  await page.locator('#timeline').focus()
  await page.keyboard.press(tool)
  const { x, y } = await aim(page, i, edge)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y, { steps: 6 })
  const preview = page.getByTestId('trim-preview')
  await expect(preview).toBeVisible()
  await expect(preview.locator('video[data-ready=true]').first()).toBeVisible()
  if (tool === 'n') await expect(preview.locator('video[data-ready=true]')).toHaveCount(2)
  await shoot(page, name)
  if (cancel) await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(preview).toHaveCount(0)
}
test('BARA Advanced Editing Test • linked cuts, precision trims, retime, frame hold and restore', async ({}, info) => {
  // Slow hosts may need two cold Electron starts before the real-time playback pass.
  test.setTimeout(process.env.BARA_SLOW_UI === '1' ? 260000 : 125000)
  const file = resolve('.tools/advanced.mp4')
  test.skip(!existsSync(file), 'Run tests/fixtures/advanced.ps1')
  const root = info.outputPath('advanced'),
    name = 'BARA Advanced Editing Test'
  const original = await readFile(file)
  const { app, page, path, button, errors } = await setup(root, name, [
    file,
    resolve('tests/fixtures/tone.wav')
  ])
  const dialog = page.getByRole('dialog'),
    press = (s: string) => page.keyboard.press(s),
    focus = () => page.locator('#timeline').focus()
  const menu = (s: string) => page.getByRole('menuitem', { name: s, exact: true })
  const track = page.locator('[data-track=V1] [data-clip]')
  const apply = () => dialog.getByRole('button', { name: 'Apply' }).click()
  const save = async () => {
    await press('Control+s')
    await expect(page.getByText('Saved', { exact: true })).toBeAttached()
  }
  try {
    await button('advanced.mp4').click({ button: 'right' })
    await button('Add at Playhead').click()
    await expect(page.getByTestId('duration')).toContainText('00:01:00:00')
    await page.getByTestId('timeline-scroll').evaluate((el) => (el.scrollTop = 200))
    await shoot(page, 'toolbar')
    await seek(page, 300)
    await press('Control+k')
    await expect(track).toHaveCount(2)
    await seek(page, 600)
    await press('Control+Shift+k')
    await expect(track).toHaveCount(3)
    await seek(page, 900)
    await press('c')
    const b = (await clip(page, 2).boundingBox())!
    await page.mouse.move(b.x + b.width / 4, b.y + 12)
    await expect(page.getByTestId('edit-guide')).toHaveCount(1)
    await shoot(page, 'razor')
    await page.mouse.click(b.x + b.width / 4, b.y + 12)
    await expect(track).toHaveCount(4)
    await expect(clip(page, 3, 'A1')).toHaveAttribute('data-frame', '900')
    await press('v')
    await shoot(page, 'split')
    await clip(page, 1).click()
    await press('Delete')
    await expect(dialog).toContainText('Review edit')
    await shoot(page, 'delete')
    await apply()
    await expect(track).toHaveCount(3)
    const first = (await clip(page).boundingBox())!
    await page.mouse.click(first.x + first.width * 1.5, first.y + 25, { button: 'right' })
    await expect(page.getByTestId('gap')).toBeVisible()
    await shoot(page, 'gap')
    await menu('Close Gap').click()
    await expect(page.getByTestId('duration')).toContainText('00:00:50:00')
    await expect(clip(page, 1, 'A1')).toHaveAttribute('data-frame', '300')
    await save()
    await adjust(page, 0, 'v', 'start', 34, 'cancel-trim', true)
    await expect(page.getByText('Saved', { exact: true })).toBeAttached()
    await adjust(page, 0, 'v', 'start', 34, 'trim')
    await expect(clip(page)).not.toHaveAttribute('data-frame', '0')
    await adjust(page, 2, 'v', 'end', -50, 'trim-end')
    await adjust(page, 1, 'b', 'end', -30, 'ripple')
    await adjust(page, 1, 'n', 'start', 24, 'roll')
    await adjust(page, 1, 'y', 'body', 30, 'slip')
    await adjust(page, 1, 'u', 'body', -14, 'slide')
    await focus()
    await press('v')
    const pos = await aim(page, 0, 'start')
    await page.mouse.click(pos.x, pos.y)
    await expect(page.getByTestId('edit-point')).toHaveCount(1)
    const prev = Number(await clip(page).getAttribute('data-frame'))
    await press('ArrowRight')
    await press('Shift+ArrowRight')
    await expect(clip(page)).toHaveAttribute('data-frame', String(prev + 11))
    await press('Escape')
    await button('Sync Lock A2').click()
    await button('Track Targeting A2').click()
    await seek(page, 0)
    await button('tone.wav').click({ button: 'right' })
    await button('Add at Playhead').click()
    await expect(clip(page, 0, 'A2')).toHaveCount(1)
    await clip(page, 0).click()
    await seek(page, 85)
    await press('q')
    await expect(clip(page, 0)).toHaveAttribute('data-frame', String(prev + 11))
    await seek(page, 190)
    await press('w')
    await expect(clip(page, 1)).toHaveAttribute('data-frame', '190')
    for (const [i, rate] of [
      [0, 2],
      [1, 0.5]
    ]) {
      await clip(page, i).click()
      await press('Control+r')
      await dialog.getByLabel('Clip speed').selectOption(String(rate))
      await dialog.getByLabel('Ripple following clips').check()
      await shoot(page, 'speed-' + i)
      await apply()
      await expect(dialog).toHaveCount(0)
    }
    await clip(page, 1).click()
    await seek(page, 210)
    await button('Freeze Frame').click()
    await expect(dialog.locator('video')).toBeVisible()
    await shoot(page, 'hold-dialog')
    await apply()
    await expect(clip(page, 2)).toHaveAttribute('data-length', '90')
    await expect(page.locator('#program-monitor audio')).toHaveCount(0)
    const video = page.locator('#program-monitor video')
    await expect(video).toHaveCount(1)
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThanOrEqual(2)
    const sec = await video.evaluate((v: HTMLVideoElement) => v.currentTime)
    await seek(page, 253)
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeCloseTo(sec, 3)
    await shoot(page, 'hold')
    await clip(page, 2).click()
    await press('Shift+e')
    await expect(clip(page, 2)).toHaveAttribute('data-disabled', 'true')
    await press('Shift+e')
    await expect(clip(page, 2)).toHaveAttribute('data-disabled', 'false')
    await save()
    const saved = decode(await readFile(path, 'utf8')),
      s = active(saved)
    const v = s.tracks.find((t) => t.id === 'V1')!.clips
    const audio = s.tracks.find((t) => t.id === 'A1')!.clips
    expect(v[0].playbackRate).toBe(2)
    expect(v[1].playbackRate).toBe(0.5)
    expect(v[2].holdSeconds).toBeCloseTo(sec, 3)
    expect(s.tracks.find((t) => t.id === 'A2')?.syncLock).toBe(false)
    expect(audio.map((c) => [c.startFrame, c.durationFrames, c.sourceSeconds, c.playbackRate])).toEqual(
      v
        .filter((c) => !c.holdMode)
        .map((c) => [c.startFrame, c.durationFrames, c.sourceSeconds, c.playbackRate])
    )
    await clip(page, 3).click({ button: 'right' })
    await menu('Ripple Delete').click()
    await expect(dialog).toContainText('Review edit')
    await shoot(page, 'ripple-delete')
    await press('Escape')
    for (const [width, height] of [
      [1366, 768],
      [1600, 900],
      [1920, 1080],
      [2560, 1440],
      [3840, 2160]
    ]) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(120)
      await shoot(page, 'documentary-' + width)
    }
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
  const next = await launch(root)
  try {
    await picker(next.app, [path])
    await next.page.keyboard.press('Control+o')
    const saved = active(decode(await readFile(path, 'utf8')))
    for (const id of ['V1', 'A1', 'A2']) {
      const clips = saved.tracks.find((t) => t.id === id)!.clips
      await expect(next.page.locator('[data-track=' + id + '] [data-clip]')).toHaveCount(clips.length)
      for (const [i, c] of clips.entries()) {
        await expect(clip(next.page, i, id)).toHaveAttribute('data-frame', String(c.startFrame))
        await expect(clip(next.page, i, id)).toHaveAttribute('data-length', String(c.durationFrames))
      }
    }
    expect(contentLength(saved)).toBeGreaterThan(0)
    await seek(next.page, 238)
    await expect(next.page.locator('#program-monitor video')).toHaveCount(1)
    await expect(next.page.locator('#program-monitor audio')).toHaveCount(0)
    await seek(next.page, 0)
    const samples = await next.page.evaluateHandle(() => {
      const records: { times: number[]; speeds: number[]; still: number[] } = {
        times: [],
        speeds: [],
        still: []
      }
      const timer = setInterval(() => {
        const v = document.querySelector<HTMLVideoElement>('#program-monitor video'),
          a = document.querySelector<HTMLAudioElement>('#program-monitor audio')
        if (v && !v.paused && a && !a.paused && v.readyState >= 3 && a.readyState >= 3) {
          records.times.push(Math.abs(v.currentTime - a.currentTime) * 1000)
          records.speeds.push(v.playbackRate)
        }
        if (v && v.paused && !a && v.readyState >= 2) records.still.push(v.currentTime)
      }, 150)
      return () => {
        clearInterval(timer)
        return records
      }
    })
    await next.page.keyboard.press('Space')
    await expect(next.page.locator('footer time')).toHaveText(
      timecode(contentLength(saved) - 1, { num: 30, den: 1 }),
      { timeout: 78000 }
    )
    const measured = await samples.evaluate((fn) => fn())
    expect(measured.speeds).toEqual(expect.arrayContaining([0.5, 1, 2]))
    expect(measured.still.length).toBeGreaterThan(5)
    const times = measured.times.sort((a, b) => a - b)
    console.info(
      'EDIT_SYNC',
      JSON.stringify({
        n: times.length,
        median: times[Math.floor(times.length / 2)],
        p95: times[Math.floor(times.length * 0.95)],
        max: times.at(-1),
        held: measured.still.length
      })
    )
    expect(times[Math.floor(times.length * 0.95)]).toBeLessThan(65)
    expect(await readFile(file)).toEqual(original)
    expect(next.errors).toEqual([])
  } finally {
    await quit(next.app)
  }
})

test('review edit playback, lock guard, non-destructive range edits, shortcuts and numeric duration', async ({}, info) => {
  const { app, page, button, errors } = await setup(
    info.outputPath('precision'),
    'Precision',
    ['frames.mp4'].map((n) => resolve('tests/fixtures', n))
  )
  const press = (s: string) => page.keyboard.press(s),
    dialog = page.getByRole('dialog')
  const menu = (name: string) => page.getByRole('menuitem', { name, exact: true })
  const act = async (group: string, key: string) => {
    await menu(group).click()
    await menu(key).click()
  }
  const apply = () => dialog.getByRole('button', { name: 'Apply' }).click()
  try {
    await button('frames.mp4').click({ button: 'right' })
    await button('Add at Playhead').click()
    await seek(page, 60)
    await press('Control+k')
    await expect(clip(page, 1)).toHaveAttribute('data-frame', '60')
    await seek(page, 35)
    await press('ArrowDown')
    await expect(page.locator('footer time')).toHaveText('00:00:02:00')
    await press('ArrowUp')
    await expect(page.locator('footer time')).toHaveText('00:00:00:00')
    await seek(page, 80)
    await act('Playback', 'Play Around Edit')
    await expect(page.locator('footer time')).not.toHaveText('00:00:02:20')
    await expect(
      page.locator('#program-monitor').getByRole('button', { name: 'Play', exact: true })
    ).toBeVisible({ timeout: 7500 })
    await expect(page.locator('footer time')).toHaveText('00:00:02:20', { timeout: 7500 })
    await button('Lock A1').click()
    await clip(page, 1).click({ button: 'right' })
    await expect(menu('Delete Selected Clips')).toBeDisabled()
    await press('Escape')
    await button('Unlock A1').click()
    await clip(page, 1).click()
    await press('Control+r')
    await dialog.getByLabel('Timecode').selectOption('seconds')
    await dialog.getByLabel('Duration', { exact: true }).fill('2')
    await apply()
    await expect(clip(page, 1)).toHaveAttribute('data-length', '60')
    await seek(page, 5)
    await press('i')
    await seek(page, 14)
    await press('o')
    await act('Tools', 'Lift')
    await expect(dialog).toContainText('Review edit')
    await apply()
    await expect(clip(page, 0)).toHaveAttribute('data-length', '5')
    await expect(clip(page, 1)).toHaveAttribute('data-frame', '15')
    await act('Tools', 'Extract')
    await expect(clip(page, 1)).toHaveAttribute('data-frame', '5')
    await seek(page, 20)
    await press('Control+,')
    await page.getByLabel('Language').selectOption('ko')
    await press('Escape')
    await expect(button('면도날 도구')).toBeVisible()
    await shoot(page, 'korean')
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
