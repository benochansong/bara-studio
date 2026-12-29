import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { setup, quit } from './studio'
import { active } from '../../src/shared/project'
import { decode } from '../../src/main/services/files'
test('Audio markers, linked cue, scrubbing both ways and silence edit', async ({}, info) => {
  test.setTimeout(95000)
  const root = info.outputPath('tools')
  const source = resolve('test-output/audio-fixtures/tone.wav')
  test.skip(!existsSync(source))
  const { app, page: p, path, button, errors } = await setup(root, 'Audio tools', [source])
  try {
    p.setDefaultTimeout(12000)
    const tab = (name: string) => p.locator('[data-audio-tab=' + name + ']').click()
    await p.keyboard.press('Control+Shift+a')
    await p.locator('.aud-item').getByText('tone.wav', { exact: true }).click()
    await p.getByLabel('Target audio track').selectOption('A1')
    await button('Place').click()
    await expect(p.locator('.aud-plot canvas')).toHaveAttribute('data-ready', 'true', { timeout: 30000 })
    await tab('edit')
    await p.getByLabel('Audio scrubbing', { exact: true }).check()
    const ms = p.getByLabel('Scrub ms', { exact: true })
    await ms.fill('450')
    await ms.press('Enter')
    for (const [a, b] of [
      [0.25, 0.55],
      [0.55, 0.25]
    ]) {
      await p.getByTitle('Reset peak hold', { exact: true }).click()
      const rect = (await p.locator('[data-audio-range]').boundingBox())!
      await p.mouse.move(rect.x + a * rect.width, rect.y + rect.height * 0.32)
      await p.mouse.down()
      await p.mouse.move(rect.x + b * rect.width, rect.y + rect.height * 0.32)
      await expect(p.locator('.aud-meter output').first()).not.toHaveText('−∞')
      await p.mouse.up()
    }
    const from = Number(await p.getByLabel('Selection start', { exact: true }).inputValue())
    const end = Number(await p.getByLabel('Selection end', { exact: true }).inputValue())
    expect(end).toBeGreaterThan(from)
    await tab('sync')
    await p.getByLabel('Name / cue', { exact: true }).fill('기준음')
    await p.getByLabel('Anchor', { exact: true }).selectOption('clip')
    await button('Add marker').click()
    await button('Align & link').click()
    await p.locator('#timeline').focus()
    await p.keyboard.press('Control+s')
    await expect(p.getByText('Saved', { exact: true })).toBeAttached()
    const s = active(decode(await readFile(path, 'utf8')))
    expect(s.audioMarkers?.[0]).toMatchObject({ name: '기준음', sample: from, scope: 'clip' })
    expect(s.captions?.tracks[0].cues[0]).toMatchObject({
      text: '기준음',
      audioId: s.audioMarkers![0].target
    })
    await p.screenshot({ path: resolve('verification/audio/sync.png') })
    await tab('edit')
    await p.locator('[data-audio-action=mute]').click()
    await p.locator('#timeline').focus()
    await p.keyboard.press('Control+s')
    await expect(p.getByText('Saved', { exact: true })).toBeAttached()
    const q = active(decode(await readFile(path, 'utf8')))
    expect(
      q.tracks.find((v) => v.id === 'A1')?.clips.map((c) => c.type === 'audio' && c.audio.muted)
    ).toEqual([false, true, false])
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
