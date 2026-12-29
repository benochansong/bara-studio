import { test, expect } from '@playwright/test'
import { launch } from './helpers'
import { picker, quit } from './studio'
import { join, resolve } from 'node:path'
import { mkdir, readFile, stat } from 'node:fs/promises'
import { decode } from '../../src/main/services/files'
import { active } from '../../src/shared/project'
test('Korean pronunciation and dictionary preview, generation, WAV, timeline and save', async ({}, info) => {
  test.setTimeout(240000)
  const dir = info.outputPath('Session'),
    out = resolve('verification/korean')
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
    await id('script').fill('AI 성장률은 25.5%입니다. 3번 장비로 3번 반복합니다.')
    await id('split').click()
    const ko = (s: string) => p.getByTestId('ko-' + s)
    await ko('open').click()
    await ko('dict').click()
    const matches = v.locator('.k-dict .k-results').last()
    await matches.evaluate((el) => {
      el.scrollTop = el.scrollHeight
    })
    await expect
      .poll(() =>
        matches
          .locator('.k-row')
          .first()
          .evaluate((el) => parseFloat((el as HTMLElement).style.top))
      )
      .toBeGreaterThan(20000)
    await matches.evaluate((el) => {
      el.scrollTop = 0
    })
    await ko('key').fill('AI')
    await ko('value').fill('인공지능')
    await ko('add').click()
    await expect(v.getByText('AI → 인공지능', { exact: true })).toBeVisible({ timeout: 20000 })
    await ko('dict').click()
    await ko('changed').click()
    await expect(ko('plan')).toContainText('1 sentence')
    await ko('all').click()
    await expect(ko('plan')).toContainText('2 sentences')
    await expect(ko('spoken')).toContainText('인공지능 성장률은 이십오 점 오 퍼센트입니다.', {
      timeout: 25000
    })
    await ko('apply').click()
    await expect(ko('apply')).toHaveCount(0, { timeout: 15000 })
    await ko('compare').click()
    await expect(v.locator('.k-inspect audio')).toBeAttached({ timeout: 65000 })
    await ko('spoken').scrollIntoViewIfNeeded()
    await p.screenshot({ path: join(out, 'Pronunciation.png') })
    await ko('open').click()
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
    expect(seq.captions?.tracks[0].cues[0].text).toContain('AI')
    expect(seq.captions?.tracks[0].cues[0].wordTimings?.[0].timingSource).toBe('Estimated')
    expect(seq.narration?.segments[1].reading?.spoken).toContain('삼 번 장비로 세 번')
    expect(seq.narration?.korean?.entries[0].spoken).toBe('인공지능')
    await p.getByTestId('open-voice').click()
    await p.keyboard.press('Control+,')
    await p.getByLabel('Language').selectOption('ko')
    await p.keyboard.press('Escape')
    await p.setViewportSize({ width: 1280, height: 850 })
    await expect(id('preview')).toContainText('미리듣기')
    await ko('open').click()
    await ko('spoken').scrollIntoViewIfNeeded()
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

test('Reopen the Korean longform project without generating speech', async ({}, info) => {
  test.setTimeout(210000)
  const id = 'BARA_KOREAN_LONGFORM_TEST',
    path = resolve('test-output', id, id + '.barastudio')
  const original = await readFile(path, 'utf8').catch(() => '')
  test.skip(!original, 'Generate Korean longform fixture first')
  const draft = active(decode(original)).narration!
  const {
    app,
    page: p,
    errors
  } = await launch(info.outputPath('session'), false, process.env.BARA_TEST_AUTO_DIR ?? '.')
  try {
    await picker(app, [path])
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    await p.setViewportSize({ width: 1560, height: 990 })
    await p.keyboard.press('Control+o')
    await expect(p.getByTestId('duration')).toContainText('00:22:42', { timeout: 90000 })
    await p.locator('#timeline').focus()
    await p.keyboard.press('Control+Shift+a')
    const approved: string[] = JSON.parse(
      await readFile(join(info.outputPath('session'), 'media-access.json'), 'utf8')
    )
    expect(approved.length).toBe(decode(original).mediaAssets.length)
    expect(approved.every((p) => p.includes('/speech/bara-') && p.endsWith('.wav'))).toBe(true)
    await p.getByTestId('open-voice').click({ timeout: 40000 })
    await expect(p.getByTestId('voice')).toContainText('208 sentences', { timeout: 30000 })
    await expect(p.getByTestId('tts-script')).toHaveValue(draft.original)
    await expect(p.getByTestId('voice')).toContainText('Duration 1362.78 s')
    await expect(p.getByTestId('voice').getByRole('button', { name: /Heami/ }).first()).toBeVisible({
      timeout: 45000
    })
    await p.getByTestId('ko-open').click()
    await expect(p.getByTestId('ko-spoken')).toContainText(draft.segments[0].reading!.spoken)
    await p.screenshot({ path: resolve('verification/korean/Longform.png') })
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
  expect(await readFile(path, 'utf8')).toBe(original)
})
