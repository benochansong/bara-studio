import { test, expect, type Page } from '@playwright/test'
import { resolve, join } from 'node:path'
import { existsSync } from 'node:fs'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { launch } from './helpers'
import { picker, quit, setup } from './studio'
const out = resolve('verification/audio')
const shoot = (p: Page, name: string) => p.screenshot({ path: join(out, name + '.png') })
async function number(p: Page, label: string, value: number) {
  const field = p.getByLabel(label, { exact: true })
  await field.fill(String(value))
  await field.press('Enter')
}
for (const id of ['BARA_AUDIO_ENGINE_DEMO', 'BARA_AUDIO_LONGFORM_20MIN']) {
  test('Audio workstation ' + id, async ({}, info) => {
    test.setTimeout(180000)
    const file = resolve('test-output', id, id + '.barastudio')
    test.skip(!existsSync(file))
    const original = await readFile(file)
    const { app, page: p, button, errors } = await launch(info.outputPath('profile'))
    const long = id.includes('LONG')
    try {
      await mkdir(out, { recursive: true })
      await picker(app, [file])
      await app.evaluate(({ dialog }) => {
        dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
      })
      await p.setViewportSize({ width: 1920, height: 1080 })
      await p.keyboard.press('Control+o')
      await expect(p.getByTestId('duration')).toContainText(long ? '00:20:00' : '00:01:00', {
        timeout: 30000
      })
      await p.keyboard.press('Control+Shift+a')
      await expect(p.locator('.aud-inspect')).toBeVisible()
      await button('Zoom to Fit').click()
      const start = performance.now()
      await p.locator('.aud-sources').getByRole('button', { name: 'A2', exact: true }).click()
      const chart = p.locator('.aud-plot canvas')
      await expect(chart).toHaveAttribute('data-ready', /true|error/, { timeout: 60000 })
      await shoot(p, long ? 'longLoad' : 'load')
      expect(await p.locator('.aud-plot .aud-failure').allTextContents()).toEqual([])
      await expect(chart).toHaveAttribute('data-ready', 'true', { timeout: 5000 })
      await expect(p.locator('[data-testid=canvas] canvas')).toBeVisible()
      const ms = performance.now() - start
      expect(Number(await chart.getAttribute('data-peak'))).toBeGreaterThan(0.01)
      await p.locator('#timeline').focus()
      const playing = performance.now()
      await p.keyboard.press('Space')
      await expect(p.locator('.aud-meter output').first()).not.toHaveText('−∞', { timeout: 30000 })
      const latency = performance.now() - playing
      await p.waitForTimeout(long ? 60000 : 2000)
      const status = await p.locator('.aud-level small').innerText()
      await shoot(p, long ? 'long' : 'workspace')
      await p.keyboard.press('Space')
      const seeks = []
      if (long) {
        const panel = p.locator('#program-monitor')
        for (const [value, frame] of [
          ['00:09:59:00', 17970],
          ['00:19:57:00', 35910]
        ] as const) {
          await panel.getByRole('button', { name: 'Current Timecode' }).click()
          await panel.getByRole('textbox').fill(value)
          const startSeek = performance.now()
          await p.keyboard.press('Enter')
          await expect(p.locator('[data-testid=canvas] canvas')).toHaveAttribute(
            'data-presented-frame',
            String(frame),
            { timeout: 25000 }
          )
          const seekMs = performance.now() - startSeek
          await p.getByTitle('Reset peak hold', { exact: true }).click()
          await p.locator('#timeline').focus()
          const replay = performance.now()
          await p.keyboard.press('Space')
          await expect(p.locator('.aud-meter output').first()).not.toHaveText('−∞', { timeout: 20000 })
          const replayMs = performance.now() - replay
          await p.waitForTimeout(frame === 17970 ? 4000 : 1200)
          await p.keyboard.press('Space')
          const late = await p.locator('.aud-level small').innerText()
          seeks.push({ frame, seekMs, replayMs, late })
        }
      }
      await button('PCM').click()
      await expect(chart).toHaveAttribute('data-ready', 'true', { timeout: 10000 })
      await p.locator('[data-audio-tab=edit]').click()
      await number(p, 'Selection start', 12345)
      await number(p, 'Selection end', 13345)
      await button('PCM').click()
      await expect(chart).toHaveAttribute('data-ready', 'true', { timeout: 10000 })
      await shoot(p, long ? 'long-pcm' : 'sample')
      if (!long) {
        await p.locator('[data-audio-tab=batch]').click()
        await button('Analyze only').click()
        await expect(p.locator('[data-audio-stat]')).toContainText('LUFS', { timeout: 30000 })
        await p.getByLabel('Operation', { exact: true }).selectOption('normalize')
        await button('Preview changes').click()
        await expect(p.locator('[data-audio-review]')).toBeVisible({ timeout: 30000 })
        await shoot(p, 'preview')
        await button('Apply').click()
        await p.locator('#timeline').focus()
        await p.keyboard.press('Control+z')
        await p.keyboard.press('Control+Shift+z')
        await p.keyboard.press('Control+,')
        await p.getByLabel('Language').selectOption('ko')
        await p.keyboard.press('Escape')
        await p.locator('[data-audio-tab=clip]').click()
        await expect(p.getByLabel('클립 게인 (dB)')).toBeVisible()
        await p.setViewportSize({ width: 1366, height: 768 })
        await shoot(p, 'ko')
      }
      const data = { ms, latency, status, seeks, errors }
      console.log('AUDIOTEST', id, data)
      await writeFile(join(out, id + '-app.json'), JSON.stringify(data))
      expect((await readFile(file)).equals(original)).toBe(true)
      expect(errors).toEqual([])
    } finally {
      await quit(app)
    }
  })
}
test('Audio import, trim, sample split, fade, envelope, save and restore', async ({}, info) => {
  test.setTimeout(160000)
  const dir = resolve('test-output/audio-fixtures')
  test.skip(!existsSync(join(dir, 'speech.wav')))
  const root = info.outputPath('studio')
  const { app, page: p, path, button, errors } = await setup(root, 'Audio 21', [join(dir, 'speech.wav')])
  const tab = (name: string) => p.locator('[data-audio-tab=' + name + ']').click()
  try {
    await button('speech.wav').click({ button: 'right' })
    await button('Add at Playhead').click()
    await p.keyboard.press('Control+Shift+a')
    await p.locator('.aud-sources').getByRole('button', { name: 'A1', exact: true }).click()
    await tab('edit')
    await number(p, 'Selection start', 123)
    await number(p, 'Selection end', 185008)
    await p.locator('[data-audio-action=trim]').click()
    await number(p, 'Selection start', 96001)
    await p.locator('[data-audio-action=split]').click()
    await tab('clip')
    await number(p, 'Clip gain (dB)', -6)
    await button('Fade in').click()
    await tab('points')
    await p.locator('[data-add-point]').click()
    await number(p, 'Point dB', -3)
    await tab('clip')
    await p.locator('[data-audio-cross]').click()
    await p.locator('#timeline').focus()
    await p.keyboard.press('Control+s')
    await expect(p.getByText('Saved', { exact: true })).toBeAttached()
    const data = await readFile(path, 'utf8')
    expect(data).toContain('crossOut')
    expect(data).toContain('valueDb')
    await picker(app, [path])
    await p.keyboard.press('Control+o')
    await expect(p.locator('.aud-inspect')).not.toBeVisible({ timeout: 10000 })
    await p.keyboard.press('Control+Shift+a')
    await p.locator('.aud-sources').getByRole('button', { name: 'A1', exact: true }).click()
    await expect(p.locator('#audioGain')).toHaveValue('-6')
    await tab('edit')
    await expect(p.getByLabel('Timeline start', { exact: true })).toHaveValue('123')
    await shoot(p, 'restored')
    await tab('clip')
    await button('Remove next crossfade').click()
    await expect(p.locator('[data-audio-cross]')).toBeVisible()
    await tab('edit')
    await number(p, 'Selection start', 23456)
    await number(p, 'Selection end', 23457)
    await button('Apply to envelope').click()
    await tab('points')
    await expect(p.getByRole('button', { name: /^23456\s+.*dB$/ })).toBeVisible()
    await p.locator('#timeline').focus()
    await p.keyboard.press('Control+m')
    const menu = p.locator('.exportPage'),
      now = p.getByTestId('render-now')
    await button('Audio only').click()
    await p.getByLabel('Audio source', { exact: true }).selectOption('role')
    await p.getByLabel('File name', { exact: true }).fill('Probe')
    await expect(now).toBeEnabled({ timeout: 25000 })
    await shoot(p, 'roles')
    await now.click()
    await expect(p.locator('[data-job][data-status=completed]')).toHaveCount(4, { timeout: 60000 })
    await p.keyboard.press('Escape')
    for (const name of ['Narration', 'Background_Music', 'Sound_Effects', 'Ambient_Sound'])
      expect(existsSync(join(root, 'Exports', 'Probe_' + name + '.wav'))).toBe(true)
    await menu.getByRole('button', { name: 'Video', exact: true }).click()
    await p.getByLabel('File name', { exact: true }).fill('PCM Test')
    await expect(now).toBeEnabled({ timeout: 20000 })
    await now.click()
    await expect(p.locator('[data-job][aria-pressed=true]')).toHaveAttribute('data-status', 'completed', {
      timeout: 60000
    })
    expect(existsSync(join(root, 'Exports', 'PCM Test.mp4'))).toBe(true)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
