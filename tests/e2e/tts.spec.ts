import { test, expect } from '@playwright/test'
import { launch } from './helpers'
import { quit } from './studio'
import { join, resolve } from 'node:path'
import { mkdir, readFile, stat } from 'node:fs/promises'
import { decode } from '../../src/main/services/files'
import { active } from '../../src/shared/project'
test('real Windows voice preview, generation, WAV, timeline and save', async ({}, info) => {
  test.setTimeout(240000)
  const dir = info.outputPath('Session'),
    out = resolve('verification/tts')
  await mkdir(out, { recursive: true })
  const { app, page: p, button, errors } = await launch(dir, false, process.env.BARA_TEST_AUTO_DIR ?? '.')
  try {
    p.setDefaultTimeout(35000)
    await p.setViewportSize({ width: 1560, height: 990 })
    await p.keyboard.press('Control+n')
    await button('Browse').click()
    await p.getByLabel('Project Name').fill('Voice')
    await button('Create').click()
    await expect(p.getByText('Voice', { exact: true })).toBeVisible()
    await p.locator('#timeline').focus()
    await p.keyboard.press('Control+Shift+a')
    await p.getByTestId('open-voice').click()
    const v = p.getByTestId('voice'),
      id = (s: string) => p.getByTestId('tts-' + s)
    await v.getByRole('button', { name: /Heami/ }).first().click()
    await id('script').fill('안녕하세요. 바라 스튜디오입니다.')
    await id('split').click()
    await id('preview').click()
    await expect(v.locator('audio')).toBeAttached({ timeout: 45000 })
    await expect
      .poll(() => v.locator('audio').evaluate((a: HTMLAudioElement) => a.duration))
      .toBeGreaterThan(0)
    await p.screenshot({ path: join(out, 'Voice.png') })
    await id('generate').click()
    await expect(id('progress')).toContainText('2/2', { timeout: 60000 })
    await expect(id('plan')).toBeEnabled({ timeout: 30000 })
    const wav = join(dir, 'Speech.wav')
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ filePath, canceled: false })
    }, wav)
    await id('export').click()
    await expect
      .poll(async () => (await stat(wav).catch(() => ({ size: 0 }))).size, { timeout: 35000 })
      .toBeGreaterThan(48000)
    await id('plan').click()
    await expect(id('apply')).toBeEnabled({ timeout: 10000 })
    await p.screenshot({ path: join(out, 'Plan.png') })
    await id('apply').click()
    await p.locator('#timeline').focus()
    await p.keyboard.press('Control+z')
    await p.keyboard.press('Control+y')
    await p.keyboard.press('Control+s')
    await expect(p.getByText('Saved', { exact: true })).toBeAttached({ timeout: 30000 })
    const seq = active(decode(await readFile(join(dir, 'Voice.barastudio'), 'utf8')))
    expect(seq.narration?.placed?.timing.length).toBe(2)
    expect(seq.captions?.tracks[0].cues).toHaveLength(2)
    await p.getByTestId('open-voice').click()
    await p.keyboard.press('Control+,')
    await p.getByLabel('Language').selectOption('ko')
    await p.keyboard.press('Escape')
    await p.setViewportSize({ width: 1280, height: 850 })
    await expect(id('preview')).toContainText('미리듣기')
    await p.screenshot({ path: join(out, 'Korean.png') })
    expect(errors).toEqual([])
  } catch (e) {
    console.log(errors, (await p.locator('body').innerText()).slice(-690))
    await p.screenshot({ path: join(out, 'Failure.png') })
    throw e
  } finally {
    await quit(app)
  }
})
