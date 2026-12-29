import { test, expect } from '@playwright/test'
import { mkdir, readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { launch } from './helpers'
import { picker, quit } from './studio'
test('Preview mode selection controls caches and job budgets without changing export quality', async ({}, info) => {
  test.setTimeout(270000)
  const dir = resolve('verification/phase3'),
    file = resolve('test-output/Production_Demo_03M/Production_Demo_03M.barastudio')
  test.skip(!existsSync(file))
  const data = await readFile(file)
  const { app, page: p, errors } = await launch(info.outputPath('profile'))
  try {
    await mkdir(dir, { recursive: true })
    await picker(app, [file])
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    await p.setViewportSize({ width: 1536, height: 864 })
    await p.keyboard.press('Control+o')
    await expect(p.getByTestId('duration')).toContainText('00:03:00', { timeout: 65000 })
    await p.getByRole('menuitem', { name: 'Tools', exact: true }).click()
    await p.getByRole('menuitem', { name: 'Media Engine', exact: true }).click()
    const panel = p.getByRole('dialog'),
      field = (name: string) => panel.getByLabel(name, { exact: true })
    await expect(panel).toContainText('Ready', { timeout: 60000 })
    for (const [name, frames, audio, jobs] of [
      ['performance', '32', '16', '1'],
      ['quality', '256', '96', '4'],
      ['balanced', '96', '48', '2']
    ]) {
      await field('Mode').selectOption(name)
      await expect(field('Frame cache MiB')).toHaveValue(frames)
      await expect(field('Decoded audio MiB')).toHaveValue(audio)
      await expect(field('Total')).toHaveValue(jobs)
    }
    await field('Mode').selectOption('auto')
    await expect(field('Mode')).toHaveValue('auto')
    await field('Waveform detail').selectOption('8')
    await field('Bypass audio inserts during playback').check()
    await expect(field('Mode')).toHaveValue('custom')
    await p.screenshot({ path: join(dir, 'Performance.png') })
    await p.keyboard.press('Escape')
    await p.keyboard.press('Control+m')
    await expect(p.getByLabel('Preset', { exact: true }).first()).toHaveValue('YouTube Full HD')
    await expect(p.locator('.exportPage')).toContainText('1920')
    await expect(p.locator('.exportPage')).toContainText('48000')
    expect((await readFile(file)).equals(data)).toBe(true)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
