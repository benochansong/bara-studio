import { test, expect } from '@playwright/test'
import { resolve, join } from 'node:path'
import { existsSync } from 'node:fs'
import { readFile, mkdir } from 'node:fs/promises'
import { active } from '../../src/shared/project'
import { decode } from '../../src/main/services/files'
import { compareOutput } from './compareOutput'
import { launch } from './helpers'
import { quit, picker } from './studio'
test('Whisper production frames and actual offline Electron recognition', async ({}, info) => {
  test.setTimeout(480000)
  const id = 'BARA_SPEECH_RECOGNITION_DEMO',
    dir = resolve('test-output', id),
    file = join(dir, id + '.barastudio'),
    out = resolve('verification/speech')
  test.skip(
    !existsSync(file) || !existsSync('.tools/speech/models/small/model.bin'),
    'Real demo and Small model required'
  )
  await mkdir(out, { recursive: true })
  const before = await readFile(file, 'utf8'),
    s = active(decode(before))
  const { page: p, app, errors } = await launch(info.outputPath('session'))
  try {
    await picker(app, [file])
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    await p.setViewportSize({ width: 1680, height: 1000 })
    await p.keyboard.press('Control+o')
    await expect(p.getByTestId('duration')).toContainText('00:00:39', { timeout: 60000 })
    await p.locator('#timeline').focus()
    await p.keyboard.press('Control+Alt+t')
    const el = (name: string) => p.getByTestId(name)
    await expect(el('asr')).toBeVisible()
    await expect(el('speech-row').first()).toContainText('안녕하세요')
    const frames = [
      ...new Set(
        s.captions!.tracks[0].cues.flatMap((c) => [
          c.startFrame,
          Math.floor((c.startFrame + c.endFrame) / 2),
          c.endFrame - 1,
          c.endFrame
        ])
      )
    ].sort((a, b) => a - b)
    await compareOutput(p, join(dir, 'Exports', id + '.mp4'), frames, join(out, 'comparison.json'))
    await el('speech-row').first().click()
    await p.screenshot({ path: join(out, 'Transcript.png') })
    await el('asr-edit').fill('수정 테스트')
    await p.keyboard.press('Control+Enter')
    await expect(el('speech-row').first()).toContainText('수정 테스트')
    await p.locator('#subtitle-timeline').focus()
    await p.keyboard.press('Control+z')
    await expect(el('speech-row').first()).toContainText('안녕하세요')
    await p.keyboard.press('Control+y')
    await expect(el('speech-row').first()).toContainText('수정 테스트')
    await p.keyboard.press('Control+z')
    await p.getByLabel('Replace existing transcript').check()
    await el('transcribe').click()
    await expect(p.locator('.asr-bar')).toContainText('Transcript ready', { timeout: 150000 })
    await el('speech-captions').click()
    await el('asr-preview').click()
    await expect(el('asr-apply')).toBeEnabled()
    await el('asr-apply').click()
    await expect(p.locator('.asr-bar')).toContainText('Subtitles applied')
    await p.locator('#subtitle-timeline').focus()
    await p.keyboard.press('Control+z')
    await p.keyboard.press('Control+y')
    await el('speech-verify').click()
    await p.keyboard.press('Control+,')
    await p.getByRole('dialog').getByLabel('Language').selectOption('ko')
    await p.keyboard.press('Escape')
    await p.setViewportSize({ width: 1380, height: 920 })
    await expect(el('speech-verify')).toContainText('대본 검토')
    await p.screenshot({ path: join(out, 'Korean.png') })
    expect(errors).toEqual([])
  } catch (e) {
    console.log(errors, (await p.locator('body').innerText()).slice(-1100))
    await p.screenshot({ path: join(out, 'Failure.png') })
    throw e
  } finally {
    await quit(app)
  }
  expect(await readFile(file, 'utf8')).toBe(before)
})
