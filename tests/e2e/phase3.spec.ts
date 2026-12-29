import { evidencePath } from './evidence'
import { test, expect } from '@playwright/test'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { launch } from './helpers'
import { picker, quit } from './studio'
test('Production master, preview, undo, redo, preset pack and bilingual actions', async ({}, info) => {
  test.setTimeout(300000)
  const dir = resolve(evidencePath('verification/phase3')),
    file = resolve('test-output/Production_Demo_03M/Production_Demo_03M.barastudio')
  test.skip(!existsSync(file))
  const original = await readFile(file),
    start = performance.now()
  const { app, page: p, errors } = await launch(info.outputPath('profile'))
  const startup = performance.now() - start
  try {
    await mkdir(dir, { recursive: true })
    await picker(app, [file])
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    await p.setViewportSize({ width: 1680, height: 980 })
    const open = performance.now()
    await p.keyboard.press('Control+o')
    await expect(p.getByTestId('duration')).toContainText('00:03:00', { timeout: 65000 })
    const load = performance.now() - open
    await p.keyboard.press('Control+Shift+a')
    await p.locator('.audio-actions').getByText('Master Audio').click()
    const panel = p.locator('.aud-inspect')
    await expect(panel).toContainText('Applied')
    const job = performance.now()
    await p.getByTestId('measure-master').click()
    await expect(p.getByTestId('apply-master')).toBeVisible({ timeout: 110000 })
    const analyze = performance.now() - job
    await expect(panel.locator('.master-report')).toContainText('LUFS')
    await p.screenshot({ path: join(dir, 'Master.png') })
    await panel.getByText('B · Preview').click()
    await expect(panel.getByText('B · Preview')).toHaveAttribute('aria-pressed', 'true')
    await p.getByTestId('apply-master').click()
    await expect(panel).toContainText('Applied · YouTube Standard')
    await p.locator('#timeline').focus()
    await p.keyboard.press('Control+z')
    await expect(panel).toContainText('Applied · Documentary')
    await p.keyboard.press('Control+Shift+z')
    await expect(panel).toContainText('Applied · YouTube Standard')
    await p.locator('.audio-actions').getByText('Job Queue').click()
    await expect(p.getByRole('dialog')).toContainText('Audio & AI jobs')
    await p.keyboard.press('Escape')
    await p.keyboard.press('Control+m')
    const preset = p.getByLabel('Preset', { exact: true }).first()
    await expect(preset.locator('option[value="Professional Audio Stems"]')).toBeEnabled({ timeout: 45000 })
    await preset.selectOption('Professional Audio Stems')
    await expect(p.getByLabel('Audio source', { exact: true })).toHaveValue('pack')
    await expect(p.getByText(/01_Narration\.wav/).first()).toBeVisible()
    await p.screenshot({ path: join(dir, 'Stems.png') })
    await preset.selectOption('Preview Draft')
    await p.keyboard.press('Control+Shift+a')
    await p.keyboard.press('Control+,')
    await p.getByLabel('Language').selectOption('ko')
    await p.keyboard.press('Escape')
    await p.setViewportSize({ width: 1366, height: 768 })
    await p.locator('[data-audio-tab=master]').click()
    await expect(p.getByTestId('measure-master')).toHaveText('분석 및 게인 제안')
    await p.screenshot({ path: join(dir, 'Master-KO.png') })
    await writeFile(join(dir, 'UI.json'), JSON.stringify({ startup, load, analyze, errors }))
    expect((await readFile(file)).equals(original)).toBe(true)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
