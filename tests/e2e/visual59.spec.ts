import { test, expect } from '@playwright/test'
import { readFile, mkdir, mkdtemp } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { launch } from './helpers'
import { picker, quit, setup } from './studio'
import { compareOutput } from './compareOutput'
import { decode } from '../../src/main/services/files'
test('Bilingual edit against render, including cut boundaries and graphics', async ({}, info) => {
  test.setTimeout(360000)
  const { root } = JSON.parse(await readFile('qa-results/videos/latest-edit.json', 'utf8'))
  const file = join(root, '편집 검증.barastudio')
  const { page, app, errors } = await launch(info.outputPath('visual'))
  const folder = resolve('qa-results/visual-comparison')
  await mkdir(folder, { recursive: true })
  try {
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    await picker(app, [file])
    await page.keyboard.press('Control+o')
    await expect(page.locator('#timeline [data-clip]').first()).toBeAttached({ timeout: 90000 })
    const s = decode(await readFile(file, 'utf8')).sequences[0]
    const frames = new Set([0, 60, 90, 149, 150, 299, 300, 375, 599, 600, 721, 899, 900, 1250, 1799])
    for (const t of s.transitions ?? [])
      for (const f of [t.startFrame - 1, Math.floor((t.startFrame + t.endFrame) / 2), t.endFrame])
        if (f >= 0 && f < 900) frames.add(f)
    for (const c of s.captions!.tracks[0].cues)
      for (const f of [c.startFrame, c.endFrame - 1, c.endFrame]) if (f < 900) frames.add(f)
    await page.screenshot({ path: join(folder, 'monitor.png') })
    await compareOutput(
      page,
      join(root, 'Edit/Exports/Edit.mp4'),
      [...frames].sort((a, b) => a - b),
      join(folder, 'measurements.json'),
      folder
    )
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
test('program monitor can capture a still after playback has advanced', async ({}, info) => {
  const root = await mkdtemp(resolve('test-output/Still59-'))
  const { app, page, button, errors } = await setup(root, 'Snapshot', [resolve('tests/fixtures/alpha.png')])
  try {
    await picker(app, [root])
    await button('alpha.png').click({ button: 'right' })
    await button('Add at Playhead').click()
    const panel = page.locator('#program-monitor')
    await expect(panel.locator('canvas[data-presented-frame]').first()).toHaveAttribute(
      'data-presented-frame',
      '0'
    )
    await panel.getByRole('button', { name: 'Play', exact: true }).click()
    await expect(page.locator('footer time')).not.toHaveText('00:00:00:00')
    await page.keyboard.press('Control+Alt+f')
    await page.getByTestId('canvas-capture').click()
    await expect(page.getByTestId('canvas-commit')).toBeVisible({ timeout: 30000 })
    await page.screenshot({ path: info.outputPath('Still.png') })
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
