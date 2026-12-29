import { test, expect } from '@playwright/test'
import { join } from 'node:path'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { launch } from './helpers'
import { picker, quit } from './studio'
import { newProject, active } from '../../src/shared/project'
import { paragraph, chapter } from '../../src/shared/script/chapters'
import { configure } from '../../src/shared/production/prepare'
import { defaults } from '../../src/shared/production/model'
import { encode, decode } from '../../src/main/services/files'
test('Real Windows TTS and Whisper from reviewed Production script', async ({}, info) => {
  test.skip(!existsSync('.tools/speech/models/small/model.bin'), 'Local Whisper Small required')
  test.setTimeout(360000)
  const root = join(process.cwd(), '.tools', 'voice40-' + crypto.randomUUID().slice(0, 8) + '-' + info.retry),
    file = join(root, 'Voice40.barastudio')
  await mkdir(root, { recursive: true })
  const p = configure(newProject('Line assembly'), {
    ...defaults(0, '세 가지 질문'),
    mode: 'Automatic',
    research: 'None',
    target: 30
  })
  const d = p.ai.writer!.draft,
    c = chapter('세 가지 질문')
  c.paragraphs = [
    paragraph(
      '안녕하세요. 산업용 로봇은 어떻게 움직일까요? 오늘은 로봇 팔이 움직이는 모습을 함께 살펴봅니다.',
      d.settings
    )
  ]
  d.chapters = [c]
  d.status = 'approved'
  await writeFile(file, encode(p))
  const load = async () => active(decode(await readFile(file, 'utf8')))
  const { app, page, errors } = await launch(root)
  try {
    await picker(app, [file])
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    await page.evaluate(() => {
      window.confirm = () => true
    })
    await page.keyboard.press('Control+o')
    await expect(page.getByText(p.name, { exact: true }).first()).toBeVisible()
    await page.keyboard.press('Control+Alt+u')
    await page.getByTestId('prod-stage-7').click({ timeout: 70000 })
    await page.getByTestId('prod-auto-save').check()
    await page.getByTestId('prod-speech').click()
    await expect(page.getByText(/small\s+·\s+ko\s+·\s+\d+ segments/).first()).toBeVisible({ timeout: 195000 })
    await page.screenshot({ path: 'verification/ai/ProductionSpeech40.png' })
    await page.keyboard.press('Control+Alt+u')
    await expect(page.getByTestId('prod-run')).toBeEnabled({ timeout: 30000 })
    await expect
      .poll(
        async () => {
          const s = await load()
          return s.transcript?.segments.length || 0
        },
        { timeout: 15000, intervals: [1500, 3000] }
      )
      .toBeGreaterThan(0)
    const s = await load()
    expect(s.narration!.segments).toHaveLength(3)
    expect(s.captions!.tracks[0].cues.length).toBeGreaterThanOrEqual(3)
    expect(s.tracks.find((x) => x.id === 'A1')!.clips.length).toBe(3)
    expect(errors).toEqual([])
  } catch (e) {
    console.log(errors, (await page.locator('body').innerText()).slice(-1250))
    throw e
  } finally {
    await quit(app)
  }
})
